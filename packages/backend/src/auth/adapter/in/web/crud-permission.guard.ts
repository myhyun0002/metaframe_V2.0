import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import { crudRequirementsFor } from '../../../domain/model/crud-permission';
import { AUTHORIZATION, Authorization } from '../../../application/port/in/authorization.use-case';
import { AuthRequest } from './auth-session';

/**
 * CRUD 권한 가드(전역) — `/data/:entity` 의 데이터 동작(읽기·생성·수정·삭제)을 동작별 권한으로 게이트한다.
 *
 * 역할: 화면 가시성/접근(AuthorizationGuard)과 별개 계층인 동작 권한을 강제한다. 요청을 동작 권한 키로 풀어
 *       (GET=읽기·PUT=수정·DELETE=삭제·POST bulk=담긴 op별), 그 키가 *정의된 엔티티만* 막는다(★opt-in 비파괴).
 * 운영: 정의 키 집합은 테넌트별 캐시 read-through(definedPermissionKeys)라 요청당 DB 조회 0. 미정의 키는
 *       무가드라 레거시·인증 미도입·자동 시드 전 엔티티가 전부 파리티. super/admin 은 hasPermission 단락으로
 *       CRUD 권한 없이도 통과한다(0064). AuthModule 을 올린 호스트에서만 동작한다(opt-in).
 */
@Injectable()
export class CrudPermissionGuard implements CanActivate {
  constructor(
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const principal = this.principals.get();
    // 익명/미바인딩 — 인증 가드(401)·공개 라우트가 이미 처리한다(파리티).
    if (!principal) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const path = (request.originalUrl ?? request.url).split('?')[0];
    const requirement = crudRequirementsFor(request.method, path, request.body);
    if (!requirement) return true;

    // ★opt-in — 정의된(시드된) 권한 키만 강제한다. 하나도 정의 안 됐으면 무가드(미시드 엔티티 파리티).
    const defined = await this.authorization.definedPermissionKeys();
    const required = requirement.keys.filter((key) => defined.has(key));
    if (required.length === 0) return true;

    const grants = await this.authorization.grantsOf(principal);
    for (const key of required) {
      // super/admin 은 hasPermission 단락으로 통과 — 일반 역할은 그 키를 가져야 한다.
      if (!this.authorization.hasPermission(grants, key, principal)) {
        throw new ForbiddenException(
          `이 작업에 필요한 '${key}' 권한이 없어요. 운영자에게 권한 부여를 요청해 주세요.`,
        );
      }
    }
    return true;
  }
}
