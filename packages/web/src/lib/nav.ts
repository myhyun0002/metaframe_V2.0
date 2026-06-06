import type { MenuNode } from '@metaframe/web/lib/api';

/**
 * 셸 내비게이션 한 항목 — 사이드바·⌘K·브레드크럼이 공통으로 소비하는 최소 형태.
 *
 * 역할: DB 메뉴 트리(MenuNode)에서 "이동 가능한 화면"만 추려 라벨·경로·아이콘 키로 평탄화한다.
 * 셸 컴포넌트는 이 형태에만 의존하므로(메뉴 출처가 코드든 DB든) 소비처를 바꾸지 않아도 된다(§7.1).
 */
export interface NavItem {
  title: string; // 메뉴 라벨
  href: string; // 이동 경로
  icon: string; // lucide 아이콘 키(문자열 — 클라에서 컴포넌트로 매핑)
}

/** 사이드바 트리의 한 항목 — 이동 가능한 링크(SCREEN) 또는 자식을 접고/펴는 그룹(MENU). */
export type NavEntry = NavLink | NavGroup;

/** 이동 가능한 화면 링크(SCREEN 노드에서). */
export interface NavLink {
  kind: 'link';
  title: string;
  href: string;
  icon: string;
}

/** 접기/펼치기 그룹(MENU 노드에서) — 자식 링크/그룹을 품는다. */
export interface NavGroup {
  kind: 'group';
  title: string;
  icon: string;
  children: NavEntry[];
}

/**
 * 메뉴 트리를 네비 항목 평면 목록으로 변환한다 — 순수 함수.
 * 규칙: SCREEN(렌더 가능한 화면)만 링크로 낸다. 그룹(MENU)은 자식만 따라 내려가 펼친다.
 *       트리 순서(rank 정렬)는 백엔드에서 이미 잡혀 있으므로 그대로 깊이우선으로 펼친다.
 * 쓰임: ⌘K 팔레트·브레드크럼처럼 "이동 가능한 화면"만 평면 소비하는 곳(그룹은 비표시).
 */
export function toNavItems(tree: MenuNode[]): NavItem[] {
  const items: NavItem[] = [];
  for (const node of tree) {
    if (node.menuType === 'SCREEN') {
      items.push({ title: node.label, href: node.path, icon: node.icon ?? 'default' });
    }
    if (node.children.length > 0) {
      items.push(...toNavItems(node.children));
    }
  }
  return items;
}

/**
 * 메뉴 트리를 사이드바용 그룹 트리로 변환한다 — 순수 함수.
 * 규칙: MENU 노드는 자식을 품는 그룹으로, SCREEN 노드는 링크로 보존한다(평면화하지 않음).
 *       형제 순서(rank 정렬)는 백엔드 트리가 이미 잡아 둔 순서를 그대로 따른다.
 * 쓰임: 사이드바가 상위 메뉴를 접기/펼치기 헤더로, 하위 화면을 들여쓴 링크로 렌더한다.
 */
export function toNavTree(tree: MenuNode[]): NavEntry[] {
  return tree.map((node) => {
    if (node.menuType === 'MENU') {
      return {
        kind: 'group',
        title: node.label,
        icon: node.icon ?? 'default',
        children: toNavTree(node.children),
      };
    }
    return { kind: 'link', title: node.label, href: node.path, icon: node.icon ?? 'default' };
  });
}
