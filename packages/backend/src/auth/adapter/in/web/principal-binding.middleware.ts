import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Response } from 'express';
import { CURRENT_PRINCIPAL, CurrentPrincipalContext } from '../../../../shared/auth/current-principal';
import { RequestTenantContext } from '../../../../shared/tenant/request-tenant-context';
import { TENANT_CONTEXT } from '../../../../shared/tenant/tenant-context';
import { AUTHORIZATION, Authorization } from '../../../application/port/in/authorization.use-case';
import { AuthRequest } from './auth-session';

/**
 * 테넌트·principal 바인딩 미들웨어 — 세션을 풀어 요청의 나머지 전부(가드·컨트롤러·리포지토리)가 보는
 * 테넌트 컨텍스트와 CurrentPrincipal 컨텍스트를 감는다(요청당 1회).
 *
 * 역할: 세션의 홈 테넌트 안에서 권한 스냅샷(캐시 read-through)을 로드한 뒤, 요청 나머지를 활성 테넌트로
 *       감고 principal·행 scope 를 함께 싣는다 — 이후 어느 모듈이든 인증을 모른 채 TenantContext·
 *       CurrentPrincipal 로 읽는다. 홈과 활성이 갈리는 경우는 super 도메인 전환뿐이고, 일반 사용자는 같다.
 * 운영: 세션이 없거나 계정이 사라졌으면 바인딩하지 않는다 — 테넌트는 폴백(기본 도메인)으로 해석되고,
 *       그 요청은 익명이라 AuthGuard 가 401 로 거른다.
 */
@Injectable()
export class PrincipalBindingMiddleware implements NestMiddleware {
  constructor(
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipalContext,
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
    @Inject(TENANT_CONTEXT) private readonly tenant: RequestTenantContext,
  ) {}

  async use(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
    const session = req.session;
    // 미인증 세션은 익명으로 통과시킨다(테넌트는 폴백 해석·차단은 AuthGuard 책임).
    if (!session?.userId || session.domainId == null) {
      next();
      return;
    }
    const homeDomainId = session.domainId;
    // 권한 스냅샷은 사용자의 홈 테넌트 안에서 로드한다 — 계정·grants 가 홈 도메인으로 스코프돼 있다.
    const snapshot = await this.tenant.run(homeDomainId, () =>
      this.authorization.snapshotOf(session.userId!),
    );
    if (!snapshot) {
      next();
      return;
    }
    // 행 scope 를 요청당 1회 합성해 함께 싣는다 — 데이터 쿼리들이 동기적으로 가져다 쓴다.
    const rowScope = this.authorization.rowScope(snapshot.grants, snapshot.principal);
    // 활성 테넌트 = super 가 도메인을 전환했으면 그 도메인, 아니면 홈. 일반 사용자는 항상 홈(전환 불가).
    // ★super 도 데이터는 이 활성 테넌트로만 스코프된다 — 격리 우회가 아니라 어느 테넌트로 좁힐지의 선택이다.
    const activeDomainId =
      snapshot.principal.isSuper && session.activeDomainId != null
        ? session.activeDomainId
        : homeDomainId;
    // 요청 나머지를 활성 테넌트로 감고 principal 도 같은 컨텍스트에 싣는다.
    this.tenant.run(activeDomainId, () =>
      this.principals.bind({ principal: snapshot.principal, rowScope }, () => next()),
    );
  }
}
