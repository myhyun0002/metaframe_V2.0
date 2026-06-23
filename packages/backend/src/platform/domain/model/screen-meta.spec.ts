import { Menu } from './menu';
import { MenuColumn } from './menu-column';
import { MenuButton } from './menu-button';
import { MenuDetail, MenuDetailButton, MenuDetailColumn } from './menu-detail';
import { CodeMap } from './common-code';
import { buildTermMap } from './terminology';
import { assembleScreenMeta, codeGroupsOf } from './screen-meta';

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

/** 테스트용 컬럼(그리드 필드만 채우고 폼/룩업은 비움). label 은 해석으로 채워지므로 빈값으로 둔다. */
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
    gridRank: null,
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

function button(over: Partial<MenuButton> & Pick<MenuButton, 'id' | 'name'>): MenuButton {
  return {
    menuId: 'brands',
    term: null,
    text: '',
    rank: 0,
    icon: null,
    action: 'custom',
    position: 'top-left',
    style: 'default',
    auth: null,
    permissionAction: null,
    ...over,
  };
}

const NO_TERMS = buildTermMap([]);

describe('assembleScreenMeta', () => {
  it('메뉴·컬럼·버튼을 한 화면 메타로 합친다', () => {
    const meta = assembleScreenMeta(SCREEN, [column({ id: 'c1', name: 'brandName', gridRank: 1 })], [], NO_TERMS);
    expect(meta.menu.path).toBe('/brands');
    expect(meta.columns.map((c) => c.name)).toEqual(['brandName']);
    expect(meta.buttons).toEqual([]);
  });

  it('컬럼을 gridRank 오름차순으로, 숨김(null)은 맨 뒤로 정렬한다', () => {
    const meta = assembleScreenMeta(
      SCREEN,
      [
        column({ id: 'c3', name: 'searchVolume', gridRank: 3 }),
        column({ id: 'hidden', name: 'internalKey', gridRank: null }),
        column({ id: 'c1', name: 'rank', gridRank: 1 }),
      ],
      [],
      NO_TERMS,
    );
    expect(meta.columns.map((c) => c.name)).toEqual(['rank', 'searchVolume', 'internalKey']);
  });

  it('같은 gridRank 면 name 오름차순으로 정렬한다', () => {
    const meta = assembleScreenMeta(
      SCREEN,
      [column({ id: 'b', name: 'beta', gridRank: 1 }), column({ id: 'a', name: 'alpha', gridRank: 1 })],
      [],
      NO_TERMS,
    );
    expect(meta.columns.map((c) => c.name)).toEqual(['alpha', 'beta']);
  });

  it('버튼을 rank 오름차순(동률이면 name asc)으로 정렬한다', () => {
    const meta = assembleScreenMeta(
      SCREEN,
      [],
      [
        button({ id: 'b2', name: 'export', rank: 2 }),
        button({ id: 'b1b', name: 'beta', rank: 1 }),
        button({ id: 'b1a', name: 'alpha', rank: 1 }),
      ],
      NO_TERMS,
    );
    expect(meta.buttons.map((b) => b.name)).toEqual(['alpha', 'beta', 'export']);
  });

  it('용어 맵으로 메뉴 label·컬럼 label·버튼 text 를 키(menu/label/button.{name})로 해석해 채운다', () => {
    const terms = buildTermMap([
      { category: 'menu', name: 'brands', locale: 'ko-KR', value: '브랜드 랭킹' },
      { category: 'label', name: 'brandName', locale: 'ko-KR', value: '브랜드' },
      { category: 'button', name: 'export', locale: 'ko-KR', value: '내보내기' },
    ]);
    const meta = assembleScreenMeta(
      SCREEN,
      [column({ id: 'c1', name: 'brandName', gridRank: 1 })],
      [button({ id: 'b1', name: 'export', action: 'export', rank: 1 })],
      terms,
    );
    expect(meta.menu.label).toBe('브랜드 랭킹');
    expect(meta.columns[0].label).toBe('브랜드');
    expect(meta.buttons[0].text).toBe('내보내기');
  });

  it('명시 용어 키(term)가 있으면 그 키로 해석한다 — name 파생 키보다 우선', () => {
    const terms = buildTermMap([
      { category: 'label', name: 'language', locale: 'ko-KR', value: '언어' },
      { category: 'label', name: 'locale', locale: 'ko-KR', value: '잘못된 라벨' },
    ]);
    const meta = assembleScreenMeta(
      SCREEN,
      [column({ id: 'c1', name: 'locale', term: 'label.language', gridRank: 1 })],
      [],
      terms,
    );
    expect(meta.columns[0].label).toBe('언어');
    expect(meta.columns[0].term).toBe('label.language'); // 명시 키는 그대로 노출된다(빌더 편집용)
  });

  it('버튼도 명시 용어 키(term)가 있으면 그 키로 해석한다 — button.{name} 파생 키보다 우선(컬럼 동형)', () => {
    const terms = buildTermMap([
      { category: 'button', name: 'commit', locale: 'ko-KR', value: '반영' },
      { category: 'button', name: 'save', locale: 'ko-KR', value: '잘못된 문구' },
    ]);
    const meta = assembleScreenMeta(
      SCREEN,
      [],
      [button({ id: 'b1', name: 'save', term: 'button.commit', rank: 1 })],
      terms,
    );
    expect(meta.buttons[0].text).toBe('반영');
    expect(meta.buttons[0].term).toBe('button.commit'); // 명시 키는 그대로 노출된다(빌더 편집용)
  });

  it('버튼 명시 키(term)도 미등록이면 그 키를 ⚠ 마커로 보인다', () => {
    const meta = assembleScreenMeta(
      SCREEN,
      [],
      [button({ id: 'b1', name: 'save', term: 'button.commit', rank: 1 })],
      NO_TERMS,
    );
    expect(meta.buttons[0].text).toBe('⚠button.commit');
  });

  it('상세(자식) 버튼도 명시 용어 키(term)로 해석한다 — 마스터 버튼과 동형', () => {
    const terms = buildTermMap([{ category: 'button', name: 'commit', locale: 'ko-KR', value: '반영' }]);
    const meta = assembleScreenMeta(SCREEN, [], [], terms, {}, {
      sections: [{
        id: 'd1', menuId: 'brands', name: 'kids', viewSection: null, entityId: null, dataProp: null,
        association: null, searchUrl: null, saveUrl: null, masterField: null, customView: null,
      }],
      columns: [],
      buttons: [{
        id: 'db1', menuDetailId: 'd1', name: 'save', term: 'button.commit', text: '', rank: 0,
        icon: null, action: 'save', position: 'top-right', style: 'default', logic: null, auth: null,
      }],
    });
    expect(meta.details[0].buttons[0].text).toBe('반영');
  });

  it('명시 키(term)도 미등록이면 그 키를 ⚠ 마커로 보인다', () => {
    const meta = assembleScreenMeta(
      SCREEN,
      [column({ id: 'c1', name: 'locale', term: 'label.language', gridRank: 1 })],
      [],
      NO_TERMS,
    );
    expect(meta.columns[0].label).toBe('⚠label.language');
  });

  it('미등록 용어는 ⚠ 마커로 채운다(빈 화면·침묵 금지)', () => {
    const meta = assembleScreenMeta(
      SCREEN,
      [column({ id: 'c1', name: 'mystery', gridRank: 1 })],
      [],
      NO_TERMS,
    );
    expect(meta.menu.label).toBe('⚠menu.brands');
    expect(meta.columns[0].label).toBe('⚠label.mystery');
  });

  it('입력 컬럼·버튼 배열을 변경하지 않는다(불변)', () => {
    const columns = [column({ id: 'c2', name: 'b', gridRank: 2 }), column({ id: 'c1', name: 'a', gridRank: 1 })];
    const snapshot = columns.map((c) => c.id);
    assembleScreenMeta(SCREEN, columns, [], NO_TERMS);
    expect(columns.map((c) => c.id)).toEqual(snapshot);
    expect(columns.every((c) => c.label === '')).toBe(true); // 원본 label 은 안 건드린다(복사 후 해석)
  });

  describe('공통코드 옵션 bake-in', () => {
    // STATUS 그룹 — 코드값(name)·표시명(description)·순서(rank). 조립이 이 모양 그대로 컬럼에 싣는다.
    const CODES: CodeMap = {
      STATUS: [
        { id: 'd1', parentId: 'g1', name: '10', description: '판매중', rank: 10 },
        { id: 'd2', parentId: 'g1', name: '20', description: '품절', rank: 20 },
      ],
    };

    it('CommonCode 바인딩 컬럼에 options(코드값·표시명·rank)를 싣고 내부 식별자는 떼어낸다', () => {
      const meta = assembleScreenMeta(
        SCREEN,
        [column({ id: 'c1', name: 'status', gridRank: 1, refType: 'CommonCode', refName: 'STATUS' })],
        [],
        NO_TERMS,
        CODES,
      );
      expect(meta.columns[0].options).toEqual([
        { name: '10', description: '판매중', rank: 10 },
        { name: '20', description: '품절', rank: 20 },
      ]);
    });

    it('비바인딩·OptionSet 컬럼에는 options 를 싣지 않는다', () => {
      const meta = assembleScreenMeta(
        SCREEN,
        [
          column({ id: 'c1', name: 'plain', gridRank: 1 }),
          column({ id: 'c2', name: 'set', gridRank: 2, refType: 'OptionSet', refName: 'mySet' }),
        ],
        [],
        NO_TERMS,
        CODES,
      );
      expect(meta.columns[0].options).toBeUndefined();
      expect(meta.columns[1].options).toBeUndefined();
    });

    it('코드 맵에 없는 그룹을 바인딩한 컬럼은 빈 options 로 싣는다(준비 중이 아니라 빈 선택지)', () => {
      const meta = assembleScreenMeta(
        SCREEN,
        [column({ id: 'c1', name: 'status', gridRank: 1, refType: 'CommonCode', refName: 'NOPE' })],
        [],
        NO_TERMS,
        CODES,
      );
      expect(meta.columns[0].options).toEqual([]);
    });

    it('codeGroupsOf — CommonCode 바인딩 컬럼의 그룹명만 중복 없이 모은다', () => {
      const groups = codeGroupsOf([
        column({ id: 'c1', name: 'a', refType: 'CommonCode', refName: 'STATUS' }),
        column({ id: 'c2', name: 'b', refType: 'CommonCode', refName: 'STATUS' }),
        column({ id: 'c3', name: 'c', refType: 'CommonCode', refName: 'GRADE' }),
        column({ id: 'c4', name: 'd', refType: 'OptionSet', refName: 'mySet' }),
        column({ id: 'c5', name: 'e' }),
      ]);
      expect(groups).toEqual(['STATUS', 'GRADE']);
    });
  });

  describe('상세(자식) 섹션 조립', () => {
    function detail(over: Partial<MenuDetail> & Pick<MenuDetail, 'id' | 'name'>): MenuDetail {
      return {
        menuId: 'brands',
        viewSection: null,
        entityId: null,
        dataProp: null,
        association: null,
        searchUrl: null,
        saveUrl: null,
        masterField: null,
        customView: null,
        ...over,
      };
    }
    function detailColumn(
      over: Partial<MenuDetailColumn> & Pick<MenuDetailColumn, 'id' | 'name' | 'menuDetailId'>,
    ): MenuDetailColumn {
      // 마스터 컬럼 픽스처를 재사용하고 소속 키만 menuDetailId 로 바꾼다.
      const { menuId, ...base } = column({ id: over.id, name: over.name });
      void menuId;
      return { ...base, ...over };
    }
    function detailButton(
      over: Partial<MenuDetailButton> & Pick<MenuDetailButton, 'id' | 'name' | 'menuDetailId'>,
    ): MenuDetailButton {
      return { term: null, text: '', rank: 0, icon: null, action: 'save', position: 'top-right', style: 'default', logic: null, auth: null, ...over };
    }

    it('섹션을 name 순으로, 자식 컬럼·버튼을 섹션별로 걸러 조립한다(컬럼=gridRank 순·라벨 해석)', () => {
      const terms = buildTermMap([
        { category: 'label', name: 'codeName', locale: 'ko-KR', value: '코드값' },
        { category: 'button', name: 'save', locale: 'ko-KR', value: '저장' },
      ]);
      const meta = assembleScreenMeta(SCREEN, [], [], terms, {}, {
        sections: [detail({ id: 'd2', name: 'second' }), detail({ id: 'd1', name: 'first', searchUrl: '/x/:id' })],
        columns: [
          detailColumn({ id: 'dc2', name: 'rank', menuDetailId: 'd1', gridRank: 2 }),
          detailColumn({ id: 'dc1', name: 'codeName', menuDetailId: 'd1', gridRank: 1 }),
          detailColumn({ id: 'dc3', name: 'other', menuDetailId: 'd2', gridRank: 1 }),
        ],
        buttons: [detailButton({ id: 'db1', name: 'save', menuDetailId: 'd1' })],
      });

      expect(meta.details.map((d) => d.detail.name)).toEqual(['first', 'second']);
      expect(meta.details[0].detail.searchUrl).toBe('/x/:id');
      expect(meta.details[0].columns.map((c) => c.name)).toEqual(['codeName', 'rank']);
      expect(meta.details[0].columns[0].label).toBe('코드값'); // 마스터와 같은 용어 해석
      expect(meta.details[0].buttons.map((b) => b.text)).toEqual(['저장']);
      expect(meta.details[1].columns.map((c) => c.name)).toEqual(['other']);
      expect(meta.details[1].buttons).toEqual([]);
    });

    it('상세 컬럼의 CommonCode 바인딩에도 옵션을 bake-in 한다(마스터와 동일 적용)', () => {
      const meta = assembleScreenMeta(SCREEN, [], [], NO_TERMS, {
        STATUS: [{ id: 'x', parentId: 'g', name: '10', description: '판매중', rank: 10 }],
      }, {
        sections: [detail({ id: 'd1', name: 'codes' })],
        columns: [
          detailColumn({
            id: 'dc1', name: 'status', menuDetailId: 'd1', gridRank: 1, refType: 'CommonCode', refName: 'STATUS',
          }),
        ],
        buttons: [],
      });
      expect(meta.details[0].columns[0].options).toEqual([{ name: '10', description: '판매중', rank: 10 }]);
    });

    it('상세 섹션이 없으면 details 는 빈 배열이다(shape 항상 존재)', () => {
      const meta = assembleScreenMeta(SCREEN, [], [], NO_TERMS);
      expect(meta.details).toEqual([]);
    });
  });
});
