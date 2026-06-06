import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';

/**
 * menu_buttons 테이블에 매핑되는 TypeORM 엔티티 — 화면 액션 버튼 메타 1건의 DB 표현.
 *
 * 무엇: 한 SCREEN 메뉴에 딸린 액션 버튼 하나의 정의(행추가·삭제·저장·내보내기·새로고침 등).
 * 운영: 화면 엔진이 menu_id 로 한 화면의 버튼들을 모아 읽어 그리드 묶음 4분면(position)에 그린다.
 *       action 키가 프론트 액션 핸들러에 매핑되고, name 이 용어 키(button.{name})로 표시 문구를 가른다.
 *       (menu_id, name) 이 유일 — 한 화면 안에서 버튼 이름이 겹치지 않는다.
 */
@Entity('menu_buttons')
@Index(['menuId'])
@Index(['menuId', 'name'], { unique: true })
export class MenuButtonOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK, 앱 생성).
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) 비정규 태그 — 부모 menu 가 이미 테넌트 스코프지만, 테넌트 단위 일괄 조회/삭제용으로 보유.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 소속 화면(menus.id) 참조(모듈 내부).
  @Column({ name: 'menu_id', type: 'uuid' })
  menuId!: string;

  // 안정적 식별 이름(메뉴 내 유일) — 용어 키 button.{name} 의 뒷부분. 표시 문구는 여기 없고 용어로 해석한다.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 명시 용어 키(예 'button.save') — 표시 문구를 이 키로 해석한다. null=관례 키 button.{name} 파생.
  // 여러 버튼이 한 문구를 공유하거나 name 과 다른 키를 쓸 때 명시한다(컬럼 term 과 동형).
  @Column({ name: 'term', type: 'varchar', nullable: true })
  term!: string | null;

  // 같은 위치(분면) 안에서의 표시 순서(작을수록 왼쪽).
  @Column({ name: 'rank', type: 'int', default: 0 })
  rank!: number;

  // lucide 아이콘 키. 없으면 null.
  @Column({ name: 'icon', type: 'varchar', nullable: true })
  icon!: string | null;

  // 동작 키 — 목록은 코드그룹 BUTTON_ACTION(DB)·실제 동작은 프론트 핸들러 레지스트리 매핑.
  @Column({ name: 'action', type: 'varchar' })
  action!: string;

  // 놓이는 4분면 위치('top-left'|'top-right'|'bottom-left'|'bottom-right' — 코드그룹 BUTTON_POSITION).
  @Column({ name: 'position', type: 'varchar' })
  position!: string;

  // 시각 스타일 키(코드그룹 BUTTON_STYLE — primary·default·danger). 기본 'default'.
  @Column({ name: 'style', type: 'varchar', default: 'default' })
  style!: string;

  // 버튼 단위 권한 코드(정의만). null=무제한.
  @Column({ name: 'auth', type: 'varchar', nullable: true })
  auth!: string | null;
}
