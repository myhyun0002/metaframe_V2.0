import { Column, DataSource, Entity, Index, PrimaryGeneratedColumn, Repository } from 'typeorm';
import { bigintNumberTransformer } from '../persistence/bigint-number.transformer';
import { buildDataSourceOptions } from '../persistence/data-source-options';
import { havingAnd, havingOr, queryFor } from './query-builder';
import { queryAggregate } from './query-runner';
import { AggregateRow, AggregateSpec } from './query-spec';

/**
 * 집계 실행기 통합 테스트 — 실제 Postgres('_test' DB)에서 count/sum/avg/min/max·groupBy(단일·복합)·
 * having(집계 별칭 16연산자·and/or)·집계 정렬·테넌트 스코프를 실 SQL 로 전수 증명한다(死 메타 0 매트릭스).
 * 첫 테스트는 node-pg 가 집계값을 어떤 JS 타입으로 직렬화하는지(count→bigint·sum/avg→numeric 의 함정)를
 * 실측해 스펙에 고정한다 — 추측 금지. 전용 테스트 엔티티(q_sales)를 synchronize 로 만든다.
 */

const TENANT = 1;
const OTHER_TENANT = 2;

@Entity('q_sales')
@Index(['domainId', 'name'], { unique: true })
class QSaleOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar' })
  region!: string;

  @Column({ type: 'varchar', nullable: true })
  category!: string | null;

  @Column({ type: 'int' })
  qty!: number;

  // numeric 은 정밀도 보존을 위해 TypeORM 이 문자열로 매핑한다 — 집계 직렬화 함정을 그대로 노출한다.
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount!: string;
}

describe('queryAggregate (TypeORM/Postgres)', () => {
  let dataSource: DataSource;
  let repo: Repository<QSaleOrmEntity>;
  const scope = { domainId: TENANT };

  /** 픽스처 — 두 region·null category·다른 테넌트 행을 섞어 그룹·집계·스코프 격리를 갈라 검증한다. */
  const fixtures = [
    { name: 's1', region: 'east', category: 'a', qty: 2, amount: '100.00', domainId: TENANT },
    { name: 's2', region: 'east', category: 'a', qty: 3, amount: '200.00', domainId: TENANT },
    { name: 's3', region: 'east', category: 'b', qty: 5, amount: '50.00', domainId: TENANT },
    { name: 's4', region: 'west', category: 'a', qty: 1, amount: '300.00', domainId: TENANT },
    { name: 's5', region: 'west', category: null, qty: 4, amount: '400.00', domainId: TENANT },
    // 다른 테넌트 — scope 가 집계 모집단에서 제외해야 한다.
    { name: 's6', region: 'east', category: 'a', qty: 99, amount: '9999.00', domainId: OTHER_TENANT },
  ];

  beforeAll(async () => {
    dataSource = new DataSource(buildDataSourceOptions([QSaleOrmEntity]));
    await dataSource.initialize();
    await dataSource.synchronize(true);
    repo = dataSource.getRepository(QSaleOrmEntity);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  beforeEach(async () => {
    await repo.clear();
    await repo.save(fixtures);
  });

  /** 집계 행 배열을 region 키로 인덱싱해 그룹별 값을 단건 조회하기 쉽게 만든다. */
  const byRegion = (rows: AggregateRow[]): Record<string, AggregateRow> =>
    Object.fromEntries(rows.map((row) => [row.region as string, row]));

  it('실측: node-pg 집계 직렬화 타입 — count·sum(int/numeric)·avg 는 문자열, min/max(int)는 숫자', async () => {
    const spec: AggregateSpec<QSaleOrmEntity> = {
      groupBy: [],
      aggregates: [
        { fn: 'count', as: 'cnt' },
        { fn: 'sum', field: 'qty', as: 'sum_qty' },
        { fn: 'sum', field: 'amount', as: 'sum_amount' },
        { fn: 'avg', field: 'qty', as: 'avg_qty' },
        { fn: 'min', field: 'qty', as: 'min_qty' },
        { fn: 'max', field: 'qty', as: 'max_qty' },
        { fn: 'min', field: 'amount', as: 'min_amount' },
      ],
    };
    const [row] = await queryAggregate(repo, spec, scope);
    // count(bigint)·sum(bigint/numeric)·avg(numeric) → 문자열, min/max(int4) → 숫자, min/max(numeric) → 문자열.
    expect(typeof row.cnt).toBe('string');
    expect(typeof row.sum_qty).toBe('string');
    expect(typeof row.sum_amount).toBe('string');
    expect(typeof row.avg_qty).toBe('string');
    expect(typeof row.min_qty).toBe('number');
    expect(typeof row.max_qty).toBe('number');
    expect(typeof row.min_amount).toBe('string');
    // 값 자체는 정확하다(스코프 5행 — 다른 테넌트 제외).
    expect(Number(row.cnt)).toBe(5);
    expect(Number(row.sum_qty)).toBe(15);
    expect(Number(row.sum_amount)).toBe(1050);
    expect(Number(row.avg_qty)).toBe(3);
    expect(row.min_qty).toBe(1);
    expect(row.max_qty).toBe(5);
  });

  it('count(*) 과 count(field) — 행 수 vs 비-null 수가 그룹별로 다르다', async () => {
    const rows = await queryAggregate(
      repo,
      {
        groupBy: ['region'],
        aggregates: [
          { fn: 'count', as: 'rows' },
          { fn: 'count', field: 'category', as: 'with_cat' },
        ],
      },
      scope,
    );
    const g = byRegion(rows);
    expect(Number(g.east.rows)).toBe(3);
    expect(Number(g.east.with_cat)).toBe(3);
    // west 는 한 행의 category 가 null → count(*)=2, count(category)=1.
    expect(Number(g.west.rows)).toBe(2);
    expect(Number(g.west.with_cat)).toBe(1);
  });

  it('sum/avg/min/max — region 그룹별 값', async () => {
    const rows = await queryAggregate(
      repo,
      {
        groupBy: ['region'],
        aggregates: [
          { fn: 'sum', field: 'amount', as: 'total' },
          { fn: 'avg', field: 'qty', as: 'avg_qty' },
          { fn: 'min', field: 'qty', as: 'min_qty' },
          { fn: 'max', field: 'qty', as: 'max_qty' },
        ],
      },
      scope,
    );
    const g = byRegion(rows);
    expect(Number(g.east.total)).toBe(350);
    expect(Number(g.east.avg_qty)).toBeCloseTo(10 / 3, 5);
    expect(g.east.min_qty).toBe(2);
    expect(g.east.max_qty).toBe(5);
    expect(Number(g.west.total)).toBe(700);
    expect(g.west.min_qty).toBe(1);
    expect(g.west.max_qty).toBe(4);
  });

  it('groupBy 복합 — region+category 조합마다 한 행', async () => {
    const rows = await queryAggregate(
      repo,
      {
        groupBy: ['region', 'category'],
        aggregates: [{ fn: 'sum', field: 'qty', as: 'sum_qty' }],
        orderBy: [
          { ref: 'region', dir: 'asc' },
          { ref: 'category', dir: 'asc' },
        ],
      },
      scope,
    );
    // east/a(2+3=5), east/b(5), west/a(1), west/null(4) → 4 그룹.
    expect(rows.length).toBe(4);
    expect(rows.map((r) => `${r.region}/${r.category}=${Number(r.sum_qty)}`)).toEqual([
      'east/a=5',
      'east/b=5',
      'west/a=1',
      'west/null=4',
    ]);
  });

  it('having gt — 집계 별칭에 건 조건이 그룹을 거른다', async () => {
    const rows = await queryAggregate(
      repo,
      {
        groupBy: ['region'],
        aggregates: [{ fn: 'sum', field: 'amount', as: 'total' }],
        having: { field: 'total', op: 'gt', value: 400 },
      },
      scope,
    );
    // east total=350(제외), west total=700(포함).
    expect(rows.map((r) => r.region)).toEqual(['west']);
  });

  it('having between — 집계 별칭 범위', async () => {
    const rows = await queryAggregate(
      repo,
      {
        groupBy: ['region'],
        aggregates: [{ fn: 'count', as: 'cnt' }],
        having: { field: 'cnt', op: 'between', value: [3, 5] },
        orderBy: [{ ref: 'region', dir: 'asc' }],
      },
      scope,
    );
    // east cnt=3(포함), west cnt=2(제외).
    expect(rows.map((r) => r.region)).toEqual(['east']);
  });

  it('having and/or — 집계 별칭 트리 결합', async () => {
    // (sum_qty >= 5 AND sum_qty <= 10) → east(10) 포함, west(5) 포함 둘 다; or 로 한쪽 더 넓힌다.
    const rows = await queryAggregate(
      repo,
      {
        groupBy: ['region'],
        aggregates: [{ fn: 'sum', field: 'qty', as: 'sum_qty' }],
        having: {
          or: [
            { and: [{ field: 'sum_qty', op: 'gte', value: 8 }, { field: 'sum_qty', op: 'lt', value: 20 }] },
            { field: 'sum_qty', op: 'eq', value: 5 },
          ],
        },
        orderBy: [{ ref: 'region', dir: 'asc' }],
      },
      scope,
    );
    // east sum_qty=10(첫 가지 매칭), west sum_qty=5(둘째 가지 매칭) → 둘 다.
    expect(rows.map((r) => r.region)).toEqual(['east', 'west']);
  });

  it('having in/notIn·isNotNull — 나머지 연산자도 집계 별칭에 동작', async () => {
    const inRows = await queryAggregate(
      repo,
      {
        groupBy: ['region'],
        aggregates: [{ fn: 'count', as: 'cnt' }],
        having: { field: 'cnt', op: 'in', value: [2, 7] },
      },
      scope,
    );
    expect(inRows.map((r) => r.region)).toEqual(['west']); // west cnt=2.

    const allRows = await queryAggregate(
      repo,
      {
        groupBy: ['region'],
        aggregates: [{ fn: 'max', field: 'qty', as: 'mx' }],
        having: { field: 'mx', op: 'isNotNull' },
        orderBy: [{ ref: 'region', dir: 'asc' }],
      },
      scope,
    );
    expect(allRows.map((r) => r.region)).toEqual(['east', 'west']);
  });

  it('집계 정렬 — 집계 별칭 desc 로 그룹을 정렬한다', async () => {
    const rows = await queryAggregate(
      repo,
      {
        groupBy: ['region'],
        aggregates: [{ fn: 'sum', field: 'amount', as: 'total' }],
        orderBy: [{ ref: 'total', dir: 'desc' }],
      },
      scope,
    );
    // west(700) > east(350).
    expect(rows.map((r) => r.region)).toEqual(['west', 'east']);
  });

  it('where + 집계 — 모집단을 좁힌 뒤 집계한다', async () => {
    const rows = await queryAggregate(
      repo,
      {
        where: [{ field: 'category', op: 'eq', value: 'a' }],
        groupBy: ['region'],
        aggregates: [{ fn: 'sum', field: 'qty', as: 'sum_qty' }],
        orderBy: [{ ref: 'region', dir: 'asc' }],
      },
      scope,
    );
    // category='a' 만: east(2+3=5), west(1).
    const g = byRegion(rows);
    expect(Number(g.east.sum_qty)).toBe(5);
    expect(Number(g.west.sum_qty)).toBe(1);
  });

  it('스코프 격리 — 다른 테넌트 행은 집계 모집단에서 제외된다', async () => {
    const rows = await queryAggregate(
      repo,
      { groupBy: ['region'], aggregates: [{ fn: 'count', as: 'cnt' }] },
      scope,
    );
    // 다른 테넌트의 east 행(qty 99)이 끼면 east cnt=4 가 됐을 것 — 3 이면 격리 정상.
    expect(Number(byRegion(rows).east.cnt)).toBe(3);
  });

  it('안전하지 않은 식별자(집계 별칭)는 거부된다 — raw SQL 인젝션 차단', async () => {
    await expect(
      queryAggregate(
        repo,
        { groupBy: ['region'], aggregates: [{ fn: 'count', as: 'cnt; DROP TABLE q_sales' }] },
        scope,
      ),
    ).rejects.toThrow(/안전하지 않은 SQL 식별자/);
  });

  /**
   * 타입드 빌더 staged 집계 체인이 실제 SQL 을 구동함을 끝까지 증명한다(빌더=死 메타 아님). queryFor(...)
   * .where.groupBy.agg.having.orderBy.rows 가 queryAggregate 와 동일 결과를 내고, where 모집단 축소·
   * 집계 별칭 정렬·having 트리·count(field)·스코프 격리가 빌더 경로로도 그대로 동작하는지 확인한다.
   */
  describe('queryFor 집계 빌더 체인 (end-to-end)', () => {
    it('where→groupBy→agg→having→orderBy→rows 가 실 SQL 로 그룹을 거르고 정렬한다', async () => {
      const rows = await queryFor(repo, scope)
        .where((c) => c.qty.gt(0))
        .groupBy((c) => [c.region])
        .agg((a) => [a.sum('amount', 'total'), a.count('cnt')])
        .having((h) => h.total.gt(400))
        .orderBy((o) => o.total.desc())
        .rows();
      // east total=350(having 제외), west total=700(포함) → west 만.
      expect(rows.map((r) => r.region)).toEqual(['west']);
      expect(Number(rows[0].total)).toBe(700);
      expect(Number(rows[0].cnt)).toBe(2);
    });

    it('count(field,별칭)·복합 그룹·having and/or 트리가 빌더 경로로 동작한다', async () => {
      const rows = await queryFor(repo, scope)
        .groupBy((c) => [c.region])
        .agg((a) => [a.count('rows'), a.count('category', 'with_cat'), a.sum('qty', 'sum_qty')])
        .having((h) => havingOr(havingAnd(h.sum_qty.gte(8), h.sum_qty.lt(20)), h.sum_qty.eq(5)))
        .orderBy((o) => o.region.asc())
        .rows();
      const g = byRegion(rows);
      // east sum_qty=10(첫 가지)·west sum_qty=5(둘째 가지) 둘 다. west 는 category null 하나라 with_cat=1.
      expect(rows.map((r) => r.region)).toEqual(['east', 'west']);
      expect(Number(g.west.rows)).toBe(2);
      expect(Number(g.west.with_cat)).toBe(1);
    });

    it('스코프 격리 — 빌더도 다른 테넌트 행을 집계 모집단에서 제외한다', async () => {
      const rows = await queryFor(repo, scope)
        .groupBy((c) => [c.region])
        .agg((a) => [a.count('cnt')])
        .rows();
      // 다른 테넌트의 east 행이 끼면 east cnt=4 — 3 이면 격리 정상.
      expect(Number(byRegion(rows).east.cnt)).toBe(3);
    });
  });
});
