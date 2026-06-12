import { Inject, Injectable } from '@nestjs/common';
import { AuthPrincipal } from '../../shared/auth/auth-principal';
import { RowScopeContributorRegistry } from '../../shared/auth/row-scope-registry';
import { Scope } from '../../shared/query/query-spec';
import { TENANT_CONTEXT, TenantContext } from '../../shared/tenant/tenant-context';
import {
  AuthSnapshot,
  buildRowScope,
  Grants,
  hasPermission,
  hasRole,
  PrincipalFlags,
} from '../domain/model/grants';
import { AUTH_ACCOUNT_STORE, AuthAccountStore } from '../domain/port/out/auth-account-store';
import { GRANTS_CACHE, GrantsCache } from '../domain/port/out/grants-cache';
import { Authorization } from './port/in/authorization.use-case';

/**
 * 권한 체크 유스케이스 — grants 를 캐시 read-through 로 로드하고 4계층 판정을 순수 함수에 위임한다.
 *
 * 역할: 스냅샷(principal+grants)의 유일한 로드 경로. 캐시 적중이면 DB 를 건너뛰고(요청마다 도는 고빈도
 *       읽기 보호), 미스면 users+연결 테이블에서 조립해 캐시에 채운다. 판정 자체는 도메인 순수 함수다.
 * 운영: 역할/권한 쓰기(계정 관리 유스케이스)가 invalidateGrants 를 불러 변경이 다음 요청에 바로 보인다.
 */
@Injectable()
export class AuthorizationService implements Authorization {
  constructor(
    @Inject(AUTH_ACCOUNT_STORE) private readonly store: AuthAccountStore,
    @Inject(GRANTS_CACHE) private readonly cache: GrantsCache,
    @Inject(TENANT_CONTEXT) private readonly tenant: TenantContext,
    private readonly rowScopes: RowScopeContributorRegistry,
  ) {}

  async snapshotOf(userId: string): Promise<AuthSnapshot | null> {
    const cached = await this.cache.get(userId);
    if (cached) return cached;
    // 미스 — 계정과 연결 테이블에서 스냅샷을 조립해 캐시에 채운다(다음 요청은 적중).
    const user = await this.store.findUserById(userId);
    if (!user) return null;
    const grants = await this.store.loadGrants(userId);
    const snapshot: AuthSnapshot = {
      principal: {
        userId: user.id,
        domainId: this.tenant.domainId(),
        loginId: user.loginId,
        name: user.name,
        isSuper: user.isSuper,
        isAdmin: user.isAdmin,
      },
      grants,
    };
    await this.cache.set(userId, snapshot);
    return snapshot;
  }

  async grantsOf(principal: AuthPrincipal): Promise<Grants> {
    const snapshot = await this.snapshotOf(principal.userId);
    // 사용자가 사라졌으면 빈 grants — 아무 역할/권한도 통과하지 못한다(fail-closed).
    return snapshot?.grants ?? { roles: [], permissions: {} };
  }

  hasRole(grants: Grants, roles: string[] | null, flags?: PrincipalFlags): boolean {
    return hasRole(grants, roles, flags);
  }

  hasPermission(grants: Grants, key: string | null, flags?: PrincipalFlags): boolean {
    return hasPermission(grants, key, flags);
  }

  rowScope(grants: Grants, principal: AuthPrincipal): Scope {
    return buildRowScope(grants, principal, this.rowScopes);
  }

  invalidateGrants(): Promise<void> {
    return this.cache.invalidateAll();
  }

  async definedPermissionKeys(): Promise<Set<string>> {
    const cached = await this.cache.getDefinedKeys();
    if (cached) return new Set(cached);
    // 미스 — 현재 테넌트의 권한 키를 모아 캐시에 채운다(권한 쓰기가 invalidateAll 로 비운다).
    const keys = (await this.store.findAllPermissions()).map((permission) => permission.key);
    await this.cache.setDefinedKeys(keys);
    return new Set(keys);
  }
}
