import { Brackets, ObjectLiteral, Repository } from 'typeorm';
import {
  deleteRows,
  insertRows,
  normalizeWhere,
  queryOne,
  queryPage,
  updateRows,
  upsertRows,
} from './query-runner';
import { Condition, QuerySpec } from './query-spec';

/**
 * 실행기 단위 테스트 — DB 없이 QueryBuilder 를 가짜로 두고, QuerySpec→where/andWhere/orderBy/skip/take/
 * update/delete 호출 인자와 page clamp 산식을 고정한다. 조건 트리 정규화(normalizeWhere)는 순수 함수로
 * 따로 증명한다. 死 메타 0: 정규화·정렬·페이징·스코프 병합·쓰기 경로가 의도한 인자를 만든다는 증명.
 */
type Row = { id: number; name: string; price: number; domainId?: number };

/** where/andWhere/orderBy/skip/take/update/delete 호출을 기록하는 가짜 QueryBuilder. */
function fakeQb() {
  const calls = {
    where: [] as unknown[],
    andWhere: [] as unknown[],
    orderBy: [] as [string, string][],
    addOrderBy: [] as [string, string][],
    skip: undefined as number | undefined,
    take: undefined as number | undefined,
    set: undefined as unknown,
    mode: undefined as 'update' | 'delete' | undefined,
    executed: false,
  };
  let countVal = 0;
  let manyVal: Row[] = [];
  let oneVal: Row | null = null;
  const qb = {
    where: (c: unknown) => (calls.where.push(c), qb),
    andWhere: (c: unknown) => (calls.andWhere.push(c), qb),
    orderBy: (f: string, d: string) => (calls.orderBy.push([f, d]), qb),
    addOrderBy: (f: string, d: string) => (calls.addOrderBy.push([f, d]), qb),
    skip: (n: number) => ((calls.skip = n), qb),
    take: (n: number) => ((calls.take = n), qb),
    getCount: async () => countVal,
    getMany: async () => manyVal,
    getOne: async () => oneVal,
    update: () => ((calls.mode = 'update'), qb),
    delete: () => ((calls.mode = 'delete'), qb),
    set: (v: unknown) => ((calls.set = v), qb),
    execute: async () => ((calls.executed = true), {}),
  };
  return {
    qb,
    calls,
    setCount: (n: number) => (countVal = n),
    setMany: (rows: Row[]) => (manyVal = rows),
    setOne: (row: Row | null) => (oneVal = row),
  };
}

/** createQueryBuilder 가 주어진 가짜 qb 를 돌려주는 Repository — save/upsert 도 기록한다. */
function repoWith(qb: ReturnType<typeof fakeQb>['qb']): Repository<Row> {
  return {
    createQueryBuilder: jest.fn(() => qb),
    save: jest.fn(async (rows) => rows),
    upsert: jest.fn(async () => ({})),
  } as unknown as Repository<Row>;
}

/** where 객체리터럴의 한 필드가 기대한 FindOperator type 인지 본다. */
const opType = (criteria: unknown, field: string) =>
  ((criteria as ObjectLiteral)[field] as { type: string }).type;

describe('normalizeWhere (조건 트리 정규화)', () => {
  it('Condition[] 는 암묵 AND 그룹으로 승격된다(다건)', () => {
    const where: Condition<Row>[] = [
      { field: 'name', op: 'eq', value: 'a' },
      { field: 'price', op: 'gte', value: 1 },
    ];
    expect(normalizeWhere(where)).toEqual({ and: where });
  });

  it('단일 자식 그룹·단건 배열은 leaf 로 평탄화된다(불필요한 그룹 제거)', () => {
    const leaf: Condition<Row> = { field: 'id', op: 'eq', value: 1 };
    expect(normalizeWhere([leaf])).toEqual(leaf);
    expect(normalizeWhere({ and: [leaf] })).toEqual(leaf);
    expect(normalizeWhere({ or: [leaf] })).toEqual(leaf);
  });

  it('빈 배열·빈 그룹·undefined 는 조건 없음(undefined)으로 정규화된다', () => {
    expect(normalizeWhere(undefined)).toBeUndefined();
    expect(normalizeWhere([])).toBeUndefined();
    expect(normalizeWhere({ and: [] })).toBeUndefined();
    expect(normalizeWhere({ or: [] })).toBeUndefined();
  });

  it('중첩 그룹은 빈 자식을 드롭하고 단일 자식을 평탄화하며 다자식 구조는 보존한다', () => {
    const a: Condition<Row> = { field: 'name', op: 'eq', value: 'a' };
    const b: Condition<Row> = { field: 'price', op: 'gt', value: 1 };
    const c: Condition<Row> = { field: 'price', op: 'lt', value: 9 };
    // or 가 단일 자식 {b} 로 평탄화 → and 는 [a, b] 두 자식 보존.
    expect(normalizeWhere({ and: [a, { or: [b] }] })).toEqual({ and: [a, b] });
    // 빈 자식 그룹은 드롭, 남은 다자식 or 는 보존.
    expect(normalizeWhere({ and: [{ and: [] }, { or: [b, c] }] })).toEqual({ or: [b, c] });
  });
});

describe('queryPage', () => {
  it('단일 조건은 FindOperator 객체리터럴 where 로, 정렬은 별칭.프로퍼티 order 로, 스코프는 andWhere 로 병합된다', async () => {
    const f = fakeQb();
    f.setCount(1);
    f.setMany([{ id: 1, name: 'a', price: 1 }]);
    const spec: QuerySpec<Row> = {
      where: [{ field: 'name', op: 'ilike', value: '%a%' }],
      orderBy: [
        { field: 'price', dir: 'desc' },
        { field: 'name', dir: 'asc' },
      ],
      page: 1,
      size: 10,
    };

    await queryPage(repoWith(f.qb), spec, { domainId: 7 });

    expect(opType(f.calls.where[0], 'name')).toBe('ilike');
    // 스코프는 FindOperator 가 아닌 원시값으로 andWhere 병합된다(테넌트 격리).
    expect(f.calls.andWhere[0]).toEqual({ domainId: 7 });
    expect(f.calls.orderBy).toEqual([['e.price', 'DESC']]);
    expect(f.calls.addOrderBy).toEqual([['e.name', 'ASC']]);
  });

  it('다건 조건은 Brackets 그룹으로 묶인다(트리→Brackets 변환)', async () => {
    const f = fakeQb();
    await queryPage(
      repoWith(f.qb),
      { where: { or: [{ field: 'name', op: 'eq', value: 'a' }, { field: 'name', op: 'eq', value: 'b' }] }, size: 10 },
      {},
    );
    expect(f.calls.where[0]).toBeInstanceOf(Brackets);
  });

  it('조건도 스코프도 없으면 where 를 호출하지 않는다(전체 조회 — 무효 WHERE 방지)', async () => {
    const f = fakeQb();
    await queryPage(repoWith(f.qb), { size: 10 }, {});
    expect(f.calls.where).toHaveLength(0);
    expect(f.calls.andWhere).toHaveLength(0);
  });

  it('page 를 [1,lastPage] 로 clamp 한다 — 초과 page 는 마지막 페이지 슬라이스', async () => {
    const f = fakeQb();
    f.setCount(5);
    // total 5·size 2 → lastPage 3. 요청 page 10 → 3 으로 clamp → skip=(3-1)*2=4.
    await queryPage(repoWith(f.qb), { page: 10, size: 2 }, {});
    expect(f.calls.skip).toBe(4);
    expect(f.calls.take).toBe(2);
  });

  it('total 은 getCount 결과를 그대로 돌려준다', async () => {
    const f = fakeQb();
    f.setCount(42);
    const page = await queryPage(repoWith(f.qb), { size: 10 }, {});
    expect(page.total).toBe(42);
  });
});

describe('queryOne', () => {
  it('식별 조건+스코프로 where/andWhere 를 걸고 getOne 한다', async () => {
    const f = fakeQb();
    f.setOne({ id: 9, name: 'x', price: 1 });
    const row = await queryOne(repoWith(f.qb), [{ field: 'id', op: 'eq', value: 9 }], { domainId: 3 });
    expect(opType(f.calls.where[0], 'id')).toBe('equal');
    expect(f.calls.andWhere[0]).toEqual({ domainId: 3 });
    expect(row).toEqual({ id: 9, name: 'x', price: 1 });
  });
});

describe('쓰기 경로', () => {
  it('insertRows 는 각 행에 스코프를 병합해 batch save 한다', async () => {
    const repo = repoWith(fakeQb().qb);
    await insertRows(repo, [{ name: 'a' }, { name: 'b' }], { domainId: 5 });
    const saved = (repo.save as jest.Mock).mock.calls[0][0];
    expect(saved).toEqual([
      { name: 'a', domainId: 5 },
      { name: 'b', domainId: 5 },
    ]);
  });

  it('updateRows 는 update().set(값) 후 조건+스코프 where 로 execute 한다', async () => {
    const f = fakeQb();
    await updateRows(repoWith(f.qb), [{ field: 'id', op: 'eq', value: 1 }], { price: 200 }, { domainId: 5 });
    expect(f.calls.mode).toBe('update');
    expect(f.calls.set).toEqual({ price: 200 });
    expect(opType(f.calls.where[0], 'id')).toBe('equal');
    expect(f.calls.andWhere[0]).toEqual({ domainId: 5 });
    expect(f.calls.executed).toBe(true);
  });

  it('deleteRows 는 delete() 후 in 조건+스코프 where 로 execute 한다', async () => {
    const f = fakeQb();
    await deleteRows(repoWith(f.qb), [{ field: 'id', op: 'in', value: [1, 2] }], { domainId: 5 });
    expect(f.calls.mode).toBe('delete');
    expect(opType(f.calls.where[0], 'id')).toBe('in');
    expect(f.calls.andWhere[0]).toEqual({ domainId: 5 });
    expect(f.calls.executed).toBe(true);
  });

  it('upsertRows 는 스코프 병합 행과 충돌 컬럼으로 upsert 한다', async () => {
    const repo = repoWith(fakeQb().qb);
    await upsertRows(repo, [{ name: 'x' }], ['name'], { domainId: 5 });
    const [rows, conflict] = (repo.upsert as jest.Mock).mock.calls[0];
    expect(rows).toEqual([{ name: 'x', domainId: 5 }]);
    expect(conflict).toEqual(['name']);
  });
});
