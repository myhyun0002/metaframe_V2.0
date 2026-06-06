import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';

/**
 * common_codes 테이블에 매핑되는 TypeORM 엔티티 — 공통코드 그룹(마스터) 1건의 DB 표현.
 *
 * 무엇: 선택지(enum·상태값) 묶음의 머리 행. 예: 'ALIGNMENT'(셀 정렬), 'GRID_COLUMN_EDITOR'(편집기 종류).
 *       실제 코드값들은 common_code_details 가 parent_id 로 이 행을 ID 참조한다(FK 없음).
 * 운영: 시드·관리 화면이 채우고, 화면 메타 조립과 빌더 드롭다운이 그룹명(name)으로 코드값을 읽는다.
 *       그룹이 비면 그 그룹을 쓰는 드롭다운 선택지가 비는 것 — 코드 수정 없이 행 추가로 복구된다.
 */
@Entity('common_codes')
@Index(['domainId', 'name'], { unique: true })
export class CommonCodeOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK). 앱이 생성해 넣는다(자식 common_code_details.parent_id 가 가리키는 값).
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) ID 참조(FK 없음). 모든 조회·쓰기가 이 값으로 스코프된다.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 그룹 코드(테넌트 내 유일) — 캐시 키와 컬럼 메타 ref_name 이 이 이름으로 그룹을 가리킨다.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 그룹 설명(관리 화면 참고용). 없으면 null.
  @Column({ name: 'description', type: 'varchar', nullable: true })
  description!: string | null;

  // 그룹 분류 묶음(관리 화면에서 그룹을 갈래로 모아 보는 용도). 없으면 null.
  @Column({ name: 'bundle', type: 'varchar', nullable: true })
  bundle!: string | null;

  // 행 생성자(users.id) — 인증(H) 도입 전까지 null 로 둔다(스키마만 준비).
  @Column({ name: 'creator_id', type: 'uuid', nullable: true })
  creatorId!: string | null;

  // 행 최종 수정자(users.id) — 인증(H) 도입 전까지 null 로 둔다.
  @Column({ name: 'updater_id', type: 'uuid', nullable: true })
  updaterId!: string | null;
}
