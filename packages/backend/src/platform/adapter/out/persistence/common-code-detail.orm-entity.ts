import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';

/**
 * common_code_details 테이블에 매핑되는 TypeORM 엔티티 — 공통코드 코드값(디테일) 1건의 DB 표현.
 *
 * 무엇: 한 그룹(common_codes)에 딸린 선택지 한 줄. name=저장되는 코드값, description=사람이 보는 표시명.
 * 운영: 드롭다운 선택지·code-combo 양방향 변환(코드값↔표시명)의 원천이다. rank 오름차순으로 나열되고,
 *       그룹 내 코드값(name)은 유일하다. 행 삭제=코드 폐기(사용여부 플래그 없음 — 미매칭 값은 원시값 렌더).
 */
@Entity('common_code_details')
@Index(['parentId', 'name'], { unique: true })
@Index(['parentId', 'rank'])
export class CommonCodeDetailOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK). 앱이 생성해 넣는다.
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) 비정규 태그 — 부모 그룹이 이미 테넌트 스코프지만, 테넌트 단위 일괄 조회/삭제용으로 보유.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 소속 그룹(common_codes.id) 참조(모듈 내부 id 참조, FK 없음).
  @Column({ name: 'parent_id', type: 'uuid' })
  parentId!: string;

  // 코드값 — DB 에 저장되는 값의 문자열 표현(정수 상태값도 '10' 처럼 문자열로 보관). 그룹 내 유일.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 표시명 — 드롭다운·셀에 렌더되는 라벨.
  @Column({ name: 'description', type: 'varchar' })
  description!: string;

  // 드롭다운 나열 순서(작을수록 위).
  @Column({ name: 'rank', type: 'int', default: 0 })
  rank!: number;

  // 코드 부가 속성 1~5(참조 동형 여분 컬럼). 정의만(소비처 없음).
  @Column({ name: 'data_1', type: 'varchar', nullable: true })
  data1!: string | null;
  @Column({ name: 'data_2', type: 'varchar', nullable: true })
  data2!: string | null;
  @Column({ name: 'data_3', type: 'varchar', nullable: true })
  data3!: string | null;
  @Column({ name: 'data_4', type: 'varchar', nullable: true })
  data4!: string | null;
  @Column({ name: 'data_5', type: 'varchar', nullable: true })
  data5!: string | null;

  // 행 생성자(users.id) — 인증(H) 도입 전까지 null 로 둔다(스키마만 준비).
  @Column({ name: 'creator_id', type: 'uuid', nullable: true })
  creatorId!: string | null;

  // 행 최종 수정자(users.id) — 인증(H) 도입 전까지 null 로 둔다.
  @Column({ name: 'updater_id', type: 'uuid', nullable: true })
  updaterId!: string | null;
}
