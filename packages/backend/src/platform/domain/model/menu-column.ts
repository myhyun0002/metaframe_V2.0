/**
 * 화면별 컬럼 메타 1건의 순수 도메인 표현 — 그리드 한 열이 무엇이고 어떻게 그려지는지의 설정.
 *
 * 무엇: DB(menu_columns 테이블) 한 행 중 화면 엔진이 소비하는 부분. 한 SCREEN 메뉴에 여러 컬럼이 딸린다(menuId 로 묶임).
 * 역할: 그리드 셀 렌더·검색 위젯·정렬 가능 여부·옵션 바인딩(ref)을 데이터로 정의 — 화면 엔진이 이걸 읽어 ColumnDef 를 만든다.
 * 운영: 그리드/검색/정렬/바인딩 필드는 지금 쓰이고, 폼(form*) 필드는 정의만 둔다(향후 템플릿). DB 의 "정의만"
 *       정합 컬럼(description·col_size 등)은 소비처가 없어 도메인에 올리지 않는다(ORM 엔티티에만 존재).
 *       검색·정렬 메타는 "프론트가 보낼 파라미터 선언"일 뿐 — 실제 허용 필드는 백엔드 모듈이 따로 소유한다.
 */

/** 값의 논리 타입(포맷·정렬 비교 기준). */
export type ColType = 'string' | 'number' | 'boolean' | 'date' | 'datetime';
/** 그리드 셀 정렬. */
export type GridAlign = 'left' | 'center' | 'right';
/**
 * 그리드 위젯 키(프론트 필드 타입 레지스트리에 매핑) — 표시·편집을 한 키로 정한다.
 * 편집 가능 키(text·number·date·boolean·select 등)는 그 위젯으로 셀을 편집하고, 표시 전용 키(badge·image·
 * link·tag)는 읽기 렌더만 한다. select 류의 선택지는 refType/refName 바인딩이 지정한다.
 * 자유 문자열이라 새 타입은 프론트 레지스트리 등록만으로 늘어난다.
 */
export type GridEditor = string;
/** 검색 위젯 키(프론트 필드 타입 레지스트리에 매핑) — gridEditor 와 같은 자유 문자열 키 체계. */
export type SearchEditor = string;
/** 옵션 소스 종류 — 'OptionSet'=프론트 정적 세트, 'CommonCode'=공통코드 그룹(S3~S5 소비). */
export type RefType = 'OptionSet' | 'CommonCode';

export interface MenuColumn {
  // 행 식별자(PK).
  id: string;
  // 소속 화면(menus.id) 참조. 모듈 내부 참조라 같은 platform 안에서만 묶인다.
  menuId: string;
  // 데이터 필드명(resourceUrl 응답 객체의 키). 그리드·검색·정렬이 이 이름으로 값을 집는다.
  name: string;
  // 명시 용어 키(예 'label.price') — 헤더 라벨을 이 키로 해석한다. null 이면 관례 키 label.{name} 파생.
  // 여러 컬럼이 한 라벨을 공유하거나 name 과 다른 키를 쓸 때 빌더가 명시한다.
  term: string | null;
  // 컬럼 설명(이 컬럼/조회가 무엇인지) — 헤더 도움말 툴팁·검색 라벨 힌트로 보인다. null 이면 설명 없음.
  description: string | null;
  // 사람이 보는 컬럼 라벨(헤더 표시명). DB 에 저장하지 않고 용어 레지스트리에서 term(없으면 label.{name})
  // 키로 해석해 화면 메타 조립 때 채운다 — 미해석 원본 행에서는 빈 문자열, 미등록이면 ⚠ 마커.
  label: string;
  // 값의 논리 타입(포맷터·정렬 비교 선택 기준).
  colType: ColType;
  // 컬럼 정의 자체 순서(빌더 컬럼셋업의 행 순서). 그리드/검색/정렬 순위와 독립인 본질 순서 — 0=미지정(뒤로).
  rank: number;
  // 계산 필드 여부(원본 데이터에 없고 파생). true 면 저장 대상에서 제외 의미.
  virtualField: boolean;
  // 저장 시 이 필드를 무시할지 — 저장 payload 제외의 단독 권위(편집 가능 여부는 gridEditor 가 따로 정한다).
  ignoreOnSave: boolean;

  // --- 그리드 표시 ---
  // 그리드 내 컬럼 순서. null 이면 그리드에서 숨김.
  gridRank: number | null;
  // 컬럼 너비(px). null 이면 자동.
  gridWidth: number | null;
  // 셀 가로 정렬. null 이면 기본(좌측/숫자는 우측 등 프론트 판단).
  gridAlign: GridAlign | null;
  // 포맷터 키(천단위·날짜 등 프론트 포맷터 레지스트리에 매핑). null 이면 원값.
  gridFormat: string | null;
  // 그리드 위젯 키(표시·편집 통합 — 필드 타입 레지스트리 키). null 이면 colType 으로 표시 폴백.
  gridEditor: GridEditor | null;

  // --- 검색 ---
  // 검색 폼 내 순서. null 이면 비검색 컬럼.
  searchRank: number | null;
  // 검색 위젯 키(필드 타입 레지스트리 키). null 이면 비검색.
  searchEditor: SearchEditor | null;
  // 검색 연산자 힌트(eq·like·between 등). null 이면 기본.
  searchOper: string | null;
  // 검색 초기값(문자열로 보관). null 이면 빈값.
  searchInitVal: string | null;

  // --- 정렬 ---
  // 정렬 우선순위. null 이면 비정렬 컬럼.
  sortRank: number | null;
  // 기본 정렬을 내림차순으로 둘지.
  reverseSort: boolean;

  // --- 폼(정의만, 빌드 deferred) ---
  formEditor: string | null;
  formValidator: string | null;
  // 신규 행/폼 기본값(문자열 보관).
  defVal: string | null;

  // --- 참조 바인딩(옵션 소스) ---
  // 옵션 소스 종류. null 이면 바인딩 없음(select 류 위젯은 바인딩이 있어야 선택지가 생긴다).
  refType: RefType | null;
  // 바인딩 이름(옵션셋 키 또는 공통코드 그룹명).
  refName: string | null;
  // 원격 룩업 URL(동적 옵션 소스 — 정의만).
  refUrl: string | null;

  // --- 엔티티 참조 해석(표시명) — 옵션 소스(refType/refName)와 별개 ---
  // 참조 대상 엔티티명 — 이 컬럼 값이 가리키는 엔티티. null 이면 참조 아님(동기화로 entity_columns 에서 전파).
  refEntity: string | null;
  // 참조측 매칭 컬럼(PK 아닐 수 있는 unique 키).
  refValueField: string | null;
  // 참조측 표시 컬럼 — 조회가 원본 식별자 대신(곁들여) 띄울 사람이 읽는 값.
  refDisplayField: string | null;
  // 선택 시 다중 필드 자동 채움의 명시 매핑(JSON 문자열 `{현재컬럼:팝업필드}`). null=동명 컬럼 자동만.
  refFieldMap: string | null;
}
