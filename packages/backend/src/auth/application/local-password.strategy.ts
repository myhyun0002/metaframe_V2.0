import { Inject, Injectable, Logger } from '@nestjs/common';
import { AuthPrincipal } from '../../shared/auth/auth-principal';
import { AuthStrategy } from '../../shared/auth/auth-strategy';
import { TENANT_CONTEXT, TenantContext } from '../../shared/tenant/tenant-context';
import { AUTH_CONFIG, AuthConfig } from '../auth-config';
import { AccountLockedError } from '../domain/model/account-locked-error';
import {
  isLockedNow,
  lockRemainingMinutes,
  reachesLockThreshold,
} from '../domain/model/password-policy';
import { AUTH_ACCOUNT_STORE, AuthAccountStore } from '../domain/port/out/auth-account-store';
import { PASSWORD_HASHER, PasswordHasher } from '../domain/port/out/password-hasher';

/**
 * 'local' 인증 전략 — 아이디/비밀번호를 현재 테넌트의 users 와 argon2 로 검증하는 L1 baseline.
 *
 * 역할: 자격 검증과 잠금 정책의 실행 지점. 실패 사유(없는 아이디·틀린 비번·disabled·SSO 전용)는
 *       전부 null 한 가지로 수렴한다(계정 존재 비노출) — 잠금만 별도 에러(423 안내)다.
 * 운영: 실패마다 failed_login_count 가 쌓이고 임계 도달 시 locked_until 이 걸린다(자동 해제).
 *       성공 시 카운터 리셋 + last_login_at 기록. 세션 수립·쿠키·CSRF 는 전략 밖 공통이다.
 */
@Injectable()
export class LocalPasswordStrategy implements AuthStrategy {
  readonly key = 'local';
  private readonly logger = new Logger(LocalPasswordStrategy.name);

  constructor(
    @Inject(AUTH_ACCOUNT_STORE) private readonly store: AuthAccountStore,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TENANT_CONTEXT) private readonly tenant: TenantContext,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  async authenticate(input: Record<string, unknown>): Promise<AuthPrincipal | null> {
    const loginId = typeof input.loginId === 'string' ? input.loginId : '';
    const password = typeof input.password === 'string' ? input.password : '';
    if (!loginId || !password) return null;

    // 현재 테넌트의 계정만 조회한다 — 다른 테넌트의 같은 아이디는 보이지 않는다.
    const user = await this.store.findUserByLoginId(loginId);
    if (!user) return null;

    const now = new Date();
    // 잠금 중이면 비밀번호 검증조차 하지 않는다 — 남은 시간만 안내한다(423).
    if (isLockedNow(user.lockedUntil, now)) {
      throw new AccountLockedError(lockRemainingMinutes(user.lockedUntil, now));
    }
    // 꺼진 계정·SSO 전용(해시 없음) 계정은 일반 실패와 같은 결과로 수렴한다(존재·사유 비노출).
    if (user.status !== 'active' || user.passwordHash === null) return null;

    const matched = await this.hasher.verify(user.passwordHash, password);
    if (!matched) {
      // 연속 실패를 누적하고 임계 도달 시 잠금을 건다 — 다음 시도부터 423.
      const failedLoginCount = user.failedLoginCount + 1;
      const locked = reachesLockThreshold(failedLoginCount, this.config.lockThreshold);
      await this.store.updateLoginState(user.id, {
        failedLoginCount,
        ...(locked
          ? { lockedUntil: new Date(now.getTime() + this.config.lockDurationSeconds * 1000) }
          : {}),
      });
      if (locked) this.logger.warn(`연속 실패 잠금 (loginId=${loginId}, 실패 ${failedLoginCount}회)`);
      return null;
    }

    // 성공 — 실패 카운터·잠금을 리셋하고 최근 로그인을 기록한다.
    await this.store.updateLoginState(user.id, {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: now,
    });
    return {
      userId: user.id,
      domainId: this.tenant.domainId(),
      loginId: user.loginId,
      name: user.name,
      isSuper: user.isSuper,
      isAdmin: user.isAdmin,
    };
  }
}
