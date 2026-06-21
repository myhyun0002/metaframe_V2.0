import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Column, Entity, Index, PrimaryGeneratedColumn, Repository } from 'typeorm';
import { ExposedQueryRegistry, bigintNumberTransformer, on, queryFor } from '@metaframe/backend';

/**
 * 데모 노출 쿼리 표본(도메인 색 0) — 두 중립 정적 엔티티(sample_order↔sample_customer)를 join 해
 * GET /query/sample_orders 로 표준 그리드에 내보내는 살아있는 표본.
 *
 * 역할: 소비 서비스(L2)가 자기 엔티티 join 을 ExposedQueryRegistry 에 register 하는 배선의 레퍼런스다 —
 *       쿼리 *구조*(조인·ON·select)는 타입드 빌더로 코드에 고정하고, 검색·정렬·페이징만 런타임 입력이다.
 * 운영: 부팅 시 등록기(OnModuleInit)가 두 repo 와 레지스트리를 주입받아 쿼리를 붙인다. 두 테이블은
 *       forFeature + synchronize 로 생기고, 시드가 표본 행을 채운다(멱등). 프레임워크 수정 0.
 */

/** 고객 참조 테이블(중립) — 주문의 customer_code 가 가리키는 표시명(name). 테넌트별 code unique. */
@Entity('sample_customer')
@Index(['domain_id', 'code'], { unique: true })
export class SampleCustomerOrmEntity {
  // 대리 PK(bigint 시퀀스). 행 식별용 — 화면엔 표시하지 않는다.
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  // 테넌트 스코프 — 같은 도메인 행만 join·조회된다.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  // 고객 코드 — 주문 customer_code 의 조인 키(테넌트 내 unique).
  @Column({ type: 'varchar' })
  code!: string;

  // 고객 표시명 — 주문 그리드에 customer_name 별칭으로 인라인된다.
  @Column({ type: 'varchar' })
  name!: string;
}

/** 주문 본 테이블(중립) — customer_code 로 고객을 참조한다. */
@Entity('sample_order')
export class SampleOrderOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domain_id!: number;

  // 주문 제목 — 검색·정렬 표본 컬럼.
  @Column({ type: 'varchar' })
  title!: string;

  // 고객 코드 — sample_customer.code 와 join 하는 참조 키(무매칭이면 표시명 null).
  @Column({ name: 'customer_code', type: 'varchar', nullable: true })
  customer_code!: string | null;

  // 금액 — 숫자 정렬 표본 컬럼.
  @Column({ type: 'int' })
  amount!: number;
}

/** 데모 노출 쿼리 ORM 엔티티 — app.module 의 forFeature 등록용(메인 DataSource 합류). */
export const DEMO_QUERY_ENTITIES = [SampleOrderOrmEntity, SampleCustomerOrmEntity];

/**
 * 데모 노출 쿼리 등록기 — 부팅 시 sample_order↔sample_customer left join 을 'sample_orders' 로 등록한다.
 * 구조는 타입드 빌더로 고정(customer_code=code·표시명 customer_name 별칭), 검색·정렬은 columns 화이트리스트.
 */
@Injectable()
export class DemoQueryRegistrar implements OnModuleInit {
  constructor(
    private readonly registry: ExposedQueryRegistry,
    @InjectRepository(SampleOrderOrmEntity) private readonly orders: Repository<SampleOrderOrmEntity>,
    @InjectRepository(SampleCustomerOrmEntity)
    private readonly customers: Repository<SampleCustomerOrmEntity>,
  ) {}

  onModuleInit(): void {
    this.registry.register({
      name: 'sample_orders',
      // customer_code = code 로 left join, 고객 표시명(name)을 customer_name 별칭으로 인라인한다.
      factory: (scope) =>
        queryFor(this.orders, scope)
          .join(this.customers, (order, customer) => on(order.customer_code, customer.code), {
            as: 'b',
            type: 'left',
          })
          .select((_order, customer) => ({ customer_name: customer.name })),
      // 노출 컬럼 = 검색/정렬 화이트리스트이자 alias/field 매핑. 본 테이블=alias 'e', 조인=alias 'b'.
      columns: [
        { key: 'title', alias: 'e', field: 'title', filterable: true, sortable: true },
        { key: 'customer_code', alias: 'e', field: 'customer_code', sortable: true },
        { key: 'amount', alias: 'e', field: 'amount', sortable: true },
        { key: 'customer_name', alias: 'b', field: 'name', filterable: true, sortable: true },
      ],
    });
  }
}
