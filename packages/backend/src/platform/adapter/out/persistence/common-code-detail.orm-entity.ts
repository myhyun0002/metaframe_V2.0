import { Column, Entity, Index } from 'typeorm';
import { StandardOrmEntity } from '../../../../shared/persistence/standard-orm-entity';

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
export class CommonCodeDetailOrmEntity extends StandardOrmEntity {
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
}
