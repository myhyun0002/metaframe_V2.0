import { EntityColumnDef } from './entity-def';
import { deriveGridSpec } from './grid-options';

/** 테스트용 컬럼 정의 — 이름과 값 종류만 의미 있다. */
function column(name: string, colType: EntityColumnDef['colType']): EntityColumnDef {
  return {
    id: 'c-' + name, entityId: 'e1', name, description: null, colType,
    colSize: null, nullable: true, pk: false, rank: 0, uniqRank: null, term: null,
    refEntity: null, refValueField: null, refDisplayField: null,
  };
}

describe('deriveGridSpec (entity_columns 파생 SQL 화이트리스트)', () => {
  const columns = [column('title', 'string'), column('price', 'number'), column('due', 'date')];
  const spec = deriveGridSpec({ idField: 'id' }, columns, 20);

  it('문자열=ilike 부분일치·숫자/날짜=정확일치, 숫자/날짜류는 _gte/_lte 범위 키가 함께 열린다', () => {
    expect(spec.filterable.title).toEqual({ field: 'title', op: 'ilike', value: 'contains' });
    expect(spec.filterable.price).toEqual({ field: 'price', op: 'eq', value: 'number' });
    expect(spec.filterable.price_gte).toEqual({ field: 'price', op: 'gte', value: 'number' });
    expect(spec.filterable.due_lte).toEqual({ field: 'due', op: 'lte', value: 'date' });
    // 범위 밖(notBetween) — 두 값을 한 키에 담아 NOT BETWEEN 으로(숫자=numberPair·날짜=datePair).
    expect(spec.filterable.price_nbtw).toEqual({ field: 'price', op: 'notBetween', value: 'numberPair' });
    expect(spec.filterable.due_nbtw).toEqual({ field: 'due', op: 'notBetween', value: 'datePair' });
    // 메타에 없는 키는 화이트리스트에 없다 → 매퍼가 무시한다(테넌트·감사 컬럼으로 못 거른다).
    expect(spec.filterable.domain_id).toBeUndefined();
  });

  it('정렬은 비즈니스 컬럼 + id_field + 표준 시각 컬럼, 기본 정렬은 id_field', () => {
    expect(spec.sortable).toEqual(
      expect.arrayContaining(['title', 'price', 'due', 'id', 'created_at', 'updated_at']),
    );
    expect(spec.defaultSort).toBe('id');
    expect(spec.defaultDir).toBe('asc');
  });
});
