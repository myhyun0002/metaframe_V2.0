import type { MenuNode } from '../lib/api/meta-types';

/**
 * 모바일 셸 네비게이션 변환 — DB 메뉴 트리(MenuNode)를 앱 드로어(IonMenu)·라우팅이 쓰는 형태로 푼다.
 *
 * 무엇: 웹 사이드바와 같은 메뉴 메타를, 모바일 드로어용 네비 트리와 "이동 가능한 화면" 평면 목록으로 변환한다.
 * 역할: 셸 컴포넌트는 이 순수 형태에만 의존하므로 메뉴 출처(DB/표면)가 무엇이든 렌더 코드를 안 바꾼다(§7.1).
 *       라우트 빌드는 평면 화면 목록(AppRoute[])을, 드로어는 그룹 트리(AppNavEntry[])를 소비한다.
 */

/** 이동 가능한 화면 라우트 — 평면 목록(라우터가 이 목록으로 Route 를 만든다). */
export interface AppRoute {
  path: string;
  title: string;
  // 화면 컴포넌트 해석 키(menus.template). 그룹은 라우트가 없으므로 여기 안 들어온다.
  template: string | null;
  resourceUrl: string | null;
  icon: string;
}

/** 드로어 한 항목 — 화면 링크 또는 자식을 품는 그룹. */
export type AppNavEntry = AppNavLink | AppNavGroup;

export interface AppNavLink {
  kind: 'link';
  title: string;
  href: string;
  icon: string;
}

export interface AppNavGroup {
  kind: 'group';
  title: string;
  icon: string;
  children: AppNavEntry[];
}

/**
 * 메뉴 트리를 이동 가능한 화면 라우트의 평면 목록으로 푼다 — 순수(깊이우선·트리 rank 순 보존).
 * SCREEN 노드만 라우트로 낸다. 그룹(MENU)은 자식만 따라 내려간다(그룹 자체는 라우트 없음).
 */
export function toAppRoutes(tree: MenuNode[]): AppRoute[] {
  const routes: AppRoute[] = [];
  for (const node of tree) {
    if (node.menuType === 'SCREEN') {
      routes.push({
        path: node.path,
        title: node.label,
        template: node.template,
        resourceUrl: node.resourceUrl,
        icon: node.icon ?? 'apps-outline',
      });
    }
    if (node.children.length > 0) routes.push(...toAppRoutes(node.children));
  }
  return routes;
}

/**
 * 메뉴 트리를 드로어용 그룹 트리로 변환한다 — 순수(그룹은 자식을 품고, 화면은 링크로 보존).
 * 형제 순서는 백엔드 트리가 잡아 둔 rank 순을 그대로 따른다.
 */
export function toAppNav(tree: MenuNode[]): AppNavEntry[] {
  return tree.map((node) =>
    node.menuType === 'MENU'
      ? {
          kind: 'group',
          title: node.label,
          icon: node.icon ?? 'folder-outline',
          children: toAppNav(node.children),
        }
      : { kind: 'link', title: node.label, href: node.path, icon: node.icon ?? 'apps-outline' },
  );
}
