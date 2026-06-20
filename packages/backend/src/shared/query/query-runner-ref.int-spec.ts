import { Column, DataSource, Entity, Index, PrimaryGeneratedColumn, Repository } from 'typeorm';
import { bigintNumberTransformer } from '../persistence/bigint-number.transformer';
import { buildDataSourceOptions } from '../persistence/data-source-options';
import { queryPage } from './query-runner';
import { RefSpec } from './query-spec';

/**
 * 단일 참조 해석 통합 테스트 — 한 컬럼이 다른 엔티티의 식별자를 저장할 때 실제 Postgres('_test' DB)에서
 * 표시명 인라인·미매칭 null 폴백·테넌트 격리 조인·표시명 검색(ILIKE)·표시명 정렬·count 정확을
 * 실 SQL(leftJoin + getRawAndEntities)로 증명한다. 참조측(q_partners)·참조원(q_orders) 두 테이블을
 * synchronize 로 만들고 매 테스트 전 픽스처를 다시 심는다.
 */

const TENANT = 1;
const OTHER_TENANT = 2;

@Entity('q_partners')
@Index(['domain_id', 'code'], { unique: true })
class QPartnerOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  code!: string;

  @Column({ type: 'varchar' })
  name!: string;
}

@Entity('q_orders')
class QOrderOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  title!: string;

  @Column({ name: 'partner_code', type: 'varchar', nullable: true })
  partner_code!: string | null;
}

describe('query-runner 단일 참조 (TypeORM/Postgres)', () => {
  let dataSource: DataSource;
  let orders: Repository<QOrderOrmEntity>;
  const scope = { domain_id: TENANT };

  // partner_code → q_partners.code 로 매칭해 q_partners.name 을 partner_code__display 로 띄운다.
  const refs: RefSpec[] = [
    {
      column: 'partner_code',
      kind: 'single',
      refTable: 'q_partners',
      valueField: 'code',
      displayField: 'name',
      displayAlias: 'partner_code__display',
    },
  ];

  // 같은 code 'P1' 이 테넌트마다 다른 이름 — 조인이 본 행과 같은 테넌트의 참조 행을 고르는지 가른다.
  const partnerFixtures = [
    { code: 'P1', name: 'Acme', domain_id: TENANT },
    { code: 'P2', name: 'Globex', domain_id: TENANT },
    { code: 'P1', name: 'OtherAcme', domain_id: OTHER_TENANT },
  ];

  // ZZZ=참조 대상 없음, null=참조키 없음 — 둘 다 표시는 null 폴백.
  const orderFixtures = [
    { title: 'O1', partner_code: 'P1', domain_id: TENANT },
    { title: 'O2', partner_code: 'P2', domain_id: TENANT },
    { title: 'O3', partner_code: 'P1', domain_id: TENANT },
    { title: 'O4', partner_code: 'ZZZ', domain_id: TENANT },
    { title: 'O5', partner_code: null, domain_id: TENANT },
    { title: 'OX', partner_code: 'P1', domain_id: OTHER_TENANT },
  ];

  beforeAll(async () => {
    dataSource = new DataSource(buildDataSourceOptions([QPartnerOrmEntity, QOrderOrmEntity]));
    await dataSource.initialize();
    await dataSource.synchronize(true);
    orders = dataSource.getRepository(QOrderOrmEntity);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  beforeEach(async () => {
    await dataSource.getRepository(QOrderOrmEntity).clear();
    await dataSource.getRepository(QPartnerOrmEntity).clear();
    await dataSource.getRepository(QPartnerOrmEntity).save(partnerFixtures);
    await orders.save(orderFixtures);
  });

  // 표시 컬럼은 메타 주도로 인라인되는 가상 컬럼이라 ORM 타입에 없다 — 행에서 동적으로 읽는다.
  const display = (row: QOrderOrmEntity): unknown =>
    (row as unknown as Record<string, unknown>).partner_code__display;

  /** title asc 정렬로 현재 테넌트 페이지를 가져와 (title, 표시값) 쌍으로 펼친다. */
  const displaysByTitle = async (): Promise<[unknown, unknown][]> => {
    const page = await queryPage(
      orders,
      { orderBy: [{ field: 'title', dir: 'asc' }], size: 100 },
      scope,
      refs,
    );
    return page.items.map((row) => [row.title, display(row)]);
  };

  it('표시명 인라인 + 미매칭 null 폴백 + 테넌트 격리 조인', async () => {
    const rows = await displaysByTitle();
    // O1·O3=P1 은 같은 테넌트의 Acme(타 테넌트 OtherAcme 아님), O2=Globex, O4(ZZZ)·O5(null)=null.
    expect(rows).toEqual([
      ['O1', 'Acme'],
      ['O2', 'Globex'],
      ['O3', 'Acme'],
      ['O4', null],
      ['O5', null],
    ]);
  });

  it('표시명 검색 — 참조 컬럼 URL 키가 표시명 부분일치(ILIKE)로 내려간다', async () => {
    const page = await queryPage(
      orders,
      { where: [{ field: 'partner_code', op: 'ilike', value: '%glob%' }], size: 100 },
      scope,
      refs,
    );
    expect(page.items.map((row) => row.title)).toEqual(['O2']);
  });

  it('표시명 정렬 — 참조 컬럼 정렬은 표시명 기준(asc, null 은 뒤로)', async () => {
    const page = await queryPage(
      orders,
      { orderBy: [{ field: 'partner_code', dir: 'asc' }], size: 100 },
      scope,
      refs,
    );
    expect(page.items.map(display)).toEqual(['Acme', 'Acme', 'Globex', null, null]);
  });

  it('count 정확 — unique 참조키 leftJoin 은 본 행을 증식시키지 않는다(페이지네이션 정확)', async () => {
    const page = await queryPage(
      orders,
      { orderBy: [{ field: 'title', dir: 'asc' }], page: 1, size: 2 },
      scope,
      refs,
    );
    // 현재 테넌트 주문 5건(타 테넌트 OX 제외) — 조인으로 부풀지 않는다.
    expect(page.total).toBe(5);
    expect(page.items).toHaveLength(2);
  });
});

@Entity('q_tags')
@Index(['domain_id', 'code'], { unique: true })
class QTagOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  code!: string;

  @Column({ type: 'varchar' })
  label!: string;
}

@Entity('q_baskets')
class QBasketOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  title!: string;

  // JSON 문자열 배열(["A","B"])을 담는 text — 가드가 invalid/null/빈 값을 흡수한다.
  @Column({ name: 'tag_codes', type: 'text', nullable: true })
  tag_codes!: string | null;
}

describe('query-runner 배열 참조 (TypeORM/Postgres)', () => {
  let dataSource: DataSource;
  let baskets: Repository<QBasketOrmEntity>;
  const scope = { domain_id: TENANT };

  // tag_codes(JSON 배열) → q_tags.code 로 매칭해 q_tags.label 들을 콤마로 이은 표시를 tag_codes__display 로.
  const refs: RefSpec[] = [
    {
      column: 'tag_codes',
      kind: 'array',
      refTable: 'q_tags',
      valueField: 'code',
      displayField: 'label',
      displayAlias: 'tag_codes__display',
    },
  ];

  // 같은 code 'A' 가 테넌트마다 다른 label — 서브쿼리가 본 행과 같은 테넌트만 고르는지 가른다.
  const tagFixtures = [
    { code: 'A', label: 'Apple', domain_id: TENANT },
    { code: 'B', label: 'Banana', domain_id: TENANT },
    { code: 'C', label: 'Cherry', domain_id: TENANT },
    { code: 'A', label: 'OtherApple', domain_id: OTHER_TENANT },
  ];

  // 다값·단값·invalid·null·빈배열·일부미매칭 — 가드와 string_agg 의 폴백을 전수로 가른다.
  const basketFixtures = [
    { title: 'B1', tag_codes: '["A","B"]', domain_id: TENANT },
    { title: 'B2', tag_codes: '["C"]', domain_id: TENANT },
    { title: 'B3', tag_codes: 'not-json', domain_id: TENANT },
    { title: 'B4', tag_codes: null, domain_id: TENANT },
    { title: 'B5', tag_codes: '[]', domain_id: TENANT },
    { title: 'B6', tag_codes: '["A","Z"]', domain_id: TENANT },
    { title: 'BX', tag_codes: '["A"]', domain_id: OTHER_TENANT },
  ];

  beforeAll(async () => {
    dataSource = new DataSource(buildDataSourceOptions([QTagOrmEntity, QBasketOrmEntity]));
    await dataSource.initialize();
    await dataSource.synchronize(true);
    baskets = dataSource.getRepository(QBasketOrmEntity);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  beforeEach(async () => {
    await dataSource.getRepository(QBasketOrmEntity).clear();
    await dataSource.getRepository(QTagOrmEntity).clear();
    await dataSource.getRepository(QTagOrmEntity).save(tagFixtures);
    await baskets.save(basketFixtures);
  });

  const display = (row: QBasketOrmEntity): unknown =>
    (row as unknown as Record<string, unknown>).tag_codes__display;

  it('배열 표시 — 다값 콤마 + 가드(invalid·null·빈 흡수) + 일부 미매칭 + 미매칭 null 폴백', async () => {
    const page = await queryPage(
      baskets,
      { orderBy: [{ field: 'title', dir: 'asc' }], size: 100 },
      scope,
      refs,
    );
    // B1=Apple,Banana(다값·label 정렬), B2=Cherry(단값), B3(invalid)·B4(null)·B5([])=null, B6=Apple(Z 미매칭 탈락).
    expect(page.items.map((row) => [row.title, display(row)])).toEqual([
      ['B1', 'Apple, Banana'],
      ['B2', 'Cherry'],
      ['B3', null],
      ['B4', null],
      ['B5', null],
      ['B6', 'Apple'],
    ]);
    // 서브쿼리는 조인이 아니라 본 행을 증식시키지 않는다 — 현재 테넌트 6건(타 테넌트 BX 제외).
    expect(page.total).toBe(6);
  });

  it('배열 검색 — 표시명 부분일치가 하나라도 있으면 매칭(EXISTS, invalid/null 행 무오류)', async () => {
    const banana = await queryPage(
      baskets,
      { where: [{ field: 'tag_codes', op: 'ilike', value: '%ban%' }], size: 100 },
      scope,
      refs,
    );
    expect(banana.items.map((row) => row.title)).toEqual(['B1']);
    // 'apple' 은 A 를 가진 B1·B6 둘 다 — invalid('not-json')·null·빈 행이 섞여도 폭발하지 않는다.
    const apple = await queryPage(
      baskets,
      { where: [{ field: 'tag_codes', op: 'ilike', value: '%apple%' }], size: 100 },
      scope,
      refs,
    );
    expect(apple.items.map((row) => row.title).sort()).toEqual(['B1', 'B6']);
  });

  it('배열 정렬 — string_agg 표시문자열 기준(asc, null 은 뒤로)', async () => {
    const page = await queryPage(
      baskets,
      { orderBy: [{ field: 'tag_codes', dir: 'asc' }], size: 100 },
      scope,
      refs,
    );
    // 'Apple'(B6) < 'Apple, Banana'(B1) < 'Cherry'(B2), null(B3·B4·B5)은 뒤로.
    expect(page.items.map(display)).toEqual(['Apple', 'Apple, Banana', 'Cherry', null, null, null]);
  });
});

@Entity('q_cats')
class QCatOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  name!: string;
}

@Entity('q_papers')
class QPaperOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  title!: string;

  // 분류 = q_cats 의 uuid id 를 text 로 담는다(lookup 편집기가 식별자를 저장하는 꼴).
  @Column({ name: 'cat_id', type: 'varchar', nullable: true })
  cat_id!: string | null;
}

describe('query-runner 단일 참조 — 본 컬럼(text)이 참조키(uuid)를 가리킬 때 타입 캐스팅 (TypeORM/Postgres)', () => {
  let dataSource: DataSource;
  let papers: Repository<QPaperOrmEntity>;
  const scope = { domain_id: TENANT };

  // cat_id(varchar) → q_cats.id(uuid) 로 매칭해 q_cats.name 을 cat_id__display 로 띄운다.
  const refs: RefSpec[] = [
    {
      column: 'cat_id',
      kind: 'single',
      refTable: 'q_cats',
      valueField: 'id',
      displayField: 'name',
      displayAlias: 'cat_id__display',
    },
  ];

  let alphaId: string;

  beforeAll(async () => {
    dataSource = new DataSource(buildDataSourceOptions([QCatOrmEntity, QPaperOrmEntity]));
    await dataSource.initialize();
    await dataSource.synchronize(true);
    papers = dataSource.getRepository(QPaperOrmEntity);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  beforeEach(async () => {
    await dataSource.getRepository(QPaperOrmEntity).clear();
    await dataSource.getRepository(QCatOrmEntity).clear();
    const alpha = await dataSource.getRepository(QCatOrmEntity).save({ domain_id: TENANT, name: '알파' });
    alphaId = alpha.id;
    await papers.save([
      { title: 'P1', cat_id: alpha.id, domain_id: TENANT },
      { title: 'P2', cat_id: '00000000-0000-0000-0000-000000000000', domain_id: TENANT },
      { title: 'P3', cat_id: null, domain_id: TENANT },
    ]);
  });

  const display = (row: QPaperOrmEntity): unknown =>
    (row as unknown as Record<string, unknown>).cat_id__display;

  it('uuid 식별자 매칭 — text 컬럼이 담은 uuid 가 표시명으로 인라인된다(타입 충돌 0·미매칭 null)', async () => {
    const page = await queryPage(papers, { orderBy: [{ field: 'title', dir: 'asc' }], size: 100 }, scope, refs);
    // P1=알파(uuid 매칭), P2(없는 uuid)·P3(null)=null 폴백. 원본 식별자 컬럼은 그대로 남는다.
    expect(page.items.map((row) => [row.title, display(row)])).toEqual([
      ['P1', '알파'],
      ['P2', null],
      ['P3', null],
    ]);
    expect(page.items.find((row) => row.title === 'P1')?.cat_id).toBe(alphaId);
  });

  it('표시명 검색 — uuid 참조 컬럼도 표시명 부분일치(ILIKE)로 내려간다', async () => {
    const page = await queryPage(
      papers,
      { where: [{ field: 'cat_id', op: 'ilike', value: '%알%' }], size: 100 },
      scope,
      refs,
    );
    expect(page.items.map((row) => row.title)).toEqual(['P1']);
  });
});
