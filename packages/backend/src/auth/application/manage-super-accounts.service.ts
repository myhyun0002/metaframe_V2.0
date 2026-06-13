import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../shared/auth/current-principal';
import { AccountLevel, flagsForLevel, levelOf } from '../domain/model/account-level';
import { UserAccountWithDomain } from '../domain/port/out/auth-account-store';
import { AUTH_ACCOUNT_STORE, AuthAccountStore } from '../domain/port/out/auth-account-store';
import { AUTHORIZATION, Authorization } from './port/in/authorization.use-case';
import {
  ManageSuperAccountsUseCase,
  SuperAccountView,
} from './port/in/manage-super-accounts.use-case';

/** cross-domain 계정 → super 목록 표현 — 자격 해시는 빼고 소속 도메인·레벨을 더한다. */
function toSuperAccountView(account: UserAccountWithDomain): SuperAccountView {
  return {
    id: account.id,
    loginId: account.loginId,
    name: account.name,
    status: account.status,
    domainId: account.domainId,
    level: levelOf(account),
  };
}

/**
 * super 영역 계정 운영 유스케이스 — 전 도메인 계정 보기와 계정 권한레벨(플래그) 변경.
 *
 * 역할: 레벨 변경은 super 독점이다(접근 계층 토큰이라 admin 에게 위임되지 않는다 — escalation 0). 변경은 현재
 *       활성 도메인 안에서만 적용되므로(저장소가 테넌트 스코프), super 는 전역 목록에서 도메인을 골라 전환한
 *       뒤 그 도메인 계정을 운영한다. 자기 자신 강등은 막는다(super 가 스스로 잠기는 사고 방지).
 * 운영: super 영역 HTTP 만 호출한다(@RequireSuper). 레벨 변경 뒤 grants 캐시를 비워 대상 계정의 다음 요청에
 *       바로 반영시킨다.
 */
@Injectable()
export class ManageSuperAccountsService implements ManageSuperAccountsUseCase {
  constructor(
    @Inject(AUTH_ACCOUNT_STORE) private readonly store: AuthAccountStore,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
  ) {}

  async listAllAccounts(domainFilter?: number): Promise<SuperAccountView[]> {
    const rows = await this.store.findAllUsersAcrossDomains();
    const scoped = domainFilter != null ? rows.filter((row) => row.domainId === domainFilter) : rows;
    return scoped.map(toSuperAccountView);
  }

  async setAccountLevel(targetUserId: string, level: AccountLevel): Promise<void> {
    const principal = this.principals.get();
    // 자기 자신 강등 금지 — super 가 자기 플래그를 떼 잠기는 사고를 막는다(가드 통과라 principal 은 항상 있다).
    if (principal && principal.userId === targetUserId) {
      throw new BadRequestException(
        '본인 계정의 권한레벨은 바꿀 수 없어요. 다른 super 운영자에게 요청해 주세요.',
      );
    }
    // 활성 도메인의 계정만 — 타 도메인 계정이면 affected 0 이라 404(전환 후 운영하라는 신호).
    const updated = await this.store.updateAccountFlags(targetUserId, flagsForLevel(level));
    if (!updated) {
      throw new NotFoundException(
        `'${targetUserId}' 계정을 현재 도메인에서 찾을 수 없어요. 그 계정이 속한 도메인으로 전환한 뒤 바꿔 주세요.`,
      );
    }
    // 플래그 변경이 대상 계정의 다음 요청에 바로 보이게 한다(권한 쓰기와 동일한 무효화).
    await this.authorization.invalidateGrants();
  }

  async moveAccountToDomain(targetUserId: string, targetDomainId: number): Promise<void> {
    const principal = this.principals.get();
    // 자기 자신 이동 금지 — super 가 활성 도메인 밖으로 스스로를 옮겨 스코프와 어긋나는 사고를 막는다(레벨 변경과 동일 정책).
    if (principal && principal.userId === targetUserId) {
      throw new BadRequestException(
        '본인 계정의 소속 도메인은 바꿀 수 없어요. 다른 super 운영자에게 요청해 주세요.',
      );
    }
    const result = await this.store.moveAccountToDomain(targetUserId, targetDomainId);
    // 활성 도메인 밖 계정이면 not-found — 그 도메인으로 전환한 뒤 옮기라는 신호.
    if (result === 'not-found') {
      throw new NotFoundException(
        `'${targetUserId}' 계정을 현재 도메인에서 찾을 수 없어요. 그 계정이 속한 도메인으로 전환한 뒤 옮겨 주세요.`,
      );
    }
    // 대상 도메인에 같은 아이디가 이미 있으면 유일 제약에 걸려 옮길 수 없다.
    if (result === 'login-conflict') {
      throw new ConflictException(
        '대상 도메인에 같은 아이디의 계정이 이미 있어요. 다른 도메인을 고르거나 아이디 충돌을 먼저 정리해 주세요.',
      );
    }
    // 도메인이 바뀌고 역할이 끊겼으니 대상 계정의 grants 를 비운다(다음 요청에 바로 반영).
    await this.authorization.invalidateGrants();
  }
}
