import { AddressInfo } from 'net';
import { Column, DataSource, Entity, Index, PrimaryGeneratedColumn, Repository } from 'typeorm';
import { INestApplication, Injectable, Module, OnModuleInit } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { TENANT_CONTEXT, TenantContext } from '../../shared/tenant/tenant-context';
import { DEFAULT_DOMAIN_NAME } from '../adapter/out/tenant/static-tenant-context';
import { buildPlatformDataSourceOptions } from '../adapter/out/persistence/typeorm.options';
import { bigintNumberTransformer } from '../../shared/persistence/bigint-number.transformer';
import { on, queryFor } from '../../shared/query/query-builder';
import { QueryExposureModule } from './adapter/query-exposure.module';
import { ExposedQueryRegistry } from './exposed-query-registry';

/**
 * 쿼리 노출 층 통합 테스트 — 실제 Postgres('_test' DB)에서 등록된 두 도메인 중립 엔티티(q_order↔q_customer)
 * join 을 GET /query/:name 으로 노출하고, join 결과 페이지·검색(본/조인 컬럼)·정렬·페이징·미등록 404·
 * 디스크립터 밖 컬럼 거부·테넌트 격리를 전수 증명한다(死 메타 0). 본 컬럼 customer_code 가 참조측 code 를
 * 가리키고 select 별칭 customer_label 로 표시명을 인라인한다.
 */

const TENANT = 1;
const OTHER_TENANT = 2;

@Entity('q_customer')
@Index(['domain_id', 'code'], { unique: true })
class QxCustomerOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  code!: string;

  @Column({ type: 'varchar' })
  label!: string;
}

@Entity('q_order')
class QxOrderOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ name: 'customer_code', type: 'varchar', nullable: true })
  customer_code!: string | null;

  @Column({ type: 'int' })
  amount!: number;
}

/** 테스트 노출 쿼리 등록기 — 부팅 시 q_order↔q_customer join 을 ExposedQueryRegistry 에 붙인다(소비측 배선 표본). */
@Injectable()
class TestQueryRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: ExposedQueryRegistry,
    @InjectRepository(QxOrderOrmEntity) private readonly orders: Repository<QxOrderOrmEntity>,
    @InjectRepository(QxCustomerOrmEntity) private readonly customers: Repository<QxCustomerOrmEntity>,
  ) {}

  onModuleInit(): void {
    this.registry.register({
      name: 'q_orders',
      // customer_code = code 로 left join, 표시명(label)을 customer_label 별칭으로 인라인한다.
      factory: (scope) =>
        queryFor(this.orders, scope)
          .join(this.customers, (o, c) => on(o.customer_code, c.code), { as: 'b', type: 'left' })
          .select((_o, c) => ({ customer_label: c.label })),
      columns: [
        { key: 'name', alias: 'e', field: 'name', filterable: true, sortable: true },
        { key: 'amount', alias: 'e', field: 'amount', filterable: true, sortable: true, op: 'gte', value: 'number' },
        { key: 'customer_label', alias: 'b', field: 'label', filterable: true, sortable: true },
      ],
    });
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([QxOrderOrmEntity, QxCustomerOrmEntity]), QueryExposureModule],
  providers: [TestQueryRegistrar],
})
class TestQueryModule {}

describe('쿼리 노출 층 통합 (GET /query/:name — join·검색·정렬·페이징·404·격리)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let tenant: TenantContext;
  let baseUrl: string;
  let orders: Repository<QxOrderOrmEntity>;
  let customers: Repository<QxCustomerOrmEntity>;

  /** GET /query/:name?<params> — {items,total}(또는 status) 를 돌려준다. */
  async function getQuery(
    name: string,
    params: Record<string, string> = {},
  ): Promise<{ status: number; body: { items: Record<string, unknown>[]; total: number } }> {
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${baseUrl}/query/${name}${qs ? `?${qs}` : ''}`);
    const body = res.ok ? await res.json() : { items: [], total: 0 };
    return { status: res.status, body };
  }

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        QueryExposureModule,
        TestQueryModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    await app.listen(0);
    baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;

    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );
    orders = dataSource.getRepository(QxOrderOrmEntity);
    customers = dataSource.getRepository(QxCustomerOrmEntity);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await orders.clear();
    await customers.clear();
    // 참조 — 같은 테넌트 code A/B + 다른 테넌트 code A(격리 확인용).
    await customers.save([
      { code: 'A', label: '갑상사', domain_id: TENANT },
      { code: 'B', label: '을상사', domain_id: TENANT },
      { code: 'A', label: '타도메인상사', domain_id: OTHER_TENANT },
    ]);
    // 본 — 매칭/무매칭/null 키 + 다른 테넌트 1건.
    await orders.save([
      { name: '주문1', customer_code: 'A', amount: 100, domain_id: TENANT },
      { name: '주문2', customer_code: 'B', amount: 200, domain_id: TENANT },
      { name: '주문3', customer_code: 'Z', amount: 50, domain_id: TENANT }, // 무매칭 code
      { name: '주문4', customer_code: null, amount: 10, domain_id: TENANT }, // null 키
      { name: '타주문', customer_code: 'A', amount: 999, domain_id: OTHER_TENANT }, // 다른 테넌트
    ]);
  });

  it('join 결과 페이지 — 본 테넌트 행만·표시명(customer_label) 인라인·무매칭 null', async () => {
    const { status, body } = await getQuery('q_orders', { sort: 'name', dir: 'asc' });
    expect(status).toBe(200);
    // 타주문(다른 테넌트) 제외 → 4건.
    expect(body.total).toBe(4);
    const byName = Object.fromEntries(body.items.map((r) => [r.name, r]));
    expect(byName['주문1'].customer_label).toBe('갑상사');
    expect(byName['주문2'].customer_label).toBe('을상사');
    expect(byName['주문3'].customer_label).toBeNull(); // 무매칭
    expect(byName['주문4'].customer_label).toBeNull(); // null 키
  });

  it('검색(본 컬럼 name contains)', async () => {
    const { body } = await getQuery('q_orders', { name: '주문1' });
    expect(body.total).toBe(1);
    expect(body.items[0].name).toBe('주문1');
  });

  it('검색(조인 컬럼 customer_label contains) — b.label 로 필터', async () => {
    const { body } = await getQuery('q_orders', { customer_label: '을상사' });
    expect(body.total).toBe(1);
    expect(body.items[0].name).toBe('주문2');
  });

  it('검색(숫자 amount gte)', async () => {
    const { body } = await getQuery('q_orders', { amount: '100' });
    // amount>=100 → 주문1(100)·주문2(200). 주문3(50)·주문4(10) 제외.
    expect(body.total).toBe(2);
    expect(body.items.map((r) => r.name).sort()).toEqual(['주문1', '주문2']);
  });

  it('정렬(조인 컬럼 customer_label desc)', async () => {
    const { body } = await getQuery('q_orders', { sort: 'customer_label', dir: 'desc' });
    // 매칭 표시명만 보면 desc 정렬(을상사 > 갑상사) — 무매칭 null 은 PG 기본(DESC=NULLS FIRST)으로 섞인다.
    const labels = body.items.map((r) => r.customer_label).filter((v) => v !== null);
    expect(labels).toEqual(['을상사', '갑상사']);
  });

  it('페이징 — size 만큼만·total 은 전체', async () => {
    const { body } = await getQuery('q_orders', { sort: 'name', dir: 'asc', page: '1', size: '2' });
    expect(body.total).toBe(4);
    expect(body.items).toHaveLength(2);
    expect(body.items.map((r) => r.name)).toEqual(['주문1', '주문2']);
  });

  it('미등록 쿼리 이름 → 404 안내', async () => {
    const res = await fetch(`${baseUrl}/query/없는쿼리`);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(String(body.message)).toContain('registerExposedQuery');
  });

  it('디스크립터 밖 컬럼 검색은 무시된다(임의 컬럼 차단)', async () => {
    // domain_id·id 는 디스크립터에 없음 — 필터로 만들어지지 않아 전체가 그대로 나온다.
    const { body } = await getQuery('q_orders', { domain_id: '2', id: '1' });
    expect(body.total).toBe(4);
  });

  it('디스크립터 밖 컬럼 정렬은 기본 정렬(첫 sortable=name)로 떨어진다', async () => {
    const { body } = await getQuery('q_orders', { sort: 'domain_id' });
    // domain_id 정렬은 거부되고 기본 정렬(첫 sortable=name asc)로 떨어진다 — 첫 행은 name 사전순 최소.
    expect(body.items[0].name).toBe('주문1');
  });

  it('테넌트 격리 — 다른 도메인 주문·참조는 매칭되지 않는다', async () => {
    const { body } = await getQuery('q_orders');
    const names = body.items.map((r) => r.name);
    expect(names).not.toContain('타주문');
    // 같은 code 'A' 라도 OTHER_TENANT 의 '타도메인상사' 표시명은 절대 인라인되지 않는다.
    const labels = body.items.map((r) => r.customer_label);
    expect(labels).not.toContain('타도메인상사');
  });
});
