import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../../shared/persistence/bigint-number.transformer';

/**
 * entity_children 테이블에 매핑되는 TypeORM 엔티티 — 동적 엔티티 master-detail 관계 정의 1건.
 *
 * 무엇: 부모 엔티티↔자식 엔티티의 관계(데이터 prop 이름·논리 FK 컬럼·관계 종류·삭제 전략).
 *       ref_fields 는 DB FK 제약이 아니라 ID 참조용 논리 컬럼명이다(ARCHITECTURE — FK 금지).
 * 운영: 정의만(골격) — 소비(자식 조회 포함·bulk cascade·detail 동기화)는 첫 동적 master-detail
 *       수요 때 붙인다. 그때까지 이 테이블이 비어 있어도 엔진 동작에 영향이 없다.
 */
@Entity('entity_children')
@Index(['entityId', 'name'], { unique: true })
export class EntityChildDefOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK). 앱이 생성해 넣는다.
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) 비정규 태그.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 부모 엔티티(entities.id) 참조(FK 없음).
  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  // 자식 엔티티(entities.id) 참조(FK 없음).
  @Column({ name: 'child_entity_id', type: 'uuid' })
  childEntityId!: string;

  // 자식 데이터를 담을 prop 이름(응답의 중첩 키).
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 자식 쪽의 논리 FK 컬럼명 — ID 참조용(DB FK 제약 아님).
  @Column({ name: 'ref_fields', type: 'varchar', nullable: true })
  refFields!: string | null;

  // 관계 종류('1:N'|'1:1') — ASSOCIATION 공통코드(소비 시점에 시드).
  @Column({ name: 'association', type: 'varchar', nullable: true })
  association!: string | null;

  // 부모 삭제 시 자식 처리 전략 — 공통코드(소비 시점에 시드).
  @Column({ name: 'delete_strategy', type: 'varchar', nullable: true })
  deleteStrategy!: string | null;

  // 행 생성자(users.id) — 인증(H) 도입 전까지 null 로 둔다(스키마만 준비).
  @Column({ name: 'creator_id', type: 'uuid', nullable: true })
  creatorId!: string | null;

  // 행 최종 수정자(users.id) — 인증(H) 도입 전까지 null 로 둔다.
  @Column({ name: 'updater_id', type: 'uuid', nullable: true })
  updaterId!: string | null;
}
