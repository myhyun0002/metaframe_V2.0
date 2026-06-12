import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../shared/auth/current-principal';
import { AuthPrincipal } from '../../shared/auth/auth-principal';
import { AUTH_CONFIG, AuthConfig } from '../auth-config';
import { passwordPolicyError } from '../domain/model/password-policy';
import { Grants, hasPermission, permissionsBeyondGrants } from '../domain/model/grants';
import { Permission, Role, UserAccount } from '../domain/model/user-account';
import {
  AUTH_ACCOUNT_STORE,
  AuthAccountStore,
  NewPermission,
} from '../domain/port/out/auth-account-store';
import { PASSWORD_HASHER, PasswordHasher } from '../domain/port/out/password-hasher';
import { AUTHORIZATION, Authorization } from './port/in/authorization.use-case';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from './port/in/manage-auth-accounts.use-case';
import {
  AccountPatch,
  AccountView,
  ManageDomainAccountsUseCase,
  NewAccountInput,
} from './port/in/manage-domain-accounts.use-case';

/** 계정 → 표현 — 자격 해시는 절대 내보내지 않는다(목록/상세 응답 안전 형태). */
function toAccountView(account: UserAccount): AccountView {
  return {
    id: account.id,
    loginId: account.loginId,
    name: account.name,
    status: account.status,
    isSuper: account.isSuper,
    isAdmin: account.isAdmin,
  };
}

/**
 * 도메인 운영자(admin) 영역 유스케이스 — 자기 도메인의 계정/역할/권한 관리에 위임 경계를 강제한다.
 *
 * 역할: admin 영역 HTTP 가 호출하는 단일 in-port. 읽기·생성·회수는 테넌트 스코프 안에서 ManageAuthAccounts/
 *       저장소에 위임하고, 권한을 *남에게 주는* 부여(역할 부여·권한 부여)에만 "가진 것만"(0060) 검사를 더한다.
 *       검사 기준은 현재 요청 principal 의 grants 다. 회수는 de-escalation 이라 검사 없음.
 * 운영: super 는 도메인 셋업 권한이라 위임 검사에서 면제된다 — 활성 도메인 스코프는 그대로(우회 0).
 */
@Injectable()
export class ManageDomainAccountsService implements ManageDomainAccountsUseCase {
  constructor(
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
    @Inject(AUTH_ACCOUNT_STORE) private readonly store: AuthAccountStore,
    @Inject(MANAGE_AUTH_ACCOUNTS_USE_CASE) private readonly accounts: ManageAuthAccountsUseCase,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  async listAccounts(): Promise<AccountView[]> {
    // super 계정은 도메인 운영자에게 숨긴다 — admin 이 플랫폼 운영자를 보거나 건드리지 못하게(escalation 차단).
    return (await this.store.findAllUsers())
      .filter((account) => !account.isSuper)
      .map(toAccountView);
  }

  accountRoles(userId: string): Promise<Role[]> {
    return this.store.rolesOfUser(userId);
  }

  listRoles(): Promise<Role[]> {
    return this.store.findAllRoles();
  }

  listPermissions(): Promise<Permission[]> {
    return this.store.findAllPermissions();
  }

  async rolePermissionKeys(roleId: string): Promise<string[]> {
    await this.assertRoleInDomain(roleId);
    return this.store.permissionKeysOfRole(roleId);
  }

  async createAccount(input: NewAccountInput): Promise<AccountView> {
    const account = await this.accounts.ensureUser({
      loginId: input.loginId,
      name: input.name,
      password: input.password,
    });
    return toAccountView(account);
  }

  async updateAccount(id: string, patch: AccountPatch): Promise<void> {
    const updated = await this.store.updateAccountProfile(id, {
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
    });
    if (!updated) {
      throw new NotFoundException(`'${id}' 계정을 찾을 수 없어요. 본인 도메인의 계정만 관리할 수 있어요.`);
    }
  }

  async resetPassword(userId: string, newPassword: string): Promise<void> {
    // 새 비밀번호는 정책 검사 후 해시한다 — 기존 자격을 덮으므로 ensureUser(덮지 않음)가 아닌 별도 경로다.
    const policyError = passwordPolicyError(newPassword, this.config.passwordMinLength);
    if (policyError) throw new BadRequestException(policyError);
    const passwordHash = await this.hasher.hash(newPassword);
    const updated = await this.store.updatePasswordHash(userId, passwordHash);
    if (!updated) {
      throw new NotFoundException(`'${userId}' 계정을 찾을 수 없어요. 본인 도메인의 계정만 관리할 수 있어요.`);
    }
  }

  async unlockAccount(userId: string): Promise<void> {
    const updated = await this.store.clearLoginLock(userId);
    if (!updated) {
      throw new NotFoundException(`'${userId}' 계정을 찾을 수 없어요. 본인 도메인의 계정만 관리할 수 있어요.`);
    }
  }

  createRole(name: string, description: string | null = null): Promise<Role> {
    return this.accounts.ensureRole(name, description);
  }

  createPermission(input: NewPermission): Promise<Permission> {
    return this.accounts.ensurePermission(input);
  }

  async grantPermissionToRole(roleId: string, permissionKey: string): Promise<void> {
    const { principal, grants } = await this.actingContext();
    await this.assertRoleInDomain(roleId);
    // 위임 경계 — super/admin 은 그 도메인 전 권한이라 면제, 일반 위임자는 자기가 가진 권한만 줄 수 있다.
    if (!hasPermission(grants, permissionKey, principal)) {
      throw new ForbiddenException(
        `'${permissionKey}' 권한은 본인이 갖고 있지 않아 부여할 수 없어요. 본인이 가진 권한만 위임할 수 있어요.`,
      );
    }
    await this.accounts.grantPermissionToRole(roleId, permissionKey);
  }

  async assignRole(userId: string, roleId: string): Promise<void> {
    const { principal, grants } = await this.actingContext();
    await this.assertRoleInDomain(roleId);
    // 부여하려는 역할의 권한 전부가 자기 권한 안이어야 한다 — super/admin 은 전 권한이라 면제(초과분 없음),
    // 일반 위임자는 초과 권한이 하나라도 있으면 거부.
    const keys = await this.store.permissionKeysOfRole(roleId);
    const beyond = permissionsBeyondGrants(grants, keys, principal);
    if (beyond.length > 0) {
      throw new ForbiddenException(
        `이 역할에는 본인이 갖지 않은 권한(${beyond.join(', ')})이 있어 부여할 수 없어요. 본인 권한 범위의 역할만 부여할 수 있어요.`,
      );
    }
    await this.accounts.assignRole(userId, roleId);
  }

  async revokePermissionFromRole(roleId: string, permissionKey: string): Promise<void> {
    await this.assertRoleInDomain(roleId);
    await this.store.removeRolePermission(roleId, permissionKey);
    // 권한 변경이 다음 요청에 바로 보이게 한다(부여와 동일한 무효화).
    await this.authorization.invalidateGrants();
  }

  async revokeRole(userId: string, roleId: string): Promise<void> {
    await this.assertRoleInDomain(roleId);
    await this.store.removeUserRole(userId, roleId);
    await this.authorization.invalidateGrants();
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
