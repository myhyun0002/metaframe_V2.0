import { Repository } from 'typeorm';
import * as runner from './query-runner';
import { and, havingAnd, havingOr, on, or, queryFor } from './query-builder';
import { AggregateRow } from './query-spec';

jest.mock('./query-runner');

/**
 * 타입드 빌더 단위 테스트 — Proxy 컬럼 캡처·and/or 노드 조립·page/one/CRUD 가 실행기(query-runner)에
 * 올바른 QuerySpec·인자로 위임하는지 고정한다(로직 중복 0 — 빌더는 타입드 파사드). 값 타입 강제는
 * 파일 하단 typeChecks 의 @ts-expect-error 가 컴파일 단계에서 증명한다(잘못된 값 타입이 빌드 거부).
 * 死 메타 0: 16 연산자·정렬·CRUD 가 모두 캡처/위임 경로를 가진다는 증명.
 */
type Widget = { id: number; name: string; price: number; active: boolean };

const repo = {} as Repository<Widget>;
const scope = { domainId: 7 };

// 객체형 CRUD 의 PK 자동 인식은 repo.metadata.primaryColumns 를 읽는다 — 단위 테스트용 메타 스텁.
const repoWithPk = {
  metadata: { name: 'Widget', primaryColumns: [{ propertyName: 'id' }] },
} as unknown as Repository<Widget>;
const repoCompositePk = {
  metadata: { name: 'Pair', primaryColumns: [{ propertyName: 'a' }, { propertyName: 'b' }] },
} as unknown as Repository<{ a: number; b: number }>;

type Entry = { id: number; name: string; owner_code: string; amount: number };
type Owner = { id: number; code: string; label: string; region: string; tier: string };
type Grade = { id: number; tier: string; grade_label: string };
const repoEntry = {} as Repository<Entry>;
const repoOwner = { metadata: { tableName: 'q_owner' } } as unknown as Repository<Owner>;
const repoGrade = { metadata: { tableName: 'q_grade' } } as unknown as Repository<Grade>;

describe('and/or 결합자', () => {
  it('자식 노드를 and/or 그룹으로 묶는다', () => {
    const a = { field: 'name' as const, op: 'eq' as const, value: 'x' };
    const b = { field: 'price' as const, op: 'gte' as const, value: 1 };
    expect(and<Widget>(a, b)).toEqual({ and: [a, b] });
    expect(or<Widget>(a, b)).toEqual({ or: [a, b] });
  });
});

describe('queryFor (컬럼 캡처·위임)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('Proxy 가 접근한 프로퍼티명을 leaf Condition 으로 캡처한다(16 연산자)', () => {
    let captured: unknown;
    queryFor(repo, scope).where((c) => (captured = c.name.eq('chair')) as never);
    expect(captured).toEqual({ field: 'name', op: 'eq', value: 'chair' });
  });

  it('page 는 누적 where 트리·복합 정렬·페이징을 QuerySpec 으로 모아 queryPage 에 위임한다', async () => {
    await queryFor(repo, scope)
      .where((c) => or(c.name.eq('a'), and(c.price.gte(100), c.price.lt(500))))
      .orderBy((c) => c.price.desc(), (c) => c.name.asc())
      .page(2, 10);

    expect(runner.queryPage).toHaveBeenCalledWith(
      repo,
      {
        where: {
          or: [
            { field: 'name', op: 'eq', value: 'a' },
            { and: [{ field: 'price', op: 'gte', value: 100 }, { field: 'price', op: 'lt', value: 500 }] },
          ],
        },
        orderBy: [{ field: 'price', dir: 'desc' }, { field: 'name', dir: 'asc' }],
        page: 2,
        size: 10,
      },
      scope,
    );
  });

  it('one 은 누적 조건+스코프로 queryOne 에 위임한다', async () => {
    await queryFor(repo, scope).where((c) => c.id.eq(7)).one();
    expect(runner.queryOne).toHaveBeenCalledWith(repo, { field: 'id', op: 'eq', value: 7 }, scope);
  });

  it('where 미지정 터미널은 빈 배열(조건 없음)로 위임한다', async () => {
    await queryFor(repo, scope).delete();
    expect(runner.deleteRows).toHaveBeenCalledWith(repo, [], scope);
  });

  it('insert 는 행과 스코프를 insertRows 에 위임한다', async () => {
    const rows = [{ name: 'a', price: 1 }];
    await queryFor(repo, scope).insert(rows);
    expect(runner.insertRows).toHaveBeenCalledWith(repo, rows, scope);
  });

  it('update 는 누적 조건·값을 updateRows 에 위임한다', async () => {
    await queryFor(repo, scope).where((c) => c.id.in([1, 2])).update({ price: 0 });
    expect(runner.updateRows).toHaveBeenCalledWith(
      repo,
      { field: 'id', op: 'in', value: [1, 2] },
      { price: 0 },
      scope,
    );
  });

  it('upsert 는 충돌 컬럼 접근자에서 필드명을 추출해 upsertRows 에 위임한다', async () => {
    const rows = [{ name: 'a', price: 1 }];
    await queryFor(repo, scope).upsert(rows, (c) => [c.name, c.price]);
    expect(runner.upsertRows).toHaveBeenCalledWith(repo, rows, ['name', 'price'], scope);
  });

  it('insert 단건은 한 행을 insertRows 에 위임하고 저장된 1행을 돌려준다', async () => {
    (runner.insertRows as jest.Mock).mockResolvedValue([{ id: 1, name: 'a', price: 1, active: true }]);
    const row = await queryFor(repo, scope).insert({ name: 'a', price: 1 });
    expect(runner.insertRows).toHaveBeenCalledWith(repo, [{ name: 'a', price: 1 }], scope);
    expect(row).toEqual({ id: 1, name: 'a', price: 1, active: true });
  });

  it('update 객체형은 PK 조건과 select 가 고른 칼럼만 추려 updateRows 에 위임한다', async () => {
    await queryFor(repoWithPk, scope).update({ id: 5, price: 9, name: 'ignored' }, (c) => [c.price]);
    expect(runner.updateRows).toHaveBeenCalledWith(
      repoWithPk,
      [{ field: 'id', op: 'eq', value: 5 }],
      { price: 9 }, // name 은 select 안 했으니 SET 에서 빠진다.
      scope,
    );
  });

  it('delete 객체형은 PK 조건을 deleteRows 에 위임한다', async () => {
    await queryFor(repoWithPk, scope).delete({ id: 7 });
    expect(runner.deleteRows).toHaveBeenCalledWith(repoWithPk, [{ field: 'id', op: 'eq', value: 7 }], scope);
  });

  it('upsert 객체형 PK 없음 — insertRows 에 위임하고 저장된 1행을 돌려준다', async () => {
    (runner.insertRows as jest.Mock).mockResolvedValue([{ id: 1, name: 'a', price: 1, active: true }]);
    const row = await queryFor(repoWithPk, scope).upsert({ name: 'a', price: 1 });
    expect(runner.insertRows).toHaveBeenCalledWith(repoWithPk, [{ name: 'a', price: 1 }], scope);
    expect(runner.updateRows).not.toHaveBeenCalled();
    expect(row).toEqual({ id: 1, name: 'a', price: 1, active: true });
  });

  it('upsert 객체형 PK 있음 — PK 조건과 담긴 칼럼만(undefined·PK 제외) updateRows 에 위임한다', async () => {
    (runner.updateRows as jest.Mock).mockResolvedValue(undefined);
    const row = await queryFor(repoWithPk, scope).upsert({ id: 5, price: 9, name: undefined });
    expect(runner.updateRows).toHaveBeenCalledWith(
      repoWithPk,
      [{ field: 'id', op: 'eq', value: 5 }],
      { price: 9 }, // PK(id)는 WHERE 로 빠지고 undefined(name)는 SET 에서 제외된다.
      scope,
    );
    expect(runner.insertRows).not.toHaveBeenCalled();
    expect(row).toEqual({ id: 5, price: 9, name: undefined });
  });

  it('upsert 객체형은 복합 PK 엔티티를 안내하며 거부한다', () => {
    expect(() => queryFor(repoCompositePk, scope).upsert({ a: 1 })).toThrow(/단일 PK/);
  });

  it('update 객체형 PK 누락은 안내하며 던진다', () => {
    expect(() => queryFor(repoWithPk, scope).update({ price: 9 }, (c) => [c.price])).toThrow(/PK/);
  });

  it('객체형 CRUD 는 복합 PK 엔티티를 안내하며 거부한다', () => {
    expect(() => queryFor(repoCompositePk, scope).delete({ a: 1 } as never)).toThrow(/단일 PK/);
  });
});

describe('queryFor 집계 체인 (groupBy→AggregateBuilder 위임)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('groupBy→agg→having→orderBy→rows 를 AggregateSpec 으로 모아 queryAggregate 에 위임한다', async () => {
    await queryFor(repo, scope)
      .where((c) => c.active.eq(true))
      .groupBy((c) => [c.name])
      .agg((a) => [a.count('n'), a.sum('price', 'total')])
      .having((h) => h.total.gt(100))
      .orderBy((o) => o.total.desc(), (o) => o.name.asc())
      .rows();

    expect(runner.queryAggregate).toHaveBeenCalledWith(
      repo,
      {
        where: { field: 'active', op: 'eq', value: true },
        groupBy: ['name'],
        aggregates: [
          { fn: 'count', as: 'n' },
          { fn: 'sum', field: 'price', as: 'total' },
        ],
        having: { field: 'total', op: 'gt', value: 100 },
        orderBy: [{ ref: 'total', dir: 'desc' }, { ref: 'name', dir: 'asc' }],
      },
      scope,
    );
  });

  it('count(field,별칭) 은 비-null 수, having and/or 트리는 집계 별칭으로 결합한다', async () => {
    await queryFor(repo)
      .groupBy((c) => [c.name, c.active])
      .agg((a) => [a.count('active', 'with_active'), a.avg('price', 'avg_price')])
      .having((h) =>
        havingOr(
          havingAnd(h.avg_price.gte(10), h.avg_price.lt(100)),
          h.with_active.eq(0),
        ),
      )
      .rows();

    expect(runner.queryAggregate).toHaveBeenCalledWith(
      repo,
      {
        where: undefined,
        groupBy: ['name', 'active'],
        aggregates: [
          { fn: 'count', field: 'active', as: 'with_active' },
          { fn: 'avg', field: 'price', as: 'avg_price' },
        ],
        having: {
          or: [
            { and: [{ field: 'avg_price', op: 'gte', value: 10 }, { field: 'avg_price', op: 'lt', value: 100 }] },
            { field: 'with_active', op: 'eq', value: 0 },
          ],
        },
        orderBy: [],
      },
      {},
    );
  });

  it('agg·having·orderBy 미지정이면 빈 집계로 그룹 키만 위임한다', async () => {
    await queryFor(repo, scope).groupBy((c) => [c.name]).rows();
    expect(runner.queryAggregate).toHaveBeenCalledWith(
      repo,
      { where: undefined, groupBy: ['name'], aggregates: [], having: undefined, orderBy: [] },
      scope,
    );
  });
});

describe('queryFor 타입드 join (.join→queryJoinPage 위임)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('join→where→orderBy→select→page 를 JoinSpec+JoinQuerySpec 으로 queryJoinPage 에 위임한다', async () => {
    (runner.queryJoinPage as jest.Mock).mockResolvedValue({ items: [], total: 0 });
    await queryFor(repoEntry, scope)
      .join(repoOwner, (a, b) => on(a.owner_code, b.code), { as: 'b', type: 'inner' })
      .where((a, b) => and(a.amount.gt(50), b.region.ilike('%west%')))
      .orderBy((a, b) => b.label.asc(), (a, b) => a.name.desc())
      .select((a, b) => ({ owner_label: b.label, owner_region: b.region }))
      .page(2, 10);

    expect(runner.queryJoinPage).toHaveBeenCalledWith(
      repoEntry,
      [
        {
          table: 'q_owner',
          as: 'b',
          type: 'inner',
          on: { leftField: 'owner_code', rightField: 'code', leftAlias: 'e', rightAlias: 'b' },
          select: [
            { alias: 'b', field: 'label', as: 'owner_label' },
            { alias: 'b', field: 'region', as: 'owner_region' },
          ],
        },
      ],
      {
        where: {
          and: [
            { alias: 'e', field: 'amount', op: 'gt', value: 50 },
            { alias: 'b', field: 'region', op: 'ilike', value: '%west%' },
          ],
        },
        orderBy: [
          { alias: 'b', field: 'label', dir: 'asc' },
          { alias: 'e', field: 'name', dir: 'desc' },
        ],
        page: 2,
        size: 10,
      },
      scope,
    );
  });

  it('복합 ON 은 and(on,on) 로 묶이고 기본 type 은 left, select 미지정은 빈 배열로 위임한다', async () => {
    (runner.queryJoinPage as jest.Mock).mockResolvedValue({ items: [], total: 0 });
    await queryFor(repoEntry)
      .join(repoOwner, (a, b) => and(on(a.owner_code, b.code), on(a.amount, b.id)), { as: 'b' })
      .page(1, 20);

    expect(runner.queryJoinPage).toHaveBeenCalledWith(
      repoEntry,
      [
        {
          table: 'q_owner',
          as: 'b',
          type: 'left',
          on: {
            and: [
              { leftField: 'owner_code', rightField: 'code', leftAlias: 'e', rightAlias: 'b' },
              { leftField: 'amount', rightField: 'id', leftAlias: 'e', rightAlias: 'b' },
            ],
          },
          select: [],
        },
      ],
      { where: undefined, orderBy: [], page: 1, size: 20 },
      {},
    );
  });

  it('one 은 page(1,1) 로 위임하고 첫 행(없으면 null)을 돌려준다', async () => {
    (runner.queryJoinPage as jest.Mock).mockResolvedValue({ items: [], total: 0 });
    const row = await queryFor(repoEntry).join(repoOwner, (a, b) => on(a.owner_code, b.code), { as: 'b' }).one();
    expect(row).toBeNull();
    expect(runner.queryJoinPage).toHaveBeenCalledWith(
      repoEntry,
      [expect.objectContaining({ as: 'b', type: 'left' })],
      expect.objectContaining({ page: 1, size: 1 }),
      {},
    );
  });

  it('다중 join 체인 — 두 JoinSpec 배열로 위임하고 후속 ON 은 앞 alias(b)를 가리킨다', async () => {
    (runner.queryJoinPage as jest.Mock).mockResolvedValue({ items: [], total: 0 });
    await queryFor(repoEntry, scope)
      .join(repoOwner, (e, b) => on(e.owner_code, b.code), { as: 'b', type: 'inner' })
      .join(repoGrade, (e, b, c) => on(b.tier, c.tier), { as: 'c', type: 'left' })
      .where((e, b, c) => and(e.amount.gt(5), c.grade_label.ilike('%g%')))
      .orderBy((e, b, c) => c.grade_label.asc())
      .select((e, b, c) => ({ owner_label: b.label, grade: c.grade_label }))
      .page(1, 20);

    expect(runner.queryJoinPage).toHaveBeenCalledWith(
      repoEntry,
      [
        {
          table: 'q_owner',
          as: 'b',
          type: 'inner',
          on: { leftField: 'owner_code', rightField: 'code', leftAlias: 'e', rightAlias: 'b' },
          // 누적 select 는 첫 join 에 실려 실행기가 모든 join 의 select 를 평탄 병합한다.
          select: [
            { alias: 'b', field: 'label', as: 'owner_label' },
            { alias: 'c', field: 'grade_label', as: 'grade' },
          ],
        },
        {
          table: 'q_grade',
          as: 'c',
          type: 'left',
          on: { leftField: 'tier', rightField: 'tier', leftAlias: 'b', rightAlias: 'c' },
          select: [],
        },
      ],
      {
        where: {
          and: [
            { alias: 'e', field: 'amount', op: 'gt', value: 5 },
            { alias: 'c', field: 'grade_label', op: 'ilike', value: '%g%' },
          ],
        },
        orderBy: [{ alias: 'c', field: 'grade_label', dir: 'asc' }],
        page: 1,
        size: 20,
      },
      scope,
    );
  });
});

/**
 * join 타입 강제(타입레벨) — 실행하지 않는다. select 별칭이 결과 타입에 나타나고, 없는 컬럼·잘못된 ON
 * 컬럼을 @ts-expect-error 가 컴파일 단계에서 거부해야 통과한다(잘못된 경우 'Unused @ts-expect-error' 빌드 실패).
 */
async function joinTypeChecks(): Promise<void> {
  const page = await queryFor(repoEntry)
    .join(repoOwner, (a, b) => on(a.owner_code, b.code), { as: 'b' })
    .select((a, b) => ({ ownerLabel: b.label, ownerRegion: b.region }))
    .page(1, 10);
  const label: string = page.items[0].ownerLabel; // select 별칭이 결과 타입에 나타난다(string)
  const region: string = page.items[0].ownerRegion;
  void label;
  void region;
  // @ts-expect-error B 에 없는 컬럼은 거부(select)
  queryFor(repoEntry).join(repoOwner, (a, b) => on(a.owner_code, b.code), { as: 'b' }).select((a, b) => ({ x: b.nope }));
  // @ts-expect-error ON 좌변은 A 의 keyof — 없는 컬럼 거부
  queryFor(repoEntry).join(repoOwner, (a, b) => on(a.nope, b.code), { as: 'b' });
  // @ts-expect-error where 의 A 컬럼 값 타입 강제 — amount(number)에 문자열 거부
  queryFor(repoEntry).join(repoOwner, (a, b) => on(a.owner_code, b.code), { as: 'b' }).where((a) => a.amount.gt('x'));

  // 다중 join 체인 — 콜백이 누적된 모든 alias 컬럼을 받고 select 가 세 테이블의 값 타입을 결과에 진화시킨다.
  const chain = await queryFor(repoEntry)
    .join(repoOwner, (e, b) => on(e.owner_code, b.code), { as: 'b', type: 'inner' })
    .join(repoGrade, (e, b, c) => on(b.tier, c.tier), { as: 'c', type: 'left' })
    .where((e, b, c) => and(e.amount.gt(5), c.grade_label.ilike('%g%')))
    .orderBy((e, b, c) => c.grade_label.asc())
    .select((e, b, c) => ({ amt: e.amount, ownerLabel: b.label, grade: c.grade_label }))
    .page(1, 10);
  const amt: number = chain.items[0].amt; // A 컬럼 값 타입
  const gradeLabel: string = chain.items[0].grade; // 세 번째 테이블 컬럼 값 타입(unknown 으로 안 무너짐)
  void amt;
  void gradeLabel;

  // @ts-expect-error 두 번째 join 콜백에 세 번째 alias(c)가 아직 없다(2-튜플 콜백)
  queryFor(repoEntry).join(repoOwner, (e, b) => on(e.owner_code, b.code), { as: 'b' }).where((e, b, c) => c.tier.eq('x'));
  // @ts-expect-error 후속 join 의 ON 이 가리키는 prior alias(b)의 없는 컬럼 거부
  queryFor(repoEntry).join(repoOwner, (e, b) => on(e.owner_code, b.code), { as: 'b' }).join(repoGrade, (e, b, c) => on(b.nope, c.tier), { as: 'c' });
}

describe('join 타입 강제(타입레벨)', () => {
  it('joinTypeChecks 는 컴파일 단계에서 잘못된 컬럼/값을 거부한다(@ts-expect-error 로 증명)', () => {
    expect(typeof joinTypeChecks).toBe('function');
  });
});

/**
 * 값 타입 강제(타입레벨) — 이 함수는 실행하지 않는다. @ts-expect-error 줄이 실제로 컴파일 오류를
 * 내야 통과한다(ts-jest 진단). 오류가 안 나면 'Unused @ts-expect-error' 로 빌드가 깨져 강제가 증명된다.
 */
function typeChecks(): void {
  queryFor(repo).where((c) => c.price.eq(100)); // number 컬럼 = number 값 OK
  // @ts-expect-error price 는 number — 문자열 값 거부
  queryFor(repo).where((c) => c.price.eq('100'));
  queryFor(repo).where((c) => c.name.like('%a%')); // 문자열 컬럼 = like OK
  // @ts-expect-error price 는 문자열 컬럼이 아니라 like 금지(인자 타입 never)
  queryFor(repo).where((c) => c.price.like('%a%'));
  queryFor(repo).where((c) => c.id.in([1, 2])); // number[] OK
  // @ts-expect-error in 은 number[] — 문자열 배열 거부
  queryFor(repo).where((c) => c.id.in(['a', 'b']));
  queryFor(repo).where((c) => c.price.between([1, 9])); // [number,number] OK
  // @ts-expect-error between 은 [number,number] — 문자열 끼면 거부
  queryFor(repo).where((c) => c.price.between([1, 'x']));

  // 집계 staged 전이: .groupBy 후엔 집계 행을 내는 AggregateBuilder 로 바뀐다.
  const aggRows: Promise<AggregateRow[]> = queryFor(repo)
    .groupBy((c) => [c.name])
    .agg((a) => [a.count('n')])
    .rows();
  void aggRows;
  // @ts-expect-error .groupBy 후엔 엔티티 페이지 터미널(.page)이 없다 — 결과 모델이 집계 행으로 전이됨
  queryFor(repo).groupBy((c) => [c.name]).page(1, 10);
  // @ts-expect-error 그룹 키는 컬럼 변수여야 한다 — 문자열은 거부
  queryFor(repo).groupBy(() => ['name']);
  // @ts-expect-error sum 의 집계 대상은 keyof T — 없는 컬럼 거부
  queryFor(repo).groupBy((c) => [c.name]).agg((a) => [a.sum('nope', 'x')]);

  // 객체 기반 CRUD: 단건 insert·객체 update(칼럼 변수 select)·객체 delete.
  void queryFor(repo).insert({ name: 'a', price: 1 }); // 단건 객체 OK
  // @ts-expect-error 단건 insert 의 값 타입 강제 — price 는 number
  void queryFor(repo).insert({ name: 'a', price: 'x' });
  void queryFor(repo).update({ id: 1, price: 9 }, (c) => [c.price]); // 객체 update OK
  // @ts-expect-error 객체 update 의 select 는 칼럼 변수여야 한다 — 문자열은 거부
  void queryFor(repo).update({ id: 1 }, () => ['price']);
  // @ts-expect-error 객체 update 의 obj 값 타입 강제 — price 는 number
  void queryFor(repo).update({ id: 1, price: 'x' }, (c) => [c.price]);
  void queryFor(repo).delete({ id: 1 }); // 객체 delete OK
  const upserted: Promise<Widget> = queryFor(repo).upsert({ name: 'a', price: 1 }); // 객체 upsert OK — 1행 반환
  void upserted;
  // @ts-expect-error 객체 upsert 의 값 타입 강제 — price 는 number
  void queryFor(repo).upsert({ name: 'a', price: 'x' });
}

describe('값 타입 강제(타입레벨)', () => {
  it('typeChecks 는 컴파일 단계에서 잘못된 값 타입을 거부한다(@ts-expect-error 로 증명)', () => {
    expect(typeof typeChecks).toBe('function');
  });
});
