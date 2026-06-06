import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';

/**
 * menu_details 테이블에 매핑되는 TypeORM 엔티티 — master-detail 화면의 상세(자식) 섹션 메타 1건의 DB 표현.
 *
 * 무엇: 한 SCREEN 메뉴(마스터)에 딸린 자식 그리드 한 개의 정의. 자식 컬럼·버튼은
 *       menu_detail_columns/menu_detail_buttons 가 menu_detail_id 로 매달린다.
 * 운영: 화면 엔진이 menu_id 로 한 화면의 상세 섹션들을 모아 화면 메타(details[])로 서빙한다.
 *       마스터 행 선택 → master_field 값을 search_url 에 바인딩해 자식을 조회한다(연결 동작은 엔진 슬라이스).
 *       (menu_id, name) 유일 — 한 화면 안에서 섹션 이름이 겹치지 않는다.
 */
@Entity('menu_details')
@Index(['menuId'])
@Index(['menuId', 'name'], { unique: true })
export class MenuDetailOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK, 앱 생성). 자식 컬럼·버튼의 menu_detail_id 가 가리키는 값.
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) 비정규 태그 — 부모 menu 가 이미 테넌트 스코프지만, 테넌트 단위 일괄 조회/삭제용으로 보유.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 소속 마스터 화면(menus.id) 참조(모듈 내부 ID 참조, FK 없음).
  @Column({ name: 'menu_id', type: 'uuid' })
  menuId!: string;

  // 섹션 식별 이름(메뉴 내 유일).
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 섹션이 놓이는 표시 영역 식별(레이아웃 안 자리 힌트). null=기본.
  @Column({ name: 'view_section', type: 'varchar', nullable: true })
  viewSection!: string | null;

  // 자식 엔티티 식별 힌트(참조 동형). null=미지정.
  @Column({ name: 'entity_id', type: 'varchar', nullable: true })
  entityId!: string | null;

  // 자식 데이터가 응답 행 객체의 어느 속성에 있는지(중첩 응답 힌트). null=루트.
  @Column({ name: 'data_prop', type: 'varchar', nullable: true })
  dataProp!: string | null;

  // 마스터-디테일 관계 종류(공통코드 ASSOCIATION 바인딩 예정). null=기본.
  @Column({ name: 'association', type: 'varchar', nullable: true })
  association!: string | null;

  // 자식 조회 API URL — 마스터 행의 master_field 값을 :id 등으로 바인딩해 호출. null=조회 없음.
  @Column({ name: 'search_url', type: 'varchar', nullable: true })
  searchUrl!: string | null;

  // 자식 bulk 저장 API URL. null=읽기 전용(자식 편집은 휘발).
  @Column({ name: 'save_url', type: 'varchar', nullable: true })
  saveUrl!: string | null;

  // 마스터 행에서 자식 조회 키로 쓸 필드명. null=기본(idField).
  @Column({ name: 'master_field', type: 'varchar', nullable: true })
  masterField!: string | null;

  // 커스텀 렌더 파일 경로(자식을 기본 그리드가 아닌 커스텀 뷰로 그릴 때). null=기본 그리드.
  @Column({ name: 'custom_view', type: 'varchar', nullable: true })
  customView!: string | null;

  // 행 생성자(향후 users.id ID 참조). 인증 도입 전까지 null — 스키마만 준비한다.
  @Column({ name: 'creator_id', type: 'uuid', nullable: true })
  creatorId!: string | null;

  // 마지막 수정자(향후 users.id ID 참조). 인증 도입 전까지 null — 스키마만 준비한다.
  @Column({ name: 'updater_id', type: 'uuid', nullable: true })
  updaterId!: string | null;
}
