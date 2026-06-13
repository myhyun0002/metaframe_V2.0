/**
 * 메뉴 ↔ 엔티티(권한 키) 환원 — 화면(메뉴) 단위 CRUD 권한의 단일 출처(순수·부수효과 없음).
 *
 * 역할: 역할 권한 모달이 메뉴 트리를 권위로 쓸 때, 각 메뉴가 가리키는 엔티티(`resourceUrl=/data/{entity}`)를
 *       뽑아 `{entity}:{action}` 권한 키로 환원한다. "화면(메뉴) 단위 CRUD ↔ 0065 권한 키"가 갈라지지 않게
 *       하는 유일 환원점(문자열 흩기 0). resourceUrl 없는 메뉴(커스텀 화면·그룹 노드)는 읽고 쓸 데이터가
 *       없으므로 CRUD 격자에서 빠진다(死메타 방지).
 * 운영: 모달이 GET /menus 트리를 받아 collectScreenMenus 로 평탄화하고, 격자 체크가 menuCrudKey 로 만든
 *       권한 키를 역할에 부여/회수한다.
 */

import type { CrudMatrixAction } from './crud-matrix';

/** 메뉴 트리의 한 노드(필요한 필드만 — 구조 타입). MenuNode 가 이 형상을 만족한다. */
export interface MenuLike {
  id: string;
  label: string;
  resourceUrl: string | null;
  children: MenuLike[];
}

/** 메뉴가 가리키는 엔티티명 — `/data/{entity}` 에서 뽑는다. resourceUrl 없거나 형식이 아니면 null. */
export function entityOfMenu(menu: { resourceUrl: string | null }): string | null {
  if (!menu.resourceUrl) return null;
  const match = menu.resourceUrl.match(/^\/data\/([^/?#]+)/);
  return match ? match[1] : null;
}

/** 엔티티+동작 → 권한 키(`{entity}:{action}`) — crud-matrix 와 같은 형식(백엔드 계약). */
export function menuCrudKey(entity: string, action: CrudMatrixAction): string {
  return `${entity}:${action}`;
}

/** 권한 모달이 보는 메뉴 노드 최소 형상 — MenuNode 가 이 형상을 만족한다(구조 타입). */
export interface PermissionMenuNode {
  id: string;
  name: string;
  label: string;
  menuType: 'MENU' | 'SCREEN';
  resourceUrl: string | null;
  authority: string[] | null;
  children: PermissionMenuNode[];
}

/**
 * 메뉴의 권한 베이스 — 데이터 화면이면 엔티티명, 그 외 SCREEN 이면 메뉴 이름, 그룹(MENU)이면 null.
 * `{base}:{action}` CUD 권한 키와 백엔드 `menuPermissionBase`(auth)의 환원이 갈라지지 않는 단일 출처(웹측).
 */
export function menuPermissionBase(menu: {
  resourceUrl: string | null;
  menuType: 'MENU' | 'SCREEN';
  name: string;
}): string | null {
  return entityOfMenu(menu) ?? (menu.menuType === 'SCREEN' ? menu.name : null);
}

/** 권한 격자 한 행 — 모든 SCREEN 메뉴(데이터·시스템·커스텀). read=authority·CUD={base}:{action}. */
export interface PermissionScreen {
  id: string;
  label: string;
  /** `{base}:{action}` 의 베이스 — 데이터=entity·시스템/커스텀=menu.name. */
  base: string;
  /** 데이터 화면(resourceUrl=/data/{entity}) 여부 — read 토글 시 `{base}:read` 동반 부여/회수. */
  isData: boolean;
  /** 이 메뉴의 현재 가시성 역할 목록(read 토글 대상). null/빈 배열=무제한. */
  authority: string[] | null;
  depth: number;
}

/**
 * 메뉴 트리(서브트리 포함)에서 권한 격자에 올릴 **모든 SCREEN 메뉴**를 평탄화한다 — 깊이 순서 보존.
 * 데이터 화면뿐 아니라 시스템/커스텀 화면(resourceUrl 없는 SCREEN)도 포함한다(menuPermissionBase 가 베이스를 가른다).
 * 그룹(MENU)은 읽고 쓸 화면이 없어 행에서 빠지되 자식은 계속 탐색한다.
 */
export function collectPermissionScreens(nodes: PermissionMenuNode[], depth = 0): PermissionScreen[] {
  const out: PermissionScreen[] = [];
  for (const node of nodes) {
    const base = menuPermissionBase(node);
    if (base) {
      out.push({
        id: node.id,
        label: node.label,
        base,
        isData: entityOfMenu(node) !== null,
        authority: node.authority,
        depth,
      });
    }
    out.push(...collectPermissionScreens(node.children, depth + 1));
  }
  return out;
}

/** 권한 격자 한 칸의 표시 상태 — 체크 여부와 비활성 여부(순수 계산). */
export interface PermissionCellState {
  checked: boolean;
  disabled: boolean;
}

/**
 * 조회(가시성) 칸 상태 — menus.authority 멤버십을 켜고 끈다.
 * 진행 중(busy)일 때만 잠긴다. 조회는 다른 칸의 상위 게이트가 아니다(독립 게이팅).
 */
export function readCellState(opts: { on: boolean; busy: boolean }): PermissionCellState {
  return { checked: opts.on, disabled: opts.busy };
}

/**
 * 생성·수정·삭제 칸 상태 — `{base}:{action}` role_permission 을 켜고 끈다.
 * 조회 칸과 **독립**이다: 조회를 꺼둬도 CUD 를 켤 수 있다(read 상태를 보지 않는다). 잠기는 경우는
 * 진행 중(busy)이거나 현재 사용자가 그 권한을 위임할 수 없을 때(canGrant=false·서버가 최종 강제)뿐이다.
 */
export function cudCellState(opts: { has: boolean; busy: boolean; canGrant: boolean }): PermissionCellState {
  return { checked: opts.has, disabled: opts.busy || !opts.canGrant };
}

/** 트리에서 CRUD 격자에 올릴 화면 메뉴 한 행 — 라벨·엔티티·트리 깊이(들여쓰기). */
export interface ScreenMenu {
  id: string;
  label: string;
  entity: string;
  depth: number;
}

/** 메뉴 트리(서브트리 포함)에서 resourceUrl 이 있는 화면 메뉴만 평탄화한다 — 깊이 순서 보존. */
export function collectScreenMenus(nodes: MenuLike[], depth = 0): ScreenMenu[] {
  const out: ScreenMenu[] = [];
  for (const node of nodes) {
    const entity = entityOfMenu(node);
    if (entity) out.push({ id: node.id, label: node.label, entity, depth });
    out.push(...collectScreenMenus(node.children, depth + 1));
  }
  return out;
}
