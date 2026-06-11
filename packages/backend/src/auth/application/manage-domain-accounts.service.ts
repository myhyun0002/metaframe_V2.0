import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../shared/auth/current-principal';
import { AuthPrincipal } from '../../shared/auth/auth-principal';
import { Grants, hasPermission, permissionsBeyondGrants } from '../domain/model/grants';
import { AUTH_ACCOUNT_STORE, AuthAccountStore } from '../domain/port/out/auth-account-store';
import { AUTHORIZATION, Authorization } from './port/in/authorization.use-case';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from './port/in/manage-auth-accounts.use-case';
import { ManageDomainAccountsUseCase } from './port/in/manage-domain-accounts.use-case';

/**
 * 도메인 운영자(admin) 위임 경계 유스케이스 — admin 쓰기 앞에 "가진 것만 위임" 검사를 더한다.
 *
 * 역할: admin 영역 HTTP(S4)가 역할 부여/권한 부여를 호출하면, 먼저 대상 역할이 자기 도메인에 있는지(404)와
 *       부여하려는 권한이 자기 권한 범위인지(403)를 검사하고, 통과하면 ManageAuthAccounts 의 멱등 쓰기에
 *       위임한다(캐시 무효화 포함). 검사 기준은 현재 요청 principal 의 grants 다(요청 테넌트로 스코프).
 * 운영: super 는 도메인 셋업(역할/권한 시드)을 하므로 위임 검사에서 면제된다 — 활성 도메인 스코프는 그대로.
 */
@Injectable()
export class ManageDomainAccountsService implements ManageDomainAccountsUseCase {
  constructor(
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
    @Inject(AUTH_ACCOUNT_STORE) private readonly store: AuthAccountStore,
    @Inject(MANAGE_AUTH_ACCOUNTS_USE_CASE) private readonly accounts: ManageAuthAccountsUseCase,
  ) {}

  async grantPermissionToRole(roleId: string, permissionKey: string): Promise<void> {
    const { principal, grants } = await this.actingContext();
    await this.assertRoleInDomain(roleId);
    // 위임 경계 — super 가 아니면 자기가 가진 권한만 줄 수 있다(못 가진 건 못 줌).
    if (!principal.isSuper && !hasPermission(grants, permissionKey)) {
      throw new ForbiddenException(
        `'${permissionKey}' 권한은 본인이 갖고 있지 않아 부여할 수 없어요. 본인이 가진 권한만 위임할 수 있어요.`,
      );
    }
    await this.accounts.grantPermissionToRole(roleId, permissionKey);
  }

  async assignRole(userId: string, roleId: string): Promise<void> {
    const { principal, grants } = await this.actingContext();
    await this.assertRoleInDomain(roleId);
    if (!principal.isSuper) {
      // 부여하려는 역할의 권한 전부가 자기 권한 안이어야 한다 — 초과 권한이 하나라도 있으면 거부.
      const keys = await this.store.permissionKeysOfRole(roleId);
      const beyond = permissionsBeyondGrants(grants, keys);
      if (beyond.length > 0) {
        throw new ForbiddenException(
          `이 역할에는 본인이 갖지 않은 권한(${beyond.join(', ')})이 있어 부여할 수 없어요. 본인 권한 범위의 역할만 부여할 수 있어요.`,
        );
      }
    }
    await this.accounts.assignRole(userId, roleId);
  }

  /** 현재 요청의 acting principal 과 그 grants — 가드를 통과했으므로 principal 은 항상 있다. */
  private async actingContext(): Promise<{ principal: AuthPrincipal; grants: Grants }> {
    const principal = this.principals.get();
    if (!principal) {
      throw new ForbiddenException('로그인이 필요한 작업이에요.');
    }
    return { principal, grants: await this.authorization.grantsOf(principal) };
  }

  /** 대상 역할이 현재(자기) 도메인에 있어야 한다 — 없으면 404(타 도메인 역할은 보이지 않는다). */
  private async assertRoleInDomain(roleId: string): Promise<void> {
    const role = await this.store.findRoleById(roleId);
    if (!role) {
      throw new NotFoundException(
        `'${roleId}' 역할을 찾을 수 없어요. 본인 도메인의 역할만 관리할 수 있어요.`,
      );
    }
  }
}
