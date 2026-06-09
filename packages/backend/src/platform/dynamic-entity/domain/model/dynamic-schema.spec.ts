import {
  composeColumnSpecs,
  composeUniqueGroups,
  identifierViolations,
  pgTypeOf,
  reservedNameViolations,
} from './dynamic-schema';
import { EntityColumnDef } from './entity-def';

/** 테스트용 비즈니스 컬럼 한 줄 — 필요한 필드만 덮어쓴다. */
function column(over: Partial<EntityColumnDef> & Pick<EntityColumnDef, 'name'>): EntityColumnDef {
  return {
    id: 'c-' + over.name,
    entityId: 'e1',
    description: null,
    colType: 'string',
    colSize: null,
    nullable: true,
    pk: false,
    rank: 0,
    uniqRank: null,
    term: null,
    refEntity: null,
    refValueField: null,
    refDisplayField: null,
    ...over,
  };
}

describe('dynamic-schema (표준 컬럼 합성·검증 순수 함수)', () => {
  it('col_type → PG 타입 매핑 — 모르는 값은 던진다(맵 누락을 조용히 넘기지 않음)', () => {
    expect(pgTypeOf('string')).toBe('varchar');
    expect(pgTypeOf('text')).toBe('text');
    expect(pgTypeOf('number')).toBe('numeric');
    expect(pgTypeOf('boolean')).toBe('boolean');
    expect(pgTypeOf('date')).toBe('date');
    expect(pgTypeOf('datetime')).toBe('timestamptz');
    expect(() => pgTypeOf('json')).toThrow(/PG 타입 매핑이 없어요/);
  });

  it('생성 케이스 — 표준 6종이 자동 합성되고 비즈니스 컬럼이 rank 순으로 뒤따른다', () => {
    const specs = composeColumnSpecs({ idType: 'uuid' }, [
      column({ name: 'memo', rank: 2 }),
      column({ name: 'title', rank: 1, colSize: 100 }),
    ]);
    expect(specs.map((spec) => spec.name)).toEqual([
      'id', 'domain_id', 'created_at', 'updated_at', 'creator_id', 'updater_id',
      'title', 'memo',
    ]);
    // id_type 이 uuid 면 id 는 uuid PK 명세.
    expect(specs[0]).toMatchObject({ kind: 'id-uuid', pgType: 'uuid' });
    // string 컬럼은 col_size 를 줬을 때만 varchar 길이가 붙는다(미지정=무제한 — 메타 테이블 동형).
    expect(specs[6]).toMatchObject({ pgType: 'varchar', length: 100 });
    expect(specs[7].length).toBeUndefined();
  });

  it('id_type=bigint 면 id 가 자동증가 bigint 명세가 된다', () => {
    const specs = composeColumnSpecs({ idType: 'bigint' }, []);
    expect(specs[0]).toMatchObject({ kind: 'id-bigint', pgType: 'bigint' });
  });

  it('편입 케이스 — 표준 컬럼은 실제 존재하는 것만 매핑한다(강제 부착 없음)', () => {
    // terminologies 형상: 감사 컬럼(creator/updater) 없음.
    const existing = ['id', 'domain_id', 'created_at', 'updated_at', 'category', 'name', 'locale', 'value'];
    const specs = composeColumnSpecs({ idType: 'uuid' }, [column({ name: 'value' })], existing);
    const names = specs.map((spec) => spec.name);
    expect(names).toContain('id');
    expect(names).not.toContain('creator_id');
    expect(names).not.toContain('updater_id');
    // 비즈니스 컬럼은 메타가 권위라 항상 매핑된다.
    expect(names).toContain('value');
  });

  it('예약 이름 충돌 — 표준 컬럼 이름을 비즈니스 컬럼으로 정의하면 걸러낸다', () => {
    const clashes = reservedNameViolations([
      column({ name: 'id' }),
      column({ name: 'title' }),
      column({ name: 'domain_id' }),
    ]);
    expect(clashes).toEqual(['id', 'domain_id']);
  });

  it('식별자 검증 — 따옴표·공백·하이픈 류는 테이블/컬럼 이름으로 거부된다', () => {
    expect(identifierViolations('my_table', [column({ name: 'ok_name1' })])).toEqual([]);
    expect(
      identifierViolations('bad"name', [column({ name: 'has space' }), column({ name: '1starts' })]),
    ).toEqual(['bad"name', 'has space', '1starts']);
  });

  it('uniq_rank — 같은 값끼리 복합 unique 그룹을 만든다(rank 순)', () => {
    const groups = composeUniqueGroups([
      column({ name: 'locale', rank: 3, uniqRank: 1 }),
      column({ name: 'category', rank: 1, uniqRank: 1 }),
      column({ name: 'memo', rank: 2 }),
      column({ name: 'code', rank: 4, uniqRank: 2 }),
    ]);
    expect(groups).toEqual([['category', 'locale'], ['code']]);
  });
});
