import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../../shared/persistence/bigint-number.transformer';

/**
 * entities 테이블에 매핑되는 TypeORM 엔티티 — 동적 엔티티 정의(머리) 1건의 DB 표현.
 *
 * 무엇: "화면에서 정의한 엔티티" 한 개 — 어떤 PG 테이블을, 어떤 ID 방식으로, 어떤 REST 경로로
 *       굴릴지의 머리 행. 비즈니스 컬럼들은 entity_columns 가 entity_id 로 이 행을 참조한다(FK 없음).
 * 운영: 관리 화면(S3)·시드가 채우고, 부팅 부트스트랩이 전부 읽어 런타임 등록한다. 행 삭제=그 엔티티의
 *       동적 등록·/data 경로 중단(테이블·데이터는 보존 — 졸업 절차). 행이 없으면 /data/:entity=404.
 */
@Entity('entities')
@Index(['domainId', 'name'], { unique: true })
@Index(['domainId', 'tableName'], { unique: true })
export class EntityDefOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK). 앱이 생성해 넣는다(entity_columns.entity_id 가 가리키는 값).
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) ID 참조(FK 없음). 모든 조회·쓰기가 이 값으로 스코프된다.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 엔티티 식별자(테넌트 내 유일) — /data/{name} 경로 세그먼트이자 동적 등록 키.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 실제 PG 테이블 이름(테넌트 내 유일) — DDL·CRUD 가 닿는 물리 대상.
  @Column({ name: 'table_name', type: 'varchar' })
  tableName!: string;

  // 설명(관리 화면 참고용). 없으면 null.
  @Column({ name: 'description', type: 'varchar', nullable: true })
  description!: string | null;

  // 그리드 조회 URL(기본 /data/{name}) — 동기화(S3)가 menus.resource_url 에 넣을 값.
  @Column({ name: 'resource_url', type: 'varchar' })
  resourceUrl!: string;

  // 그리드 저장 URL(기본 /data/{name}/bulk) — 동기화(S3)가 menus.grid_save_url 에 넣을 값.
  @Column({ name: 'save_url', type: 'varchar' })
  saveUrl!: string;

  // 행 식별 컬럼 이름(기본 'id') — 제네릭 단건/bulk 가 이 컬럼으로 행을 찾는다.
  @Column({ name: 'id_field', type: 'varchar', default: 'id' })
  idField!: string;

  // id 생성 방식 — 'uuid'(앱 생성) | 'bigint'(DB 자동증가). ID_TYPE 공통코드와 짝.
  @Column({ name: 'id_type', type: 'varchar', default: 'uuid' })
  idType!: string;

  // 확장 엔티티 이름(참조 동형). 정의만(소비처 없음).
  @Column({ name: 'ext_entity', type: 'varchar', nullable: true })
  extEntity!: string | null;

  // true=제네릭 쓰기 성공 후 platform 메타 캐시 전체 무효화 — 값이 화면 메타에 baked-in 되는
  // 테이블(terminology 등) 편입용. 일반 데이터 엔티티는 false 라 캐시 비용이 없다.
  @Column({ name: 'clear_platform_cache_on_save', type: 'boolean', default: false })
  clearPlatformCacheOnSave!: boolean;

  // 행 생성자(users.id) — 인증(H) 도입 전까지 null 로 둔다(스키마만 준비).
  @Column({ name: 'creator_id', type: 'uuid', nullable: true })
  creatorId!: string | null;

  // 행 최종 수정자(users.id) — 인증(H) 도입 전까지 null 로 둔다.
  @Column({ name: 'updater_id', type: 'uuid', nullable: true })
  updaterId!: string | null;
}
