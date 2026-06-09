import { FindOperator, ObjectLiteral, Repository } from 'typeorm';
import {
  deleteRows,
  insertRows,
  queryOne,
  queryPage,
  updateRows,
  upsertRows,
} from './query-runner';
import { QuerySpec } from './query-spec';

/**
 * 실행기 단위 테스트 — DB 없이 Repository 를 가짜로 두고, QuerySpec→find/count/update/...
 * 호출 인자(where·order·skip·take·병합된 스코프)와 page clamp 산식을 고정한다.
 * 死 메타 0: 정렬·페이징·스코프 병합·쓰기 경로가 실제로 의도한 인자를 만든다는 증명.
 */
type Row = { id: number; name: string; price: number; domain_id?: number };

/** count/find 결과를 주입할 수 있는 가짜 Repository — 호출 인자를 기록한다. */
function fakeRepo(overrides: Partial<Repository<Row>> = {}): Repository<Row> {
  return {
    count: jest.fn(async () => 0),
    find: jest.fn(async () => []),
    findOne: jest.fn(async () => null),
    save: jest.fn(async (rows) => rows),
    update: jest.fn(async () => ({})),
    delete: jest.fn(async () => ({})),
    upsert: jest.fn(async () => ({})),
    ...overrides,
  } as unknown as Repository<Row>;
}

/** where 객체의 한 필드가 기대한 FindOperator type 인지 본다. */
const opType = (where: ObjectLiteral, field: string) =>
  (where[field] as unknown as { type: string }).type;

describe('queryPage', () => {
  it('조건은 FindOperator where 로, 정렬은 복합 order 로, 스코프는 병합된다', async () => {
    const repo = fakeRepo({ count: jest.fn(async () => 1), find: jest.fn(async () => [{ id: 1 }]) as never });
    const spec: QuerySpec<Row> = {
      where: [
        { field: 'name', op: 'ilike', value: '%a%' },
        { field: 'price', op: 'gte', value: 100 },
      ],
      orderBy: [
        { field: 'price', dir: 'desc' },
        { field: 'name', dir: 'asc' },
      ],
      page: 1,
      size: 10,
    };

    await queryPage(repo, spec, { domain_id: 7 });

    const findArg = (repo.find as jest.Mock).mock.calls[0][0];
    expect(opType(findArg.where, 'name')).toBe('ilike');
    expect(opType(findArg.where, 'price')).toBe('moreThanOrEqual');
    // 스코프는 FindOperator 가 아닌 원시값으로 병합된다(테넌트 격리).
    expect(findArg.where.domain_id).toBe(7);
    expect(findArg.order).toEqual({ price: 'DESC', name: 'ASC' });
  });

  it('page 를 [1,lastPage] 로 clamp 한다 — 초과 page 는 마지막 페이지 슬라이스', async () => {
    const repo = fakeRepo({ count: jest.fn(async () => 5) });
    // total 5·size 2 → lastPage 3. 요청 page 10 → 3 으로 clamp → skip=(3-1)*2=4.
    await queryPage(repo, { page: 10, size: 2 }, {});
    const findArg = (repo.find as jest.Mock).mock.calls[0][0];
    expect(findArg.skip).toBe(4);
    expect(findArg.take).toBe(2);
  });

  it('total 은 count 결과를 그대로 돌려준다', async () => {
    const repo = fakeRepo({ count: jest.fn(async () => 42), find: jest.fn(async () => []) as never });
    const page = await queryPage(repo, { size: 10 }, {});
    expect(page.total).toBe(42);
  });
});

describe('queryOne', () => {
  it('식별 조건+스코프로 findOne 을 부른다', async () => {
    const repo = fakeRepo();
    await queryOne(repo, [{ field: 'id', op: 'eq', value: 9 }], { domain_id: 3 });
    const arg = (repo.findOne as jest.Mock).mock.calls[0][0];
    expect((arg.where.id as unknown as { type: string }).type).toBe('equal');
    expect(arg.where.domain_id).toBe(3);
  });
});

describe('쓰기 경로', () => {
  it('insertRows 는 각 행에 스코프를 병합해 batch save 한다', async () => {
    const repo = fakeRepo();
    await insertRows(repo, [{ name: 'a' }, { name: 'b' }], { domain_id: 5 });
    const saved = (repo.save as jest.Mock).mock.calls[0][0];
    expect(saved).toEqual([
      { name: 'a', domain_id: 5 },
      { name: 'b', domain_id: 5 },
    ]);
  });

  it('updateRows 는 (조건+스코프, 값)으로 update 한다', async () => {
    const repo = fakeRepo();
    await updateRows(repo, [{ field: 'id', op: 'eq', value: 1 }], { price: 200 }, { domain_id: 5 });
    const [criteria, values] = (repo.update as jest.Mock).mock.calls[0];
    expect((criteria.id as unknown as { type: string }).type).toBe('equal');
    expect(criteria.domain_id).toBe(5);
    expect(values).toEqual({ price: 200 });
  });

  it('deleteRows 는 in 조건+스코프로 delete 한다', async () => {
    const repo = fakeRepo();
    await deleteRows(repo, [{ field: 'id', op: 'in', value: [1, 2] }], { domain_id: 5 });
    const criteria = (repo.delete as jest.Mock).mock.calls[0][0];
    expect((criteria.id as unknown as { type: string }).type).toBe('in');
    expect(criteria.domain_id).toBe(5);
  });

  it('upsertRows 는 스코프 병합 행과 충돌 컬럼으로 upsert 한다', async () => {
    const repo = fakeRepo();
    await upsertRows(repo, [{ name: 'x' }], ['name'], { domain_id: 5 });
    const [rows, conflict] = (repo.upsert as jest.Mock).mock.calls[0];
    expect(rows).toEqual([{ name: 'x', domain_id: 5 }]);
    expect(conflict).toEqual(['name']);
  });
});
