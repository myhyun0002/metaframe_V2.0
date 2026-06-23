import { Menu } from '../domain/model/menu';
import { MenuColumn } from '../domain/model/menu-column';
import { ScreenMeta } from '../domain/model/screen-meta';
import { MenuCache } from '../domain/port/out/menu-cache';
import { MenuRepository } from '../domain/port/out/menu-repository';
import { CodeMapProvider } from './code-map-provider';
import { GetScreenMetaService } from './get-screen-meta.service';
import { TermMapProvider } from './term-map-provider';

// 용어 맵을 빈 맵으로 돌려주는 페이크 — 라벨 해석은 도메인 테스트가 따로 검증하므로 여기선 흐름만 본다.
const termMaps = { load: jest.fn().mockResolvedValue({}) } as unknown as TermMapProvider;

// 코드 맵 페이크 — 요청된 그룹을 그대로 기록하고 STATUS 그룹만 코드값을 돌려준다(옵션 bake-in 흐름 검증용).
function fakeCodeMaps() {
  return {
    loadMap: jest.fn().mockImplementation((groups: string[]) =>
      Promise.resolve(
        Object.fromEntries(
          groups.map((group) => [
            group,
            group === 'STATUS'
              ? [{ id: 'd1', parentId: 'g1', name: '10', description: '판매중', rank: 10 }]
              : [],
          ]),
        ),
      ),
    ),
  } as unknown as CodeMapProvider & { loadMap: jest.Mock };
}

const SCREEN: Menu = {
  id: 'brands',
  name: 'brands',
  label: '',
  description: null,
  category: null,
  parentId: null,
  rank: 0,
  menuType: 'SCREEN',
  icon: 'trophy',
  path: '/brands',
  template: 'grid',
  resourceUrl: '/recommendations/brands',
  gridSaveUrl: null,
  idField: 'normalizedKey',
  pageSize: 20,
  fixedColumns: null,
  detailLayout: null,
  splitRatio: null,
  authority: null,
  visible: true,
};

/** 테스트용 컬럼 — 바인딩 필드만 지정하고 나머지는 기본값으로 채운다. */
function column(over: Partial<MenuColumn> & Pick<MenuColumn, 'id' | 'name'>): MenuColumn {
  return {
    menuId: 'brands',
    term: null,
    description: null,
    label: '',
    colType: 'string',
    rank: 0,
    virtualField: false,
    ignoreOnSave: false,
    gridRank: 1,
    gridWidth: null,
    gridAlign: null,
    gridFormat: null,
    gridEditor: null,
    searchRank: null,
    searchEditor: null,
    searchOper: null,
    searchInitVal: null,
    sortRank: null,
    reverseSort: false,
    formEditor: null,
    formValidator: null,
    defVal: null,
    refType: null,
    refName: null,
    refUrl: null,
    refEntity: null,
    refValueField: null,
    refDisplayField: null,
    refFieldMap: null,
    ...over,
  };
}

/** 읽기 메서드를 빈 결과로 채운 저장소 목 — 테스트가 필요한 것만 덮어쓴다. */
function fakeRepo(over: Partial<MenuRepository> = {}): MenuRepository {
  return {
    findMenuByPath: jest.fn().mockResolvedValue(SCREEN),
    findColumnsByMenuId: jest.fn().mockResolvedValue([]),
    findButtonsByMenuId: jest.fn().mockResolvedValue([]),
    findDetailsByMenuId: jest.fn().mockResolvedValue([]),
    findDetailColumns: jest.fn().mockResolvedValue([]),
    findDetailButtons: jest.fn().mockResolvedValue([]),
    ...over,
  } as unknown as MenuRepository;
}

class FakeCache implements MenuCache {
  screens = new Map<string, ScreenMeta>();
  setScreenCalls = 0;
  async getTree() {
    return null;
  }
  async setTree() {}
  async getScreen(path: string) {
    return this.screens.get(path) ?? null;
  }
  async setScreen(path: string, meta: ScreenMeta) {
    this.screens.set(path, meta);
    this.setScreenCalls += 1;
  }
  async invalidate() {
    this.screens.clear();
  }
}

describe('GetScreenMetaService', () => {
  it('캐시 미스면 메뉴+컬럼+버튼+상세를 읽어 조립하고 캐시에 채운다', async () => {
    const cache = new FakeCache();
    const service = new GetScreenMetaService(fakeRepo(), cache, termMaps, fakeCodeMaps());

    const meta = await service.execute('/brands');

    expect(meta?.menu.path).toBe('/brands');
    expect(meta?.details).toEqual([]); // 상세 섹션이 없어도 shape 는 항상 있다
    expect(cache.setScreenCalls).toBe(1);
  });

  it('path 에 화면이 없으면 null 을 돌려주고 캐시를 채우지 않는다', async () => {
    const cache = new FakeCache();
    const repo = fakeRepo({ findMenuByPath: jest.fn().mockResolvedValue(null) });
    const service = new GetScreenMetaService(repo, cache, termMaps, fakeCodeMaps());

    const meta = await service.execute('/nope');

    expect(meta).toBeNull();
    expect(cache.setScreenCalls).toBe(0);
    expect(repo.findColumnsByMenuId).not.toHaveBeenCalled();
  });

  it('executeByResource 는 resource_url 로 메뉴를 찾아 같은 조립을 태운다', async () => {
    const cache = new FakeCache();
    const repo = fakeRepo({ findMenuByResourceUrl: jest.fn().mockResolvedValue(SCREEN) });
    const service = new GetScreenMetaService(repo, cache, termMaps, fakeCodeMaps());

    const meta = await service.executeByResource('/recommendations/brands');

    expect(meta?.menu.path).toBe('/brands');
    expect(repo.findMenuByResourceUrl).toHaveBeenCalledWith('/recommendations/brands');
  });

  it('executeByResource 는 그 resource 의 화면이 없으면 null', async () => {
    const cache = new FakeCache();
    const repo = fakeRepo({ findMenuByResourceUrl: jest.fn().mockResolvedValue(null) });
    const service = new GetScreenMetaService(repo, cache, termMaps, fakeCodeMaps());

    expect(await service.executeByResource('/data/nope')).toBeNull();
    expect(repo.findColumnsByMenuId).not.toHaveBeenCalled();
  });

  it('캐시 적중이면 저장소를 호출하지 않는다', async () => {
    const cache = new FakeCache();
    cache.screens.set('/brands', { menu: SCREEN, columns: [], buttons: [], details: [] });
    const repo = fakeRepo({ findMenuByPath: jest.fn() });
    const service = new GetScreenMetaService(repo, cache, termMaps, fakeCodeMaps());

    const meta = await service.execute('/brands');

    expect(meta?.menu.id).toBe('brands');
    expect(repo.findMenuByPath).not.toHaveBeenCalled();
  });

  it('공통코드 바인딩 컬럼의 그룹만 코드 맵으로 읽어 옵션을 bake-in 한다', async () => {
    const cache = new FakeCache();
    const codeMaps = fakeCodeMaps();
    const repo = fakeRepo({
      findColumnsByMenuId: jest.fn().mockResolvedValue([
        column({ id: 'c1', name: 'status', gridEditor: 'code-combo', refType: 'CommonCode', refName: 'STATUS' }),
        column({ id: 'c2', name: 'plain', gridRank: 2 }), // 비바인딩 컬럼 — 그룹 수집 대상 아님
      ]),
    });
    const service = new GetScreenMetaService(repo, cache, termMaps, codeMaps);

    const meta = await service.execute('/brands');

    expect(codeMaps.loadMap).toHaveBeenCalledWith(['STATUS']);
    // 바인딩 컬럼만 옵션이 실리고(코드값·표시명·순서), 내부 식별자(id·parentId)는 새지 않는다.
    expect(meta?.columns.find((c) => c.name === 'status')?.options).toEqual([
      { name: '10', description: '판매중', rank: 10 },
    ]);
    expect(meta?.columns.find((c) => c.name === 'plain')?.options).toBeUndefined();
  });
});
