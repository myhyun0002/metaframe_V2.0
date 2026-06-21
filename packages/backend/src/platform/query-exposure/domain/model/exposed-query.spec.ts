import { ExposedColumn, exposedRawToJoinSpec } from './exposed-query';

/**
 * 노출 쿼리 변환 순수 단위 — raw 쿼리스트링 → alias 한정 JoinQuerySpec 매핑을 DB 없이 못박는다.
 * 디스크립터 화이트리스트(검색/정렬 허용·alias/field 매핑·연산자·값 변환)와 임의 컬럼 차단을 검증한다.
 */
describe('exposedRawToJoinSpec', () => {
  // 본 테이블(e) name·amount + 조인(b) 표시명(customer_name=b.name). amount 는 숫자 gte 검색.
  const columns: ExposedColumn[] = [
    { key: 'name', alias: 'e', field: 'name', filterable: true, sortable: true },
    { key: 'amount', alias: 'e', field: 'amount', filterable: true, sortable: true, op: 'gte', value: 'number' },
    { key: 'customer_name', alias: 'b', field: 'name', filterable: true, sortable: true },
    { key: 'note', alias: 'e', field: 'note' },
  ];

  it('텍스트 검색 — 기본 ilike/contains 로 alias 한정 조건(단일 leaf)', () => {
    const spec = exposedRawToJoinSpec({ name: '갑' }, columns);
    expect(spec.where).toEqual({ alias: 'e', field: 'name', op: 'ilike', value: '%갑%' });
  });

  it('조인 컬럼 검색 — key=customer_name 가 b.name 으로 매핑', () => {
    const spec = exposedRawToJoinSpec({ customer_name: '리테일' }, columns);
    expect(spec.where).toEqual({ alias: 'b', field: 'name', op: 'ilike', value: '%리테일%' });
  });

  it('숫자 검색 — op/value 디스크립터대로(gte·number)', () => {
    const spec = exposedRawToJoinSpec({ amount: '100' }, columns);
    expect(spec.where).toEqual({ alias: 'e', field: 'amount', op: 'gte', value: 100 });
  });

  it('복수 검색 — AND 그룹으로 묶인다', () => {
    const spec = exposedRawToJoinSpec({ name: '갑', amount: '50' }, columns);
    expect(spec.where).toEqual({
      and: [
        { alias: 'e', field: 'name', op: 'ilike', value: '%갑%' },
        { alias: 'e', field: 'amount', op: 'gte', value: 50 },
      ],
    });
  });

  it('정렬 — sortable 컬럼 key 가 alias 한정 JoinSort 로', () => {
    const spec = exposedRawToJoinSpec({ sort: 'customer_name', dir: 'desc' }, columns);
    expect(spec.orderBy).toEqual([{ alias: 'b', field: 'name', dir: 'desc' }]);
  });

  it('디스크립터 밖 검색 키는 버려진다(임의 컬럼 차단)', () => {
    // note 는 filterable 미허용, secret 는 디스크립터에 없음 — 둘 다 조건이 만들어지지 않는다.
    const spec = exposedRawToJoinSpec({ note: 'x', secret: 'y' }, columns);
    expect(spec.where).toBeUndefined();
  });

  it('디스크립터 밖 정렬 키는 기본 정렬(첫 sortable=name)로 떨어진다', () => {
    const spec = exposedRawToJoinSpec({ sort: 'secret' }, columns);
    expect(spec.orderBy).toEqual([{ alias: 'e', field: 'name', dir: 'asc' }]);
  });

  it('페이징 — page/size 가 그대로 전달된다', () => {
    const spec = exposedRawToJoinSpec({ page: '3', size: '15' }, columns);
    expect(spec.page).toBe(3);
    expect(spec.size).toBe(15);
  });
});
