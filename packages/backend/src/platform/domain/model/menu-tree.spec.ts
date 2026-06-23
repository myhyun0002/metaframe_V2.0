import { Menu } from './menu';
import { buildTermMap } from './terminology';
import { buildMenuTree } from './menu-tree';

/** 테스트용 메뉴 한 건을 만든다(필요한 필드만 덮어쓰기). label 은 해석으로 채워지므로 빈값으로 둔다. */
function menu(over: Partial<Menu> & Pick<Menu, 'id'>): Menu {
  return {
    name: over.id,
    label: '',
    description: null,
    category: null,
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

const NO_TERMS = buildTermMap([]);

describe('buildMenuTree', () => {
  it('빈 목록이면 빈 트리', () => {
    expect(buildMenuTree([], NO_TERMS)).toEqual([]);
  });

  it('parentId 로 부모-자식을 중첩한다', () => {
    const tree = buildMenuTree(
      [menu({ id: 'parent' }), menu({ id: 'child', parentId: 'parent' })],
      NO_TERMS,
    );

    expect(tree).toHaveLength(1);
    expect(tree[0].id).toBe('parent');
    expect(tree[0].children.map((c) => c.id)).toEqual(['child']);
  });

  it('형제는 rank 오름차순, 동률이면 name 오름차순으로 정렬한다', () => {
    const tree = buildMenuTree(
      [menu({ id: 'b', rank: 2 }), menu({ id: 'a', rank: 1 }), menu({ id: 'c', rank: 1 })],
      NO_TERMS,
    );

    expect(tree.map((n) => n.id)).toEqual(['a', 'c', 'b']);
  });

  it('visible=false 메뉴는 트리에서 제외한다', () => {
    const tree = buildMenuTree(
      [menu({ id: 'shown' }), menu({ id: 'hidden', visible: false })],
      NO_TERMS,
    );

    expect(tree.map((n) => n.id)).toEqual(['shown']);
  });

  it('부모가 숨김/누락이면 자식을 루트로 승격한다(유실 방지)', () => {
    const tree = buildMenuTree(
      [
        menu({ id: 'hiddenParent', visible: false }),
        menu({ id: 'orphan', parentId: 'hiddenParent' }),
        menu({ id: 'ghost', parentId: 'does-not-exist' }),
      ],
      NO_TERMS,
    );

    expect(tree.map((n) => n.id).sort()).toEqual(['ghost', 'orphan']);
  });

  it('용어 맵으로 각 노드 label 을 menu.{name} 키로 해석해 채운다', () => {
    const terms = buildTermMap([{ category: 'menu', name: 'brands', locale: 'ko-KR', value: '브랜드 랭킹' }]);
    const tree = buildMenuTree([menu({ id: 'brands', name: 'brands' })], terms);
    expect(tree[0].label).toBe('브랜드 랭킹');
  });

  it('미등록 메뉴 용어는 ⚠ 마커로 채운다', () => {
    const tree = buildMenuTree([menu({ id: 'x', name: 'mystery' })], NO_TERMS);
    expect(tree[0].label).toBe('⚠menu.mystery');
  });

  it('입력 배열을 변경하지 않는다(불변)', () => {
    const input = [menu({ id: 'a' })];
    const snapshot = JSON.stringify(input);
    buildMenuTree(input, NO_TERMS);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('surface 미지정이면 표면과 무관하게 전부 포함한다(웹 경로·완전 비파괴)', () => {
    const tree = buildMenuTree(
      [
        menu({ id: 'web', category: null }),
        menu({ id: 'shared', category: '*' }),
        menu({ id: 'kiosk', category: 'X' }),
        menu({ id: 'pda', category: 'Y' }),
      ],
      NO_TERMS,
    );
    expect(tree.map((n) => n.id).sort()).toEqual(['kiosk', 'pda', 'shared', 'web']);
  });

  it('surface 지정이면 전 표면(*) + 해당 표면만 남기고 기본(null)·타 표면은 거른다(웹 메뉴 누수 0)', () => {
    const tree = buildMenuTree(
      [
        menu({ id: 'web', category: null }),
        menu({ id: 'shared', category: '*' }),
        menu({ id: 'kiosk', category: 'X' }),
        menu({ id: 'pda', category: 'Y' }),
      ],
      NO_TERMS,
      { surface: 'X' },
    );
    // shared(*)·kiosk(X)만 — web(null·기본 표면)·pda(Y·타 표면)는 제외.
    expect(tree.map((n) => n.id).sort()).toEqual(['kiosk', 'shared']);
  });
});
