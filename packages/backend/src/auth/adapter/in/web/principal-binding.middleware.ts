import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Response } from 'express';
import { CURRENT_PRINCIPAL, CurrentPrincipalContext } from '../../../../shared/auth/current-principal';
import { TENANT_CONTEXT, TenantContext } from '../../../../shared/tenant/tenant-context';
import { AUTHORIZATION, Authorization } from '../../../application/port/in/authorization.use-case';
import { AuthRequest } from './auth-session';

/**
 * principal 바인딩 미들웨어 — 세션을 풀어 요청의 나머지 전부(가드·컨트롤러·리포지토리)가 보는
 * CurrentPrincipal 컨텍스트를 감는다(요청당 1회).
 *
 * 역할: 세션의 userId 로 권한 스냅샷(캐시 read-through)을 로드해 principal 과 미리 합성한 행 scope 를
 *       AsyncLocalStorage 에 싣는다 — 이후 어느 모듈이든 인증을 모른 채 CURRENT_PRINCIPAL 로 읽는다.
 * 운영: 세션이 없거나, 세션 테넌트가 현재 테넌트와 다르거나(경계 넘는 세션 재사용 차단), 계정이
 *       사라졌으면 바인딩하지 않는다 — 그 요청은 익명이고 AuthGuard 가 401 로 거른다.
 */
@Injectable()
export class PrincipalBindingMiddleware implements NestMiddleware {
  constructor(
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipalContext,
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
    @Inject(TENANT_CONTEXT) private readonly tenant: TenantContext,
  ) {}

  async use(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
    const session = req.session;
    // 미인증 세션·테넌트 불일치 세션은 익명으로 통과시킨다(차단은 AuthGuard 책임).
    if (!session?.userId || session.domainId !== this.tenant.domainId()) {
      next();
      return;
    }
    const snapshot = await this.authorization.snapshotOf(session.userId);
    if (!snapshot) {
      next();
      return;
    }
    // 행 scope 를 요청당 1회 합성해 함께 싣는다 — 데이터 쿼리들이 동기적으로 가져다 쓴다.
    const rowScope = this.authorization.rowScope(snapshot.grants, snapshot.principal);
    this.principals.bind({ principal: snapshot.principal, rowScope }, () => next());
  }
}
