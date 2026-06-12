import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import { filterByPermission, hasPermission } from '../../../domain/model/grants';
import { MenuPermissionShape, requiredButtonKey } from '../../../domain/model/menu-permission';
import { AUTHORIZATION, Authorization } from '../../../application/port/in/authorization.use-case';
import { AuthRequest } from './auth-session';

/** 거름에 필요한 최소 형상 — 화면 메타의 버튼을 구조 타입으로만 본다(platform 내부 비결합). */
interface PermissionButton {
  auth: string | null;
  permissionAction?: 'create' | 'update' | 'delete' | null;
}
interface ScreenMetaShape {
  menu: MenuPermissionShape;
  buttons: PermissionButton[];
  details: Array<{ buttons: PermissionButton[] }>;
}

/**
 * 화면 메타 권한 인터셉터 — 화면 메타 응답(GET /menus/screen)의 마스터·상세 버튼을 요청자의 권한 키로
 * 걸러 권한 밖 버튼을 숨긴다(버튼 가시성 계층). 액션 실행을 막는 ActionHandler.requiredPermission(403)
 * 과는 별개 계층이다 — 이 인터셉터는 "보이느냐", requiredPermission 은 "실행되느냐"를 맡는다.
 *
 * 역할: 화면 메타 캐시는 권한 무관 전체본을 유지하고(권한별 캐시 키 폭발 방지), 응답 직전에만 거른다.
 *       마스터 버튼은 화면의 권한 베이스 + 버튼의 동작 분류(permissionAction)로 환원한 키 또는 명시 auth 키를
 *       요구한다 — 권한 없으면 응답에서 제거(우회 불가·시스템 화면 CUD 강제). 상세 버튼은 명시 auth 키만 본다.
 *       거름 규칙은 도메인 순수 함수(메뉴 트리 필터와 동형).
 * 운영: AuthModule 을 켠 호스트에서만 동작한다(전역 인터셉터·opt-in). 미도입 호스트는 전체 버튼 그대로다.
 */
@Injectable()
export class ScreenMetaAuthorityInterceptor implements NestInterceptor {
  constructor(
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const path = (request.originalUrl ?? request.url).split('?')[0];
    const principal = this.principals.get();
    // 화면 메타 응답이 아니거나 익명(공개 라우트 흐름)이면 손대지 않는다.
    if (request.method !== 'GET' || path !== '/menus/screen' || !principal) return next.handle();

    return next.handle().pipe(
      mergeMap(async (meta) => {
        const grants = await this.authorization.grantsOf(principal);
        const screen = meta as ScreenMetaShape;
        // 마스터 버튼은 화면 권한 베이스 + 동작 분류로 환원한 키로, 상세 버튼은 명시 auth 키로 거른다.
        return {
          ...screen,
          buttons: screen.buttons.filter((button) =>
            hasPermission(grants, requiredButtonKey(button, screen.menu), principal),
          ),
          details: screen.details.map((detail) => ({
            ...detail,
            buttons: filterByPermission(detail.buttons, grants, principal),
          })),
        };
      }),
    );
  }
}
