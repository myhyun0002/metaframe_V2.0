import { EntityColumnDef, EntityDef } from './entity-def';
import { composeSyncScreen } from './screen-sync';

const DEF: EntityDef = {
  id: 'e1', name: 'widgets', tableName: 'widgets', description: '위젯',
  resourceUrl: '/data/widgets', saveUrl: '/data/widgets/bulk', idField: 'id',
  idType: 'uuid', extEntity: null, clearPlatformCacheOnSave: false,
};

function column(partial: Partial<EntityColumnDef> & Pick<EntityColumnDef, 'name' | 'colType'>): EntityColumnDef {
  return {
    id: `c-${partial.name}`, entityId: 'e1', description: null, colSize: null,
    nullable: true, pk: false, rank: 0, uniqRank: null, term: null,
    refEntity: null, refValueField: null, refDisplayField: null,
    ...partial,
  };
}

const ALL_STANDARD = ['id', 'domain_id', 'created_at', 'updated_at', 'creator_id', 'updater_id'];

describe('composeSyncScreen (화면 동기화 산출)', () => {
  it('메뉴 행은 /settings/{name} 경로에 엔티티의 REST 계약을 그대로 잇는다', () => {
    const plan = composeSyncScreen(DEF, [], ALL_STANDARD);
    expect(plan.menu).toMatchObject({
      name: 'widgets',
      path: '/settings/widgets',
      menuType: 'SCREEN',
      template: 'grid',
      resourceUrl: '/data/widgets',
      gridSaveUrl: '/data/widgets/bulk',
      idField: 'id',
      label: '위젯', // 라벨 = description(없으면 name)
    });
  });

  it('비즈니스 컬럼은 rank 순 그리드 컬럼이 되고 col_type 에서 편집기를 파생한다', () => {
    const plan = composeSyncScreen(
      DEF,
      [
        column({ name: 'memo', colType: 'text', rank: 2 }),
        column({ name: 'title', colType: 'string', rank: 1, description: '제목' }),
        column({ name: 'price', colType: 'number', rank: 3 }),
      ],
      ALL_STANDARD,
    );
    const business = plan.columns.slice(0, 3);
    expect(business.map((c) => c.name)).toEqual(['title', 'memo', 'price']);
    expect(business.map((c) => c.gridRank)).toEqual([1, 2, 3]);
    // 정의 순서(menu_columns.rank)도 엔티티 rank 순서를 그대로 잇는다.
    expect(business.map((c) => c.rank)).toEqual([1, 2, 3]);
    expect(business.map((c) => c.gridEditor)).toEqual(['text', 'textarea', 'number']);
    // text 는 화면 colType 'string' 으로 수렴하고, 문자열류만 like 검색이 기본으로 열린다.
    expect(business.map((c) => c.colType)).toEqual(['string', 'string', 'number']);
    expect(business.map((c) => c.searchOper)).toEqual(['like', 'like', null]);
    expect(business[0]).toMatchObject({ term: 'label.title', label: '제목' });
  });

  it('명시 term 키가 있으면 그대로 쓴다(label.{name} 파생은 없을 때만)', () => {
    const plan = composeSyncScreen(
      DEF,
      [column({ name: 'value', colType: 'string', term: 'label.termValue' })],
      ALL_STANDARD,
    );
    expect(plan.columns[0].term).toBe('label.termValue');
  });

  it('참조 메타(ref_entity·ref_value_field·ref_display_field)를 컬럼 행에 그대로 옮긴다', () => {
    const plan = composeSyncScreen(
      DEF,
      [
        column({
          name: 'owner_code',
          colType: 'string',
          refEntity: 'partners',
          refValueField: 'code',
          refDisplayField: 'name',
        }),
        column({ name: 'plain', colType: 'string' }),
      ],
      ALL_STANDARD,
    );
    expect(plan.columns[0]).toMatchObject({
      name: 'owner_code',
      refEntity: 'partners',
      refValueField: 'code',
      refDisplayField: 'name',
    });
    // 참조 미선언 컬럼은 null 그대로(참조 아님).
    expect(plan.columns[1]).toMatchObject({
      refEntity: null,
      refValueField: null,
      refDisplayField: null,
    });
    // 표준 컬럼도 참조가 아니다.
    const idCol = plan.columns.find((c) => c.name === 'id')!;
    expect(idCol.refEntity).toBeNull();
  });

  it('표준 컬럼 노출 정책 — 식별/테넌트/감사=숨김(gridRank null)·시각=읽기전용 표시', () => {
    const plan = composeSyncScreen(DEF, [column({ name: 'title', colType: 'string', rank: 1 })], ALL_STANDARD);
    const byName = new Map(plan.columns.map((c) => [c.name, c]));
    for (const hidden of ['id', 'domain_id', 'creator_id', 'updater_id']) {
      expect(byName.get(hidden)?.gridRank).toBeNull();
    }
    // 보이는 시각 컬럼은 비즈니스 컬럼 뒤(2·3번)에 읽기전용으로 선다.
    expect(byName.get('created_at')).toMatchObject({ gridRank: 2, gridEditor: 'readonly' });
    expect(byName.get('updated_at')).toMatchObject({ gridRank: 3, gridEditor: 'readonly' });
    // 정의 순서(rank)는 숨김 표준 컬럼도 가진다 — 비즈니스 컬럼(1) 뒤를 STANDARD_EXPOSURE 순으로 잇는다.
    expect(plan.columns.map((c) => c.rank)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('편입 테이블은 실제 매핑된 표준 컬럼만 만든다(감사 컬럼 부재 무해)', () => {
    const plan = composeSyncScreen(DEF, [], ['id', 'domain_id', 'created_at', 'updated_at']);
    const names = plan.columns.map((c) => c.name);
    expect(names).toEqual(['id', 'domain_id', 'created_at', 'updated_at']);
    expect(names).not.toContain('creator_id');
  });

  it('기본 CRUD 버튼(행추가/삭제/저장)을 함께 산출한다 — 동기화 화면에서 행 CRUD 가 바로 된다', () => {
    const plan = composeSyncScreen(DEF, [], ALL_STANDARD);
    expect(plan.buttons.map((b) => b.action)).toEqual(['add', 'delete', 'save']);
  });
});
