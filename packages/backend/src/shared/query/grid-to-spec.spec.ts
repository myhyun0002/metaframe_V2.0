import { gridQueryToSpec, gridRawToSpec, GridSpec } from './grid-to-spec';

/**
 * 그리드 매퍼 단위 테스트 — URL키/GridQuery 가 화이트리스트 권위로 QuerySpec 이 되는지,
 * 대소문자 보존 매핑(contains/exact)·숫자/날짜 값 변환·비화이트 거부·sort 검증·page/size 기본을 고정한다.
 */
type Widget = { name: string; bundle: string; price: number; due: Date };

const SPEC: GridSpec<Widget> = {
  filterable: {
    name: { field: 'name', op: 'ilike', value: 'contains' },
    bundle: { field: 'bundle', op: 'ilike', value: 'exact' },
    price: { field: 'price', op: 'eq', value: 'number' },
    price_gte: { field: 'price', op: 'gte', value: 'number' },
    due_gte: { field: 'due', op: 'gte', value: 'date' },
  },
  sortable: ['name', 'price'],
  defaultSort: 'name',
  defaultDir: 'asc',
  defaultSize: 20,
};

describe('gridRawToSpec', () => {
  it('contains 는 %v% 로 감싸고 exact 는 그대로 — 대소문자 보존 op 와 짝짓는다', () => {
    const spec = gridRawToSpec({ name: 'chair', bundle: 'UI' }, SPEC);
    expect(spec.where).toEqual([
      { field: 'name', op: 'ilike', value: '%chair%' },
      { field: 'bundle', op: 'ilike', value: 'UI' },
    ]);
  });

  it('숫자는 Number 로·날짜는 Date 로 바인딩한다(범위 키는 베이스 컬럼으로 환원)', () => {
    const spec = gridRawToSpec({ price_gte: '500', due_gte: '2026-06-01' }, SPEC);
    expect(spec.where).toContainEqual({ field: 'price', op: 'gte', value: 500 });
    const dueCond = (spec.where as { field: string; value: unknown }[]).find((c) => c.field === 'due');
    expect(dueCond!.value).toBeInstanceOf(Date);
  });

  it('숫자로 못 읽는 값·빈 값의 필터는 버린다(가짜 빈 결과·캐스팅 오류 방지)', () => {
    expect(gridRawToSpec({ price: 'abc', name: '  ' }, SPEC).where).toEqual([]);
  });

  it('화이트리스트 밖 키는 무시한다(클라 필드명 불신)', () => {
    expect(gridRawToSpec({ domain_id: '999', secret: 'x' }, SPEC).where).toEqual([]);
  });

  it('무효 sort 는 기본 정렬 필드로 떨어진다(dir 은 독립적으로 유효하면 채택 — applyGridQuery 동형)', () => {
    expect(gridRawToSpec({ sort: 'evil', dir: 'desc' }, SPEC).orderBy).toEqual([
      { field: 'name', dir: 'desc' },
    ]);
    expect(gridRawToSpec({ sort: 'price', dir: 'desc' }, SPEC).orderBy).toEqual([
      { field: 'price', dir: 'desc' },
    ]);
  });

  it('page/size 는 양의 정수만, size 미지정이면 기본 크기', () => {
    expect(gridRawToSpec({ page: '3', size: '50' }, SPEC)).toMatchObject({ page: 3, size: 50 });
    expect(gridRawToSpec({ page: '0' }, SPEC)).toMatchObject({ page: undefined, size: 20 });
  });
});

describe('gridQueryToSpec', () => {
  it('GridQuery.filters 의 op 는 무시하고 화이트리스트 op 를 쓴다(권위)', () => {
    const spec = gridQueryToSpec(
      { filters: [{ field: 'name', op: 'eq', value: 'chair' }] },
      SPEC,
    );
    // 클라가 op=eq 를 보내도 화이트리스트의 ilike+contains 가 적용된다.
    expect(spec.where).toEqual([{ field: 'name', op: 'ilike', value: '%chair%' }]);
  });

  it('비화이트 field 는 버린다', () => {
    const spec = gridQueryToSpec({ filters: [{ field: 'domain_id', op: 'eq', value: '9' }] }, SPEC);
    expect(spec.where).toEqual([]);
  });
});
