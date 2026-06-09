import { Column, DataSource, Entity, Index, PrimaryGeneratedColumn, Repository } from 'typeorm';
import { bigintNumberTransformer } from '../persistence/bigint-number.transformer';
import { buildDataSourceOptions } from '../persistence/data-source-options';
import { and, on, queryFor } from './query-builder';
import { queryJoinPage } from './query-runner';
import { JoinSpec } from './query-spec';

/**
 * join 실행기 통합 테스트 — 실제 Postgres('_test' DB)에서 두 도메인 중립 엔티티(q_ref_entry↔q_ref_owner)를
 * inner/leftJoin·ON 등식·복합 ON·alias 한정 where(양쪽)·정렬(양쪽)·select 별칭 인라인으로 전수 증명한다
 * (死 메타 0 매트릭스). 본 컬럼 owner_code/owner_tier 가 참조측 code/tier 와 같은 행을 가리킨다. 스코프는
 * A(본 테이블)·B(조인 ON) 양쪽에 적용돼 같은 테넌트만 매칭하는지(다른 테넌트 행 비증식) 확인한다.
 */

const TENANT = 1;
const OTHER_TENANT = 2;

@Entity('q_ref_owner')
@Index(['domain_id', 'code', 'tier'], { unique: true })
class QRefOwnerOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  code!: string;

  @Column({ type: 'varchar' })
  tier!: string;

  @Column({ type: 'varchar' })
  label!: string;

  @Column({ type: 'varchar' })
  region!: string;
}

@Entity('q_ref_entry')
class QRefEntryOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  owner_code!: string | null;

  @Column({ type: 'varchar', nullable: true })
  owner_tier!: string | null;

  @Column({ type: 'int' })
  amount!: number;
}

@Entity('q_ref_grade')
@Index(['domain_id', 'tier'], { unique: true })
class QRefGradeOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  tier!: string;

  @Column({ type: 'varchar' })
  grade_label!: string;
}

describe('queryJoinPage (TypeORM/Postgres)', () => {
  let dataSource: DataSource;
  let repoEntry: Repository<QRefEntryOrmEntity>;
  let repoOwner: Repository<QRefOwnerOrmEntity>;
  let repoGrade: Repository<QRefGradeOrmEntity>;
  const scope = { domain_id: TENANT };

  /** 참조 테이블 — 같은 테넌트의 code 'A'/'B', 다른 테넌트의 동일 code 'A'(스코프 격리 확인용). */
  const owners = [
    { code: 'A', tier: 'gold', label: 'Owner A', region: 'east', domain_id: TENANT },
    { code: 'B', tier: 'silver', label: 'Owner B', region: 'west', domain_id: TENANT },
    { code: 'A', tier: 'gold', label: 'Other Owner', region: 'east', domain_id: OTHER_TENANT },
  ];

  /** 본 테이블 — 매칭/무매칭/null 키/code 일치·tier 불일치(복합 ON 갈림)/다른 테넌트를 섞는다. */
  const entries = [
    { name: 'e1', owner_code: 'A', owner_tier: 'gold', amount: 100, domain_id: TENANT },
    { name: 'e2', owner_code: 'B', owner_tier: 'silver', amount: 200, domain_id: TENANT },
    { name: 'e3', owner_code: 'Z', owner_tier: 'none', amount: 50, domain_id: TENANT }, // 무매칭 code
    { name: 'e4', owner_code: null, owner_tier: null, amount: 10, domain_id: TENANT }, // null 키
    { name: 'e5', owner_code: 'A', owner_tier: 'silver', amount: 5, domain_id: TENANT }, // code A 일치·tier 불일치
    { name: 'ex', owner_code: 'A', owner_tier: 'gold', amount: 999, domain_id: OTHER_TENANT }, // 다른 테넌트
  ];

  /** code 단일 ON(owner_code=code) — 테넌트 내 code 가 unique 라 getCount 가 정확하다. */
  const singleOn = (type: 'inner' | 'left'): JoinSpec => ({
    table: 'q_ref_owner',
    as: 'b',
    type,
    on: { leftField: 'owner_code', rightField: 'code' },
    select: [
      { alias: 'b', field: 'label', as: 'owner_label' },
      { alias: 'b', field: 'region', as: 'owner_region' },
    ],
  });

  /** 두 번째 참조 테이블 — owner.tier(gold/silver)가 가리키는 등급 표시명(다중 join 체인의 세 번째 테이블). */
  const grades = [
    { tier: 'gold', grade_label: 'Gold Grade', domain_id: TENANT },
    { tier: 'silver', grade_label: 'Silver Grade', domain_id: TENANT },
    { tier: 'gold', grade_label: 'Other Gold', domain_id: OTHER_TENANT }, // 스코프 격리 확인용
  ];

  beforeAll(async () => {
    dataSource = new DataSource(
      buildDataSourceOptions([QRefOwnerOrmEntity, QRefEntryOrmEntity, QRefGradeOrmEntity]),
    );
    await dataSource.initialize();
    await dataSource.synchronize(true);
    repoEntry = dataSource.getRepository(QRefEntryOrmEntity);
    repoOwner = dataSource.getRepository(QRefOwnerOrmEntity);
    repoGrade = dataSource.getRepository(QRefGradeOrmEntity);
    await repoOwner.save(owners);
    await repoGrade.save(grades);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  beforeEach(async () => {
    await repoEntry.clear();
    await repoEntry.save(entries);
  });

  /** name → 행 으로 인덱싱해 select 별칭 인라인 값을 단건 조회하기 쉽게 만든다. */
  const byName = (items: QRefEntryOrmEntity[]): Record<string, Record<string, unknown>> =>
    Object.fromEntries(items.map((it) => [it.name, it as unknown as Record<string, unknown>]));

  it('left join — 무매칭 A 행 유지·select 별칭 null, 매칭은 표시명 인라인', async () => {
    const { items, total } = await queryJoinPage(
      repoEntry,
      singleOn('left'),
      { orderBy: [{ alias: 'e', field: 'name', dir: 'asc' }] },
      scope,
    );
    // 테넌트 1 의 5행 전부 유지(다른 테넌트 ex 제외). 무매칭(e3 Z·e4 null)은 별칭 null.
    expect(total).toBe(5);
    expect(items.map((it) => it.name)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5']);
    const g = byName(items);
    expect(g.e1.owner_label).toBe('Owner A');
    expect(g.e1.owner_region).toBe('east');
    expect(g.e2.owner_label).toBe('Owner B');
    expect(g.e3.owner_label).toBeNull();
    expect(g.e4.owner_label).toBeNull();
    expect(g.e5.owner_label).toBe('Owner A'); // code A 단일 ON 매칭
  });

  it('inner join — 무매칭 A 행 제외', async () => {
    const { items, total } = await queryJoinPage(
      repoEntry,
      singleOn('inner'),
      { orderBy: [{ alias: 'e', field: 'name', dir: 'asc' }] },
      scope,
    );
    // e3(Z)·e4(null) 제외 → e1·e2·e5(전부 code 매칭).
    expect(total).toBe(3);
    expect(items.map((it) => it.name)).toEqual(['e1', 'e2', 'e5']);
  });

  it('복합 ON — and(on,on) 양 등식 충족 행만 매칭', async () => {
    const composite: JoinSpec = {
      ...singleOn('inner'),
      on: {
        and: [
          { leftField: 'owner_code', rightField: 'code' },
          { leftField: 'owner_tier', rightField: 'tier' },
        ],
      },
    };
    const { items, total } = await queryJoinPage(
      repoEntry,
      composite,
      { orderBy: [{ alias: 'e', field: 'name', dir: 'asc' }] },
      scope,
    );
    // e1(A/gold)·e2(B/silver) 매칭, e5(A/silver) 는 tier 불일치로 제외(단일 ON 이면 포함됐을 행).
    expect(total).toBe(2);
    expect(items.map((it) => it.name)).toEqual(['e1', 'e2']);
  });

  it('where 양쪽 alias — A 조건(amount)과 B 조건(region ILIKE) 결합', async () => {
    const { items, total } = await queryJoinPage(
      repoEntry,
      singleOn('left'),
      {
        where: {
          and: [
            { alias: 'e', field: 'amount', op: 'gt', value: 50 },
            { alias: 'b', field: 'region', op: 'ilike', value: '%west%' },
          ],
        },
      },
      scope,
    );
    // amount>50: e1·e2(·e3=50 제외). region west: e2(Owner B). 교집합 → e2.
    expect(total).toBe(1);
    expect(items.map((it) => it.name)).toEqual(['e2']);
  });

  it('orderBy 양쪽 alias — B 컬럼 desc + A 컬럼 asc 복합 정렬', async () => {
    const { items } = await queryJoinPage(
      repoEntry,
      singleOn('inner'),
      {
        orderBy: [
          { alias: 'b', field: 'label', dir: 'desc' },
          { alias: 'e', field: 'name', dir: 'asc' },
        ],
      },
      scope,
    );
    // label desc: 'Owner B'(e2) → 'Owner A'(e1·e5, name asc 로 e1·e5).
    expect(items.map((it) => it.name)).toEqual(['e2', 'e1', 'e5']);
  });

  it('select 미지정 — A 엔티티 행만(별칭 컬럼 없음)', async () => {
    const { items } = await queryJoinPage(
      repoEntry,
      { ...singleOn('inner'), select: [] },
      { orderBy: [{ alias: 'e', field: 'name', dir: 'asc' }] },
      scope,
    );
    expect(items.map((it) => it.name)).toEqual(['e1', 'e2', 'e5']);
    expect('owner_label' in (items[0] as unknown as Record<string, unknown>)).toBe(false);
  });

  it('스코프 격리 — A·B 양쪽 스코프로 다른 테넌트 행이 끼지 않는다(count 비증식)', async () => {
    // 다른 테넌트 ex(code A)·other owner(code A) 가 끼면 count 가 늘거나 e1 이 두 번 매칭됐을 것.
    const { items, total } = await queryJoinPage(repoEntry, singleOn('left'), {}, scope);
    expect(total).toBe(5);
    const g = byName(items);
    expect(g.e1.owner_label).toBe('Owner A'); // 같은 테넌트 owner 만 매칭(Other Owner 아님)
  });

  it('안전하지 않은 식별자(조인 테이블)는 거부된다 — raw SQL 인젝션 차단', async () => {
    await expect(
      queryJoinPage(repoEntry, { ...singleOn('inner'), table: 'q_ref_owner; DROP TABLE q_ref_entry' }, {}, scope),
    ).rejects.toThrow(/안전하지 않은 SQL 식별자/);
  });

  /**
   * 타입드 빌더 join 체인이 실제 SQL 을 구동함을 끝까지 증명한다(빌더=死 메타 아님). queryFor(...).join(...)
   * .where.orderBy.select.page 가 queryJoinPage 와 동일 결과를 내고, 복합 ON·양쪽 where·select 별칭 인라인이
   * 빌더 경로로도 동작하는지 확인한다. on()/and(ON 오버로드)/alias 컬럼 접근자가 올바른 IR 을 만든다는 증명.
   */
  describe('queryFor 타입드 join 빌더 (end-to-end)', () => {
    it('left join + select 별칭 인라인 — 매칭은 표시명, 무매칭은 null', async () => {
      const { items, total } = await queryFor(repoEntry, scope)
        .join(repoOwner, (a, b) => on(a.owner_code, b.code), { as: 'b', type: 'left' })
        .orderBy((a) => a.name.asc())
        .select((a, b) => ({ owner_label: b.label, owner_region: b.region }))
        .page(1, 20);
      expect(total).toBe(5);
      const g = byName(items);
      expect(g.e1.owner_label).toBe('Owner A');
      expect(g.e1.owner_region).toBe('east');
      expect(g.e3.owner_label).toBeNull();
      expect(g.e4.owner_label).toBeNull();
    });

    it('inner + 복합 ON(and) + where 양쪽 + orderBy B — 빌더가 올바른 SQL 을 만든다', async () => {
      const { items, total } = await queryFor(repoEntry, scope)
        .join(repoOwner, (a, b) => and(on(a.owner_code, b.code), on(a.owner_tier, b.tier)), { as: 'b', type: 'inner' })
        .where((a, b) => and(a.amount.gt(50), b.region.ilike('%e%')))
        .orderBy((a, b) => b.label.desc())
        .select((a, b) => ({ owner_label: b.label }))
        .page(1, 20);
      // 복합 ON: e1(A/gold)·e2(B/silver) 매칭(e5 tier 불일치 제외). amount>50: e1·e2. region '%e%': east·west 둘 다.
      // label desc: 'Owner B'(e2) → 'Owner A'(e1).
      expect(total).toBe(2);
      expect(items.map((it) => it.name)).toEqual(['e2', 'e1']);
      expect(byName(items).e2.owner_label).toBe('Owner B');
    });

    it('one — 첫 행을 별칭 인라인과 함께 돌려준다', async () => {
      const row = await queryFor(repoEntry, scope)
        .join(repoOwner, (a, b) => on(a.owner_code, b.code), { as: 'b', type: 'inner' })
        .where((a) => a.name.eq('e2'))
        .select((a, b) => ({ owner_label: b.label }))
        .one();
      expect(row?.name).toBe('e2');
      expect((row as unknown as Record<string, unknown>).owner_label).toBe('Owner B');
    });
  });

  /**
   * 다중 join 체인 — 본 테이블(A=entry)에 owner(b)·grade(c)를 누적 join 한다. 두 번째 join 의 ON 이 첫 join
   * 별칭을 가리키는 체인(b.tier = c.tier)이 alias 명시로 동작하고, 두 단계 표시명이 함께 인라인되며,
   * 스코프가 모든 테이블에 적용돼 다른 테넌트 grade 가 끼지 않는지(count 무증식) 증명한다. 단일=배열 길이 1
   * 경로(위 단일 join 8 it)는 그대로 통과해 파리티가 유지된다.
   */
  describe('다중 join 체인', () => {
    /** entry → owner(inner, code) → grade(left, b.tier=c.tier) 체인 명세. */
    const chain: JoinSpec[] = [
      {
        table: 'q_ref_owner',
        as: 'b',
        type: 'inner',
        on: { leftField: 'owner_code', rightField: 'code' },
        select: [{ alias: 'b', field: 'label', as: 'owner_label' }],
      },
      {
        table: 'q_ref_grade',
        as: 'c',
        type: 'left',
        on: { leftAlias: 'b', leftField: 'tier', rightField: 'tier' },
        select: [{ alias: 'c', field: 'grade_label', as: 'grade' }],
      },
    ];

    it('IR 체인 — inner b + left c·체인 ON(b.tier=c.tier)·두 단계 표시 인라인·스코프 격리·count 무증식', async () => {
      const { items, total } = await queryJoinPage(
        repoEntry,
        chain,
        { orderBy: [{ alias: 'e', field: 'name', dir: 'asc' }] },
        scope,
      );
      // inner b: e1·e2·e5(e3 Z·e4 null 제외). left c 는 행 비증식(테넌트 grade 1개씩).
      expect(total).toBe(3);
      expect(items.map((it) => it.name)).toEqual(['e1', 'e2', 'e5']);
      const g = byName(items);
      expect(g.e1.owner_label).toBe('Owner A');
      expect(g.e1.grade).toBe('Gold Grade');
      expect(g.e2.owner_label).toBe('Owner B');
      expect(g.e2.grade).toBe('Silver Grade');
      expect(g.e5.grade).toBe('Gold Grade'); // owner A(gold)→Gold Grade(Other Gold 아님=스코프 격리)
    });

    it('빌더 3엔티티 — 누적 alias where/orderBy/select·alias-aware ON(b.tier=c.tier)', async () => {
      const { items, total } = await queryFor(repoEntry, scope)
        .join(repoOwner, (e, b) => on(e.owner_code, b.code), { as: 'b', type: 'inner' })
        .join(repoGrade, (e, b, c) => on(b.tier, c.tier), { as: 'c', type: 'left' })
        .where((e, b, c) => and(e.amount.gt(5), c.grade_label.ilike('%grade%')))
        .orderBy(
          (e, b, c) => c.grade_label.asc(),
          (e) => e.name.asc(),
        )
        .select((e, b, c) => ({ owner_label: b.label, grade: c.grade_label }))
        .page(1, 20);
      // amount>5: e1(100)·e2(200)(e5=5 제외). grade ilike %grade%: 둘 다. grade asc: Gold(e1)<Silver(e2).
      expect(total).toBe(2);
      expect(items.map((it) => it.name)).toEqual(['e1', 'e2']);
      const g = byName(items);
      expect(g.e1.grade).toBe('Gold Grade');
      expect(g.e2.owner_label).toBe('Owner B');
    });

    it('빌더 3엔티티 one — 첫 행에 A·B·C 별칭 인라인', async () => {
      const row = await queryFor(repoEntry, scope)
        .join(repoOwner, (e, b) => on(e.owner_code, b.code), { as: 'b', type: 'inner' })
        .join(repoGrade, (e, b, c) => on(b.tier, c.tier), { as: 'c', type: 'left' })
        .where((e) => e.name.eq('e2'))
        .select((e, b, c) => ({ amt: e.amount, owner_label: b.label, grade: c.grade_label }))
        .one();
      expect(row?.name).toBe('e2');
      const r = row as unknown as Record<string, unknown>;
      expect(r.owner_label).toBe('Owner B');
      expect(r.grade).toBe('Silver Grade');
      expect(r.amt).toBe(200);
    });
  });
});
