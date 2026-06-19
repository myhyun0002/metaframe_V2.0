import { Menu, MenuNode } from '../domain/model/menu';
import { MenuCache } from '../domain/port/out/menu-cache';
import { MenuRepository } from '../domain/port/out/menu-repository';
import { ListMenusService } from './list-menus.service';
import { TermMapProvider } from './term-map-provider';

// 용어 맵을 빈 맵으로 돌려주는 페이크 — 라벨 해석은 도메인 테스트가 검증하므로 여기선 흐름만 본다.
const termMaps = { load: jest.fn().mockResolvedValue({}) } as unknown as TermMapProvider;

function menu(over: Partial<Menu> & Pick<Menu, 'id'>): Menu {
  return {
    name: over.id,
    label: '',
    description: null,
    parentId: null,
    rank: 0,
    menuType: 'MENU',
    icon: null,
    path: `/${over.id}`,
    template: null,
    resourceUrl: null,
    gridSaveUrl: null,
    idField: 'id',
    pageSize: 20,
    fixedColumns: null,
    detailLayout: null,
    splitRatio: null,
    authority: null,
    visible: true,
    ...over,
  };
}

/** 트리/화면 메타를 들고 있다 안 들고 있다 하는 인메모리 캐시 페이크. */
class FakeCache implements MenuCache {
  tree: MenuNode[] | null = null;
  setTreeCalls = 0;
  async getTree() {
    return this.tree;
  }
  async setTree(tree: MenuNode[]) {
    this.tree = tree;
    this.setTreeCalls += 1;
  }
  async getScreen() {
    return null;
  }
  async setScreen() {}
  async invalidate() {
    this.tree = null;
  }
}

describe('ListMenusService', () => {
  it('캐시 미스면 저장소에서 트리를 조립해 캐시에 채우고 돌려준다', async () => {
    const cache = new FakeCache();
    const findAllMenus = jest.fn().mockResolvedValue([menu({ id: 'a', rank: 1 }), menu({ id: 'b', rank: 0 })]);
    const repo = { findAllMenus } as unknown as MenuRepository;
    const service = new ListMenusService(repo, cache, termMaps);

    const tree = await service.execute();

    expect(findAllMenus).toHaveBeenCalledTimes(1);
    expect(tree.map((n) => n.id)).toEqual(['b', 'a']); // rank 순 정렬
    expect(cache.setTreeCalls).toBe(1);
    expect(cache.tree).toBe(tree);
  });

  it('캐시 적중이면 저장소를 호출하지 않는다', async () => {
    const cache = new FakeCache();
    cache.tree = [{ ...menu({ id: 'cached' }), children: [] }];
    const findAllMenus = jest.fn();
    const repo = { findAllMenus } as unknown as MenuRepository;
    const service = new ListMenusService(repo, cache, termMaps);

    const tree = await service.execute();

    expect(findAllMenus).not.toHaveBeenCalled();
    expect(tree.map((n) => n.id)).toEqual(['cached']);
  });
});
