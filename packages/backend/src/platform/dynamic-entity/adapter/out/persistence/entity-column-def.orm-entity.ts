import { Column, Entity, Index } from 'typeorm';
import { StandardOrmEntity } from '../../../../../shared/persistence/standard-orm-entity';

/**
 * entity_columns 테이블에 매핑되는 TypeORM 엔티티 — 동적 엔티티의 비즈니스 컬럼 정의 1건.
 *
 * 무엇: 사용자가 화면에서 정의하는 컬럼 한 개(이름·값 종류·길이·NULL 여부·unique 묶음). 표준
 *       컬럼(id·domain_id·시각·감사)은 여기 안 적는다 — 엔진이 자동 합성한다(같은 이름은 거부됨).
 * 운영: DDL 게이트가 이 정의로 테이블을 만들고/진화시키며, 제네릭 REST 의 검색·정렬·역직렬화
 *       화이트리스트가 이 행들에서 파생된다. 행 추가=컬럼 추가 계획(가산적 — apply 즉시 반영).
 */
@Entity('entity_columns')
@Index(['entityId', 'name'], { unique: true })
@Index(['entityId', 'rank'])
export class EntityColumnDefOrmEntity extends StandardOrmEntity {
  // 소속 엔티티(entities.id) 참조(모듈 내부 id 참조, FK 없음).
  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  // 컬럼 이름 — DB 컬럼명이자 와이어 키(엔진이 변환하지 않는다).
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 설명(관리 화면 참고용). 없으면 null.
  @Column({ name: 'description', type: 'varchar', nullable: true })
  description!: string | null;

  // 값 종류(ENTITY_FIELD_TYPE 공통코드) — PG 타입·역직렬화·검색 연산자 파생의 권위.
  @Column({ name: 'col_type', type: 'varchar' })
  colType!: string;

  // varchar 길이(string 일 때만 의미·null=기본 255).
  @Column({ name: 'col_size', type: 'int', nullable: true })
  colSize!: number | null;

  // NULL 허용 여부(기본 허용).
  @Column({ name: 'nullable', type: 'boolean', default: true })
  nullable!: boolean;

  // 표시용 PK 플래그 — id_field 와 별개로 "키 컬럼"임을 화면에 드러내는 용도.
  @Column({ name: 'pk', type: 'boolean', default: false })
  pk!: boolean;

  // 정의/그리드 순서(작을수록 앞).
  @Column({ name: 'rank', type: 'int', default: 0 })
  rank!: number;

  // 같은 값끼리 복합 unique 를 구성(null=유니크 없음).
  @Column({ name: 'uniq_rank', type: 'int', nullable: true })
  uniqRank!: number | null;

  // 용어 키(null 허용) — 동기화(S3) 시 menu_columns.term 으로 전달된다.
  @Column({ name: 'term', type: 'varchar', nullable: true })
  term!: string | null;

  // 참조 대상 엔티티명(dynamic-entity 레지스트리 name) — 이 컬럼 값이 그 엔티티를 가리킨다. null=참조 아님.
  @Column({ name: 'ref_entity', type: 'varchar', nullable: true })
  refEntity!: string | null;

  // 참조측 매칭 컬럼(PK 아닐 수 있는 unique 키) — 이 컬럼 값 = 본 컬럼 값으로 조인한다.
  @Column({ name: 'ref_value_field', type: 'varchar', nullable: true })
  refValueField!: string | null;

  // 참조측 표시 컬럼 — 화면에 띄울 사람이 읽는 값. 조회가 원본값 대신(곁들여) 이 값을 싣는다.
  @Column({ name: 'ref_display_field', type: 'varchar', nullable: true })
  refDisplayField!: string | null;
}
