import { describe, it, expect } from 'vitest';
import type { MenuNode } from '../lib/api/meta-types';
import { toAppRoutes, toAppNav } from './menu-nav';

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
