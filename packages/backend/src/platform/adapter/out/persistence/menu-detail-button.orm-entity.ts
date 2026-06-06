import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';

/**
 * menu_detail_buttons 테이블에 매핑되는 TypeORM 엔티티 — master-detail 자식 그리드 버튼 메타 1건의 DB 표현.
 *
 * 무엇: 상세 섹션(menu_details)에 딸린 액션 버튼 하나의 정의. 마스터 버튼(menu_buttons)과 동형
 *       (동작·4분면 위치·순서)에 참조 동형의 logic 만 더 가진다.
 * 운영: 화면 엔진이 상세 섹션의 버튼들을 화면 메타(details[].buttons)로 서빙해 자식 그리드 묶음의
 *       4분면(position)에 그린다. name 이 용어 키(button.{name})로 표시 문구를 가른다.
 *       (menu_detail_id, name) 유일.
 */
@Entity('menu_detail_buttons')
@Index(['menuDetailId'])
@Index(['menuDetailId', 'name'], { unique: true })
export class MenuDetailButtonOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK, 앱 생성).
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) 비정규 태그 — 테넌트 단위 일괄 조회/삭제용.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 소속 상세 섹션(menu_details.id) 참조(모듈 내부 ID 참조, FK 없음).
  @Column({ name: 'menu_detail_id', type: 'uuid' })
  menuDetailId!: string;

  // 섹션 내 안정적 식별 이름 — 용어 키 button.{name} 의 뒷부분. 표시 문구는 용어로 해석한다.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 명시 용어 키(예 'button.save') — 표시 문구를 이 키로 해석한다. null=관례 키 button.{name} 파생(마스터 버튼 동형).
  @Column({ name: 'term', type: 'varchar', nullable: true })
  term!: string | null;

  // 같은 위치(분면) 안에서의 표시 순서(작을수록 왼쪽).
  @Column({ name: 'rank', type: 'int', default: 0 })
  rank!: number;

  // lucide 아이콘 키. 없으면 null.
  @Column({ name: 'icon', type: 'varchar', nullable: true })
  icon!: string | null;

  // 동작 키 — 목록은 코드그룹 BUTTON_ACTION(DB)·실제 동작은 마스터와 같은 프론트 핸들러 레지스트리 매핑.
  @Column({ name: 'action', type: 'varchar' })
  action!: string;

  // 놓이는 4분면 위치('top-left'|'top-right'|'bottom-left'|'bottom-right' — 코드그룹 BUTTON_POSITION).
  @Column({ name: 'position', type: 'varchar' })
  position!: string;

  // 시각 스타일 키(코드그룹 BUTTON_STYLE — primary·default·danger). 기본 'default'.
  @Column({ name: 'style', type: 'varchar', default: 'default' })
  style!: string;

  // 커스텀 동작 정의(스크립트/핸들러 키 — 참조 동형, 소비처는 엔진 확장에서). null=없음.
  @Column({ name: 'logic', type: 'text', nullable: true })
  logic!: string | null;
}
