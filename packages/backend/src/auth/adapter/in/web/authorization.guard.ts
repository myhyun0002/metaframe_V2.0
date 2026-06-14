import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ActionRegistry } from '../../../../shared/action/action-registry';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import {
  GET_SCREEN_META_USE_CASE,
  GetScreenMetaUseCase,
} from '../../../../platform/application/port/in/get-screen-meta.use-case';
import {
  LIST_MENUS_USE_CASE,
  ListMenusUseCase,
} from '../../../../platform/application/port/in/list-menus.use-case';
import { crudPermissionKey } from '../../../domain/model/crud-permission';
import { AUTHORIZATION, Authorization } from '../../../application/port/in/authorization.use-case';
import { REQUIRE_PERMISSION_KEY, REQUIRE_SUPER_KEY, RequirePermissionMeta } from './account-flags.decorator';
import { AuthRequest } from './auth-session';
import { IS_PUBLIC_KEY } from './public.decorator';

/** 요청 경로가 메타 URL(화면의 resource/save 계약 경로)에 속하는지 — 같거나 그 하위 세그먼트. */
function underUrl(requestPath: string, metaUrl: string | null): boolean {
  if (!metaUrl) return false;
  // 메타 URL 의 쿼리 부분은 경로 비교에서 뗀다(계약 경로만 본다).
  const base = metaUrl.split('?')[0];
  return requestPath === base || requestPath.startsWith(`${base}/`);
}

/** 트리를 평탄화한다 — 화면 데이터 URL 대조는 계층이 아니라 전체 메뉴 집합 기준이다. */
function flatten<T extends { children: T[] }>(nodes: T[]): T[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children)]);
}

/**
 * 권한 전역 가드 — 계정 플래그(@RequireSuper)·운영 라우트 권한 키(@RequirePermission)·화면(menus.authority)·
 * 액션(ActionHandler.requiredPermission) 계층의 서버측 강제 지점.
 *
 * 역할: 라우트 마킹 게이트 — @RequireSuper 라우트는 is_super 만, @RequirePermission 운영 라우트는 그 엔드포인트
 *       권한 키(`{base}:{action}`) 보유자(또는 super 단락)만 통과한다(관리 CRUD 의 접근 결정점). ② 화면 — GET
 *       /menus/screen?path= 는 그 화면의 authority 를, 화면의 resource_url/grid_save_url 에 속하는 데이터 요청은
 *       그 URL 을 쓰는 화면들의 authority 를 역할로 검사해 403 을 던진다(같은 URL 을 여러 화면이 쓰면 하나라도
 *       허용이면 통과). ④ 액션 — POST /actions/:key 는 등록 핸들러의 requiredPermission 을 권한 키로 검사한다.
 *       판정은 전부 Authorization 포트 하나다.
 * 운영: 화면 목록은 캐시된 메뉴 트리(보이는 메뉴)로 대조한다 — 숨김 화면의 데이터 URL 은 화면 메타 경로
 *       (/menus/screen) 검사로만 걸린다. 운영 라우트(관리 CRUD)는 @RequirePermission 키로 막히고, 그 화면
 *       authority 는 사이드바 가시성 전용이라 접근을 막지 않는다(가시성/접근 분리). 인증·CSRF 가드는 이미 통과한 뒤다.
 */
@Injectable()
export class AuthorizationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
    @Inject(GET_SCREEN_META_USE_CASE) private readonly screens: GetScreenMetaUseCase,
    @Inject(LIST_MENUS_USE_CASE) private readonly menus: ListMenusUseCase,
    private readonly actions: ActionRegistry,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    // 인증은 앞 가드(AuthGuard) 책임 — principal 이 없으면 이미 401 로 끊겼다.
    const principal = this.principals.get();
    if (!principal) return true;

    // super 영역 게이트 — @RequireSuper 마킹 라우트는 is_super 계정만 통과한다.
    this.assertSuperFlag(context, principal);
    // 운영 라우트 게이트 — @RequirePermission 마킹 라우트는 그 엔드포인트 권한 키 보유자(또는 super)만 통과한다.
    await this.assertRoutePermission(context, principal);

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const path = (request.originalUrl ?? request.url).split('?')[0];

    // ④ 액션 — 핸들러가 권한 키를 요구하면 grants 에 그 키가 있어야 한다.
    if (request.method === 'POST' && path.startsWith('/actions/')) {
      const key = decodeURIComponent(path.slice('/actions/'.length));
      const required = this.actions.find(key)?.requiredPermission;
      if (required) {
        const grants = await this.authorization.grantsOf(principal);
        if (!this.authorization.hasPermission(grants, required, principal)) {
          throw new ForbiddenException(
            `'${key}' 액션을 실행할 권한이 없어요. 관리자에게 '${required}' 권한 부여를 요청해 주세요.`,
          );
        }
      }
      return true;
    }

    // ② 화면 메타 — path 쿼리의 화면 authority 를 검사한다(메타가 없으면 컨트롤러의 404 안내에 맡긴다).
    if (request.method === 'GET' && path === '/menus/screen') {
      const target = request.query?.path;
      if (typeof target === 'string') {
        const meta = await this.screens.execute(target);
        if (meta) await this.assertScreenAllowed(principal, [meta.menu.authority], target);
      }
      return true;
    }

    // ② 화면 데이터 — 요청 경로가 속한 화면(resource/save URL 기준)들의 authority 를 검사한다.
    const tree = await this.menus.execute();
    const owners = flatten(tree).filter(
      (menu) => underUrl(path, menu.resourceUrl) || underUrl(path, menu.gridSaveUrl),
    );
    if (owners.length > 0) {
      await this.assertScreenAllowed(principal, owners.map((menu) => menu.authority), path);
    }
    return true;
  }

  /** @RequireSuper 마킹이 붙은 라우트는 is_super 계정이어야 한다 — 아니면 무엇이 왜 막혔는지 403. */
  private assertSuperFlag(
    context: ExecutionContext,
    principal: NonNullable<ReturnType<CurrentPrincipal['get']>>,
  ): void {
    const handlers = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(REQUIRE_SUPER_KEY, handlers) && !principal.isSuper) {
      throw new ForbiddenException(
        '플랫폼 운영자(super)만 접근할 수 있는 기능이에요. 권한이 필요하면 플랫폼 운영자에게 요청해 주세요.',
      );
    }
  }

  /**
   * @RequirePermission 마킹이 붙은 운영 라우트는 그 엔드포인트가 요구하는 권한 키(`{base}:{action}`)를
   * grants 에 가져야 한다 — super 는 hasPermission 내장 단락으로 통과하고, 비-super 는 키가 없으면 403(잠금 기본).
   * 권한 키가 카탈로그에 정의됐는지와 무관하게 강제한다(always-enforce — 운영 라우트는 고정 집합).
   */
  private async assertRoutePermission(
    context: ExecutionContext,
    principal: NonNullable<ReturnType<CurrentPrincipal['get']>>,
  ): Promise<void> {
    const meta = this.reflector.getAllAndOverride<RequirePermissionMeta>(REQUIRE_PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!meta) return;
    const key = crudPermissionKey(meta.base, meta.action);
    const grants = await this.authorization.grantsOf(principal);
    if (!this.authorization.hasPermission(grants, key, principal)) {
      throw new ForbiddenException(
        `이 기능을 사용할 권한이 없어요. 관리자에게 '${key}' 권한 부여를 요청해 주세요.`,
      );
    }
  }

  /** authority 목록 중 하나라도 통과하면 허용 — 전부 막히면 무엇이 왜 막혔고 뭘 하면 되는지 403. */
  private async assertScreenAllowed(
    principal: NonNullable<ReturnType<CurrentPrincipal['get']>>,
    authorities: (string[] | null)[],
    target: string,
  ): Promise<void> {
    const grants = await this.authorization.grantsOf(principal);
    const allowed = authorities.some((authority) => this.authorization.hasRole(grants, authority, principal));
    if (!allowed) {
      throw new ForbiddenException(
        `'${target}' 화면에 접근할 권한이 없어요. 관리자에게 이 화면의 허용 역할 부여를 요청해 주세요.`,
      );
    }
  }
}
