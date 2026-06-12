import { CrudAction, crudPermissionKey } from './crud-permission';

/**
 * 메뉴/버튼 → 권한 키 환원 — 화면(메뉴) 단위 CRUD 권한 키의 단일 환원점(순수·부수효과 없음).
 *
 * 무엇: 한 메뉴가 가리키는 "권한 베이스"(데이터 화면=엔티티명·시스템/커스텀 화면=메뉴 이름)를 뽑고,
 *       버튼이 명시 선언한 동작 분류(create|update|delete)와 합쳐 `{베이스}:{동작}` 권한 키를 만든다.
 * 역할: 화면 메타 응답의 버튼을 권한으로 거를 때(ScreenMetaAuthorityInterceptor) 어떤 키를 요구할지
 *       결정한다 — 데이터 화면은 0065 의 `{entity}:{action}` 와 동일 키로 환원돼 CrudPermissionGuard 와
 *       이중 강제되고, 시스템/커스텀 화면은 `{menu.name}:{action}` 키로 버튼이 제거된다.
 * 운영: 버튼이 권한 분류를 메타에 명시 선언했을 때만 키를 요구한다 — 이름·동작 키로 추론하지 않는다.
 */

/** 권한 환원에 필요한 메뉴의 최소 형상(구조 타입) — Menu 가 이 형상을 만족한다. */
export interface MenuPermissionShape {
  resourceUrl: string | null;
  menuType: string;
  name: string;
}

/** 권한 환원에 필요한 버튼의 최소 형상(구조 타입). 명시 권한 키(auth)와 동작 분류(permissionAction)만 본다. */
export interface ButtonPermissionShape {
  auth: string | null;
  permissionAction?: 'create' | 'update' | 'delete' | null;
}

/** `resourceUrl=/data/{entity}` 에서 엔티티명을 뽑는다 — 데이터 화면이 아니면 null(crud-permission 의 라우트 파싱과 동형). */
export function entityOfResourceUrl(resourceUrl: string | null): string | null {
  if (!resourceUrl) return null;
  const match = resourceUrl.match(/^\/data\/([^/?#]+)/);
  return match ? match[1] : null;
}

/**
 * 메뉴의 권한 베이스 — 데이터 화면이면 엔티티명, 그 외 SCREEN 이면 메뉴 이름, 그룹(MENU)이면 null.
 * 데이터 화면이 엔티티로 환원되므로 데이터 CUD 는 0065 의 `{entity}:{action}` 와 완전히 같은 키가 된다.
 */
export function menuPermissionBase(menu: MenuPermissionShape): string | null {
  return entityOfResourceUrl(menu.resourceUrl) ?? (menu.menuType === 'SCREEN' ? menu.name : null);
}

/**
 * 한 버튼이 노출되려면 보유해야 하는 권한 키 — 없으면(null) 권한 무관(항상 노출).
 * 우선순위: 명시 auth 키 > permissionAction 환원. 그룹 메뉴(베이스 null)면 환원 불가라 항상 노출.
 */
export function requiredButtonKey(button: ButtonPermissionShape, menu: MenuPermissionShape): string | null {
  if (button.auth) return button.auth;
  if (!button.permissionAction) return null;
  const base = menuPermissionBase(menu);
  return base ? crudPermissionKey(base, button.permissionAction as CrudAction) : null;
}
