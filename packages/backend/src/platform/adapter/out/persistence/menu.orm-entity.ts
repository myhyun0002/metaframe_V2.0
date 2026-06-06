import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';

/**
 * menus 테이블에 매핑되는 TypeORM 엔티티 — 메뉴/화면 메타 1건의 DB 표현.
 *
 * 무엇: 어드민 플랫폼의 메뉴 트리·화면 정의를 담는 행. 순수 도메인 Menu 와 분리된 영속 모델.
 * 운영: 관리 UI(빌더)가 CRUD 로 채우고, 셸·화면 엔진이 읽는다. id 는 앱이 uuid 로 생성해 넣는다
 *       (DB uuid 확장에 의존하지 않음). name·path 는 테넌트(domain_id) 안에서 유일 —
 *       같은 테넌트에 같은 라우트 메뉴가 둘일 수 없다.
 */
@Entity('menus')
@Index(['domainId', 'name'], { unique: true })
@Index(['domainId', 'path'], { unique: true })
@Index(['category', 'menuType', 'rank'])
export class MenuOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK). 앱이 생성해 넣는다(자식의 parent_id 가 가리키는 값).
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) ID 참조(FK 없음). 모든 조회·쓰기가 이 값으로 스코프된다.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 안정적 식별 이름(테넌트 내 유일) — 용어 레지스트리 키 menu.{name} 의 뒷부분. 표시 라벨은 용어로 해석한다.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 설명(관리 UI 툴팁). 없으면 null.
  @Column({ name: 'description', type: 'varchar', nullable: true })
  description!: string | null;

  // 상위 메뉴 id(중첩 트리). null=루트. 같은 모듈 내부 참조라 FK 없이 id 로만 잇는다.
  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId!: string | null;

  // 형제 내 정렬 순서(작을수록 위).
  @Column({ name: 'rank', type: 'int', default: 0 })
  rank!: number;

  // 메뉴 종류 — 'MENU'(그룹) | 'SCREEN'(화면). 문자열로 보관.
  @Column({ name: 'menu_type', type: 'varchar' })
  menuType!: string;

  // 메뉴 분류 묶음(참조 동형). 정의만(소비처 없음).
  @Column({ name: 'category', type: 'varchar', nullable: true })
  category!: string | null;

  // lucide 아이콘 키. 없으면 null.
  @Column({ name: 'icon', type: 'varchar', nullable: true })
  icon!: string | null;

  // Next 라우트 문자열 — 네비 링크이자 화면 엔진 조회 키(테넌트 내 유일).
  @Column({ name: 'path', type: 'varchar' })
  path!: string;

  // 렌더러 키(SCREEN). 프론트 템플릿 레지스트리 매핑(지금 'grid'). 그룹이면 null.
  @Column({ name: 'template', type: 'varchar', nullable: true })
  template!: string | null;

  // 리스트 계약 API URL(SCREEN+grid). 엔진이 q/sort/dir/page/size 로 호출.
  @Column({ name: 'resource_url', type: 'varchar', nullable: true })
  resourceUrl!: string | null;

  // bulk 저장 API URL(쓰기 화면). 읽기 전용이면 null.
  @Column({ name: 'grid_save_url', type: 'varchar', nullable: true })
  gridSaveUrl!: string | null;

  // 행 식별 필드명(그리드 행 키). 기본 'id'.
  @Column({ name: 'id_field', type: 'varchar', default: 'id' })
  idField!: string;

  // 기본 페이지 크기. 기본 20.
  @Column({ name: 'page_size', type: 'int', default: 20 })
  pageSize!: number;

  // 그리드 좌측 틀고정 컬럼 수(엑셀 틀고정). N 이면 좌측 N열이 가로 스크롤에 고정된다. null=고정 없음.
  @Column({ name: 'fixed_columns', type: 'int', nullable: true })
  fixedColumns!: number | null;

  // master-detail 배치 키(공통코드 VIEW_LAYOUT 코드값 — 'left-right'·'top-bottom'). null=상세 없음/기본.
  @Column({ name: 'detail_layout', type: 'varchar', nullable: true })
  detailLayout!: string | null;

  // 접근 허용 role 목록(jsonb). 강제는 인증(H) 때 — 지금은 정의만. null=무제한.
  @Column({ name: 'authority', type: 'jsonb', nullable: true })
  authority!: string[] | null;

  // 메뉴 노출 여부. false=네비에서 숨김(라우트는 살아 있음). 기본 true.
  @Column({ name: 'visible', type: 'boolean', default: true })
  visible!: boolean;

  // 행 생성자(향후 users.id ID 참조). 인증 도입 전까지 null — 스키마만 준비한다.
  @Column({ name: 'creator_id', type: 'uuid', nullable: true })
  creatorId!: string | null;

  // 마지막 수정자(향후 users.id ID 참조). 인증 도입 전까지 null — 스키마만 준비한다.
  @Column({ name: 'updater_id', type: 'uuid', nullable: true })
  updaterId!: string | null;
}
