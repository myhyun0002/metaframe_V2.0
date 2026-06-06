import { applyGridQuery } from '../../../../shared/query/grid-query';
import { EntityColumnDef } from './entity-def';
import { deriveGridOptions, normalizeFilterValues } from './grid-options';

/** 테스트용 컬럼 정의 — 이름과 값 종류만 의미 있다. */
function column(name: string, colType: EntityColumnDef['colType']): EntityColumnDef {
  return {
    id: 'c-' + name, entityId: 'e1', name, description: null, colType,
    colSize: null, nullable: true, pk: false, rank: 0, uniqRank: null, term: null,
  };
}

describe('grid-options (entity_columns 파생 화이트리스트)', () => {
  const columns = [column('title', 'string'), column('price', 'number'), column('due', 'date')];
  const options = deriveGridOptions({ idField: 'id' }, columns, 20);

  it('문자열=like·그 외=eq, 숫자/날짜류는 _gte/_lte 범위 키가 함께 열린다', () => {
    expect(options.filterable.title.op).toBe('like');
    expect(options.filterable.price.op).toBe('eq');
    expect(options.filterable.price_gte.op).toBe('gte');
    expect(options.filterable.due_lte.op).toBe('lte');
    // 메타에 없는 키는 화이트리스트에 없다 → applyGridQuery 가 무시한다.
    expect(options.filterable.domain_id).toBeUndefined();
  });

  it('정렬은 비즈니스 컬럼 + id_field + 표준 시각 컬럼, 기본 정렬은 id_field', () => {
    expect(Object.keys(options.sortKeys)).toEqual(
      expect.arrayContaining(['title', 'price', 'due', 'id', 'created_at', 'updated_at']),
    );
    expect(options.defaultSort).toBe('id');
  });

  it('날짜 필터 값은 epoch 로 정규화돼 수치 비교를 탄다(못 읽는 값의 필터는 버린다)', () => {
    const filters = normalizeFilterValues(columns, [
      { field: 'due_gte', op: 'gte', value: '2026-06-01' },
      { field: 'title', op: 'like', value: '의자' },
      { field: 'due_lte', op: 'lte', value: 'not-a-date' },
    ]);
    expect(filters).toEqual([
      { field: 'due_gte', op: 'gte', value: Date.parse('2026-06-01') },
      { field: 'title', op: 'like', value: '의자' },
    ]);
  });

  it('파생 옵션으로 실제 한 페이지가 걸러지고 정렬·집계된다(applyGridQuery 결합)', () => {
    const rows = [
      { id: 'a', title: '의자', price: 1000, due: new Date('2026-06-01') },
      { id: 'b', title: '책상', price: 3000, due: new Date('2026-06-10') },
      { id: 'c', title: '의자2', price: 2000, due: new Date('2026-06-05') },
    ];
    const page = applyGridQuery(
      rows,
      {
        filters: normalizeFilterValues(columns, [
          { field: 'title', op: 'like', value: '의자' },
          { field: 'due_gte', op: 'gte', value: '2026-06-03' },
        ]),
        sort: 'price',
        dir: 'desc',
      },
      options,
    );
    expect(page.total).toBe(1);
    expect(page.items[0].id).toBe('c');
  });
});
