import { describe, it, expect } from 'vitest';
import type { MenuNode } from '../lib/api/meta-types';
import { toAppRoutes, toAppNav, toAppTabs } from './menu-nav';

// 메뉴 노드 한 건(테스트에 필요한 필드만 덮어쓰기) — 나머지는 중립 기본값.
function node(over: Partial<MenuNode> & Pick<MenuNode, 'name' | 'menuType'>): MenuNode {
  return {
    id: over.name,
    label: over.name,
    description: null,
    category: null,
    parentId: null,
    rank: 0,
    icon: null,
    path: `/${over.name}`,
    template: over.menuType === 'SCREEN' ? over.name : null,
    resourceUrl: null,
    gridSaveUrl: null,
    idField: 'id',
    pageSize: 20,
    fixedColumns: null,
    detailLayout: null,
    splitRatio: null,
    authority: null,
    visible: true,
    children: [],
    ...over,
  };
}

describe('menu nav 변환', () => {
  it('toAppRoutes — SCREEN 만 평면 라우트로, 그룹은 자식을 따라 내려가 푼다', () => {
    const tree: MenuNode[] = [
      node({ name: 'home', menuType: 'SCREEN' }),
      node({
        name: 'group',
        menuType: 'MENU',
        children: [node({ name: 'orders', menuType: 'SCREEN' })],
      }),
    ];
    const routes = toAppRoutes(tree);
    expect(routes.map((r) => r.path)).toEqual(['/home', '/orders']);
    expect(routes.every((r) => r.template !== null)).toBe(true); // 그룹은 안 들어온다
  });

  it('toAppNav — 그룹은 자식을 품는 그룹으로, 화면은 링크로 보존한다', () => {
    const tree: MenuNode[] = [
      node({
        name: 'group',
        menuType: 'MENU',
        children: [node({ name: 'orders', menuType: 'SCREEN' })],
      }),
    ];
    const nav = toAppNav(tree);
    expect(nav[0].kind).toBe('group');
    expect(nav[0].kind === 'group' && nav[0].children[0].kind).toBe('link');
  });
});

describe('toAppTabs — 하단 탭바 분배', () => {
  it('최상위 SCREEN 을 maxNavTabs 까지 내비로, 초과분은 더보기로 떨어뜨린다(rank 순 보존)', () => {
    const tree: MenuNode[] = [
      node({ name: 'home', menuType: 'SCREEN' }),
      node({ name: 'explore', menuType: 'SCREEN' }),
      node({ name: 'alarm', menuType: 'SCREEN' }),
      node({ name: 'orders', menuType: 'SCREEN' }),
    ];
    const { navTabs, overflow } = toAppTabs(tree, 3);
    expect(navTabs.map((t) => t.path)).toEqual(['/home', '/explore', '/alarm']);
    // 4번째(orders)는 더보기로
    expect(overflow).toHaveLength(1);
    expect(overflow[0].kind === 'link' && overflow[0].href).toBe('/orders');
  });

  it('최상위 그룹(MENU)은 내비가 아니라 더보기로(자식 포함)', () => {
    const tree: MenuNode[] = [
      node({ name: 'home', menuType: 'SCREEN' }),
      node({
        name: 'settings',
        menuType: 'MENU',
        children: [node({ name: 'alarm', menuType: 'SCREEN' })],
      }),
    ];
    const { navTabs, overflow } = toAppTabs(tree, 3);
    expect(navTabs.map((t) => t.path)).toEqual(['/home']); // 그룹은 내비 후보 아님
    expect(overflow[0].kind).toBe('group');
    expect(overflow[0].kind === 'group' && overflow[0].children[0].kind === 'link').toBe(true);
  });

  it('내비 자격 화면이 0 이면 navTabs 는 빈 배열(전체가 더보기로)', () => {
    const tree: MenuNode[] = [
      node({ name: 'settings', menuType: 'MENU', children: [node({ name: 'a', menuType: 'SCREEN' })] }),
    ];
    const { navTabs, overflow } = toAppTabs(tree, 3);
    expect(navTabs).toEqual([]);
    expect(overflow).toHaveLength(1);
  });

  it('내비로 올라간 최상위 SCREEN 은 더보기에서 중복되지 않는다', () => {
    const tree: MenuNode[] = [
      node({ name: 'home', menuType: 'SCREEN' }),
      node({ name: 'explore', menuType: 'SCREEN' }),
    ];
    const { navTabs, overflow } = toAppTabs(tree, 3);
    expect(navTabs).toHaveLength(2);
    expect(overflow).toEqual([]); // 둘 다 내비로 올라감 → 더보기 비어 있음
  });
});
