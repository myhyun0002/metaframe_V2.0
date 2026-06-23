import { Menu, MenuNode } from './menu';
import { resolveTerm, TermMap } from './terminology';

/**
 * 표면 분리 예약 토큰 — menus.category 값이 이것이면 "전 표면 공용"(웹·모든 디바이스 표면에 노출).
 *
 * 3-버킷 의미(menus.category): `null`=기본 표면(웹/데스크톱·device 쿼리에서 제외)·`'*'`=전 표면 공용·
 * `<표면코드>`=그 표면 전용. 도메인색 없는 중립 와일드카드라 실제 표면 코드는 절대 이 값일 수 없다(규약).
 */
export const ALL_SURFACES = '*';

/**
 * 평평한 메뉴 목록을 중첩 트리로 조립한다 — 순수 함수(부수효과·I/O 없음).
 *
 * 무엇: DB 에서 한 줄씩 읽은 Menu[] 를 parentId 기준으로 부모-자식 트리(MenuNode[])로 묶고, 각 노드의
 *       label 을 용어 맵에서 menu.{name} 으로 해석해 채운다(라벨 baked-in).
 * 규칙: ① visible=false 는 네비에서 제외(라우트는 살아 있으나 트리엔 안 보임) — includeHidden=true 면 포함(빌더용)
 *       ② 같은 부모 아래 형제는 rank 오름차순(동률이면 name asc)으로 정렬
 *       ③ parentId 가 가리키는 부모가 (숨김/누락 등으로) 보이지 않으면 그 노드는 루트로 승격(유실 방지)
 *       ④ surface 가 주어지면 표면 필터 — category 가 전 표면(ALL_SURFACES='*')이거나 surface 와 같은 메뉴만
 *          남긴다(null 기본 표면·타 표면은 제외 → 모바일에 웹 메뉴 누수 0). 미지정(undefined)이면 필터 없음
 *          (표면 무관 전체·웹 경로 완전 비파괴).
 * 운영: 사이드바·⌘K·브레드크럼은 기본(숨김 제외·표면 무관) 트리를, 메뉴 관리 빌더는 숨김 포함 트리를,
 *       모바일 셸은 자기 표면(surface)으로 거른 트리를 받는다. 입력 배열은 변경하지 않는다(복사).
 */
export function buildMenuTree(
  menus: Menu[],
  terms: TermMap,
  options: { includeHidden?: boolean; surface?: string } = {},
): MenuNode[] {
  // 보이는 메뉴만(빌더는 숨김 포함) 노드로 만들고 id→노드 맵을 둔다(자식 부착 시 부모를 O(1) 로 찾기 위해).
  // 노드를 만들 때 label 을 용어 맵에서 해석해 채운다(원본 행의 빈 label 을 표시 라벨로).
  const nodes = new Map<string, MenuNode>();
  for (const menu of menus) {
    // 표면 필터(surface 지정 시): 전 표면(category='*') + 해당 표면(category=surface)만 통과.
    // null(기본 표면=웹)·타 표면은 제외된다(null !== '*' 이고 null !== surface 이므로 자연히 걸러짐).
    if (options.surface !== undefined && menu.category !== ALL_SURFACES && menu.category !== options.surface) {
      continue;
    }
    if (options.includeHidden || menu.visible) {
      nodes.set(menu.id, { ...menu, label: resolveTerm(terms, 'menu', menu.name).text, children: [] });
    }
  }

  const roots: MenuNode[] = [];
  for (const node of nodes.values()) {
    // 부모가 보이는 노드면 그 자식으로, 아니면(루트이거나 부모가 숨김/누락) 루트로 둔다.
    const parent = node.parentId !== null ? nodes.get(node.parentId) : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  // 루트와 모든 children 을 형제 순서(rank→label)로 정렬해 렌더 순서를 결정적으로 만든다.
  sortSiblings(roots);
  for (const node of nodes.values()) {
    sortSiblings(node.children);
  }
  return roots;
}

/** 형제 노드를 rank 오름차순, 동률이면 name 오름차순으로 제자리 정렬한다(name 은 안정적·locale 무관). */
function sortSiblings(siblings: MenuNode[]): void {
  siblings.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
}
