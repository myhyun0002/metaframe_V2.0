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

/** 화면 노드 1건을 라우트로 변환한다 — 아이콘 미지정이면 중립 기본값. */
function nodeToRoute(node: MenuNode): AppRoute {
  return {
    path: node.path,
    title: node.label,
    template: node.template,
    resourceUrl: node.resourceUrl,
    icon: node.icon ?? 'apps-outline',
  };
}

/**
 * 메뉴 트리를 이동 가능한 화면 라우트의 평면 목록으로 푼다 — 순수(깊이우선·트리 rank 순 보존).
 * SCREEN 노드만 라우트로 낸다. 그룹(MENU)은 자식만 따라 내려간다(그룹 자체는 라우트 없음).
 */
export function toAppRoutes(tree: MenuNode[]): AppRoute[] {
  const routes: AppRoute[] = [];
  for (const node of tree) {
    if (node.menuType === 'SCREEN') routes.push(nodeToRoute(node));
    if (node.children.length > 0) routes.push(...toAppRoutes(node.children));
  }
  return routes;
}

/** 하단 탭바 분배 결과 — 내비 슬롯(탭바)과 더보기로 떨어지는 나머지. */
export interface AppTabs {
  // 탭바 내비 슬롯으로 뜨는 최상위 화면(≤ maxNavTabs). rank 순.
  navTabs: AppRoute[];
  // 더보기(MoreScreen)가 리스트로 보여줄 나머지 — 내비 cap 초과 최상위 화면 + 모든 그룹(자식 포함).
  overflow: AppNavEntry[];
}

/**
 * 메뉴 트리를 하단 탭바 5-슬롯 프레임의 내용으로 분배한다 — 순수(분기 대신 데이터 규칙·단위 테스트 가능).
 *
 * 규칙: 최상위(루트) SCREEN 메뉴를 rank 순으로 보고, 앞에서 `maxNavTabs` 개까지를 내비 탭으로 올린다.
 *       그 뒤로 남는 최상위 SCREEN 과 모든 최상위 그룹(MENU·자식 포함)은 더보기(overflow)로 떨어진다.
 *       내비 자격 화면이 0 이면 navTabs 는 빈 배열(탭바는 더보기·FAB 만 — 빈 탭바 금지는 셸이 처리).
 * 운영: AppTabBar 가 navTabs 로 내비 슬롯을, MoreScreen 이 overflow 로 더보기 리스트를 그린다. 중앙 FAB·
 *       더보기 슬롯은 고정 프레임이라 이 변환에 안 들어온다(셸이 항상 그린다).
 */
export function toAppTabs(tree: MenuNode[], maxNavTabs: number): AppTabs {
  // 내비 후보 = 최상위 SCREEN(그룹은 펼치지 않는다 — "최상위 화면=주요 내비" 컨벤션).
  const topScreens = tree.filter((node) => node.menuType === 'SCREEN');
  const navScreens = topScreens.slice(0, Math.max(0, maxNavTabs));
  const navPaths = new Set(navScreens.map((node) => node.path));

  const overflow: AppNavEntry[] = [];
  for (const node of tree) {
    // 내비로 올라간 최상위 SCREEN 은 더보기에서 뺀다(중복 방지). 그 외 SCREEN·그룹은 더보기로.
    if (node.menuType === 'SCREEN' && navPaths.has(node.path)) continue;
    overflow.push(...toAppNav([node]));
  }
  return { navTabs: navScreens.map(nodeToRoute), overflow };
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
