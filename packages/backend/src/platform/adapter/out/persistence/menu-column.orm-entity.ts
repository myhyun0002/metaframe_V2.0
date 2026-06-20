import { Column, Entity, Index } from 'typeorm';
import { StandardOrmEntity } from '../../../../shared/persistence/standard-orm-entity';

/**
 * menu_columns 테이블에 매핑되는 TypeORM 엔티티 — 화면 컬럼 메타 1건의 DB 표현.
 *
 * 무엇: 한 SCREEN 메뉴에 딸린 그리드 컬럼 한 열의 정의(셀 렌더·검색·정렬·폼·룩업 바인딩).
 * 운영: 화면 엔진이 menu_id 로 한 화면의 컬럼들을 모아 읽어 ColumnDef 를 만든다. 그리드/검색/정렬/바인딩(ref_*)
 *       필드는 지금 쓰이고, "정의만(소비처 없음)" 표기 컬럼은 참조 스키마 정합으로 자리만 잡아 둔 것이라
 *       빌더에 노출하지 않는다(소비가 생길 때 노출).
 */
@Entity('menu_columns')
@Index(['menuId'])
@Index(['menuId', 'rank'])
@Index(['menuId', 'name'], { unique: true })
export class MenuColumnOrmEntity extends StandardOrmEntity {
  // 소속 화면(menus.id) 참조(모듈 내부 id 참조, FK 없음).
  @Column({ name: 'menu_id', type: 'uuid' })
  menuId!: string;

  // 데이터 필드명(응답 객체 키). 헤더 라벨은 여기 없고 용어로 해석한다. 메뉴 내 유일.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 명시 용어 키(예 'label.price') — 헤더 라벨을 이 키로 해석한다. null=관례 키 label.{name} 파생.
  // 여러 컬럼이 한 라벨을 공유하거나 name 과 다른 키를 쓸 때 명시한다.
  @Column({ name: 'term', type: 'varchar', nullable: true })
  term!: string | null;

  // 컬럼 설명(관리 화면 참고용). 정의만(소비처 없음).
  @Column({ name: 'description', type: 'varchar', nullable: true })
  description!: string | null;

  // 컬럼 정의 순서(빌더 마스터 탭 정렬 기준 예정). 정의만(소비처 없음).
  @Column({ name: 'rank', type: 'int', default: 0 })
  rank!: number;

  // 값의 논리 타입('string'|'number'|'boolean'|'date'|'datetime'). 기본 'string'.
  @Column({ name: 'col_type', type: 'varchar', default: 'string' })
  colType!: string;

  // DB 컬럼 크기 힌트(문자열 길이 등). 정의만(소비처 없음).
  @Column({ name: 'col_size', type: 'int', nullable: true })
  colSize!: number | null;

  // 값 비움 허용 여부. 정의만(소비처 없음).
  @Column({ name: 'nullable', type: 'boolean', default: true })
  nullable!: boolean;

  // 계산(파생) 필드 여부.
  @Column({ name: 'virtual_field', type: 'boolean', default: false })
  virtualField!: boolean;

  // 저장 시 무시 여부 — 저장 payload 제외의 단독 권위(편집 가능 여부는 grid_editor 가 따로 정한다).
  @Column({ name: 'ignore_on_save', type: 'boolean', default: false })
  ignoreOnSave!: boolean;

  // 원본 행 객체 밖의 확장 필드 경로 힌트. 정의만(소비처 없음).
  @Column({ name: 'ext_field', type: 'varchar', nullable: true })
  extField!: string | null;

  // --- 그리드 ---
  // 그리드 내 컬럼 순서. null=그리드에서 숨김.
  @Column({ name: 'grid_rank', type: 'int', nullable: true })
  gridRank!: number | null;
  // 컬럼 너비(px). null=자동.
  @Column({ name: 'grid_width', type: 'int', nullable: true })
  gridWidth!: number | null;
  // 셀 가로 정렬('left'|'center'|'right'). null=기본.
  @Column({ name: 'grid_align', type: 'varchar', nullable: true })
  gridAlign!: string | null;
  // 포맷터 키(천단위·날짜 등). null=원값.
  @Column({ name: 'grid_format', type: 'varchar', nullable: true })
  gridFormat!: string | null;
  // 그리드 위젯 키(표시·편집 통합 — 프론트 필드 타입 레지스트리 키). null=colType 파생.
  @Column({ name: 'grid_editor', type: 'varchar', nullable: true })
  gridEditor!: string | null;
  // 그리드 셀 편집 검증기 키. 정의만(소비처 없음).
  @Column({ name: 'grid_validator', type: 'varchar', nullable: true })
  gridValidator!: string | null;

  // --- 검색 ---
  // 검색 폼 내 순서. null=비검색.
  @Column({ name: 'search_rank', type: 'int', nullable: true })
  searchRank!: number | null;
  // 검색 위젯 키(자유 문자열 — 프론트 필드 타입 레지스트리 키). null=비검색.
  @Column({ name: 'search_editor', type: 'varchar', nullable: true })
  searchEditor!: string | null;
  // 검색 연산자 힌트(eq·like·between 등). null=기본.
  @Column({ name: 'search_oper', type: 'varchar', nullable: true })
  searchOper!: string | null;
  // 검색 초기값(문자열 보관). null=빈값.
  @Column({ name: 'search_init_val', type: 'varchar', nullable: true })
  searchInitVal!: string | null;
  // 검색 파라미터 별칭(필드명과 다른 키로 보낼 때). 정의만(소비처 없음).
  @Column({ name: 'search_name', type: 'varchar', nullable: true })
  searchName!: string | null;
  // 범위 검증 값(min~max 등 직렬화 문자열). 정의만(소비처 없음).
  @Column({ name: 'range_val', type: 'varchar', nullable: true })
  rangeVal!: string | null;

  // --- 정렬 ---
  // 정렬 우선순위. null=비정렬.
  @Column({ name: 'sort_rank', type: 'int', nullable: true })
  sortRank!: number | null;
  // 기본 정렬을 내림차순으로 둘지.
  @Column({ name: 'reverse_sort', type: 'boolean', default: false })
  reverseSort!: boolean;
  // 유일성 검증 그룹 순서. 정의만(소비처 없음).
  @Column({ name: 'uniq_rank', type: 'int', nullable: true })
  uniqRank!: number | null;

  // --- 폼(정의만, deferred) ---
  // 폼 편집 위젯 키. 정의만(소비처 없음).
  @Column({ name: 'form_editor', type: 'varchar', nullable: true })
  formEditor!: string | null;
  // 폼 입력 검증기 키. 정의만(소비처 없음).
  @Column({ name: 'form_validator', type: 'varchar', nullable: true })
  formValidator!: string | null;
  // 폼 표시 형식 키. 정의만(소비처 없음).
  @Column({ name: 'form_format', type: 'varchar', nullable: true })
  formFormat!: string | null;
  // 신규 행/폼 기본값(문자열 보관). 정의만(소비처 없음).
  @Column({ name: 'def_val', type: 'varchar', nullable: true })
  defVal!: string | null;

  // --- 참조 바인딩(옵션 소스) ---
  // 옵션 소스 종류('OptionSet'=프론트 정적 세트 | 'CommonCode'=공통코드 그룹). null=바인딩 없음.
  @Column({ name: 'ref_type', type: 'varchar', nullable: true })
  refType!: string | null;
  // 바인딩 이름(옵션셋 키 또는 공통코드 그룹명) — select 류 편집/검색 위젯의 선택지 출처.
  @Column({ name: 'ref_name', type: 'varchar', nullable: true })
  refName!: string | null;
  // 원격 룩업 URL(동적 옵션 소스). 정의만(소비처 없음).
  @Column({ name: 'ref_url', type: 'varchar', nullable: true })
  refUrl!: string | null;
  // 원격 룩업 추가 파라미터(직렬화 문자열). 정의만(소비처 없음).
  @Column({ name: 'ref_params', type: 'varchar', nullable: true })
  refParams!: string | null;
  // 연관 컬럼 연동(부모 선택에 따라 옵션 갱신). 정의만(소비처 없음).
  @Column({ name: 'ref_related', type: 'varchar', nullable: true })
  refRelated!: string | null;

  // --- 엔티티 참조 해석(표시명) — 옵션 소스(ref_type/ref_name)와 별개 ---
  // 참조 대상 엔티티명 — 이 컬럼 값이 가리키는 엔티티(레지스트리 name). null=참조 아님. 동기화로 entity_columns 에서 전파.
  @Column({ name: 'ref_entity', type: 'varchar', nullable: true })
  refEntity!: string | null;
  // 참조측 매칭 컬럼(PK 아닐 수 있는 unique 키) — 본 컬럼 값과 같은 행을 가리킨다.
  @Column({ name: 'ref_value_field', type: 'varchar', nullable: true })
  refValueField!: string | null;
  // 참조측 표시 컬럼 — 조회가 원본 식별자 대신(곁들여) 띄울 사람이 읽는 값.
  @Column({ name: 'ref_display_field', type: 'varchar', nullable: true })
  refDisplayField!: string | null;
  // 선택 시 다중 필드 자동 채움의 명시 매핑(JSON 문자열 `{현재컬럼:팝업필드}`). null=동명 컬럼 자동만.
  @Column({ name: 'ref_field_map', type: 'varchar', nullable: true })
  refFieldMap!: string | null;
}
