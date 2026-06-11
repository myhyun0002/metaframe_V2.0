/**
 * 백엔드 HTTP 계약 클라이언트 — 프론트의 유일한 백엔드 접점(§7.2).
 *
 * 역할: 제네릭 화면 엔진과 셸이 쓰는 세 가지 읽기를 제공한다.
 *  - getMenuTree(): 셸(사이드바·⌘K·브레드크럼)이 그릴 메뉴 트리(GET /menus).
 *  - getScreenMeta(path): 엔진이 화면 1장을 그릴 메타(GET /menus/screen?path=).
 *  - getGridPage(resourceUrl, query): 화면이 가리키는 리스트 계약 API 를 q/sort/dir/page/size 로 호출.
 * RSC 가 Next 서버에서 직접 호출하므로 절대 URL(API_BASE_URL)을 쓴다 — 브라우저가 백엔드를 직접
 * 치지 않아 CORS 가 필요 없다. 읽기모델은 자주 바뀌므로 캐시하지 않는다(no-store).
 */
const API_BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:3000';

/** 메뉴/화면 메타 1건(백엔드 platform Menu 와 동형, 프론트가 쓰는 필드). */
export interface Menu {
  id: string;
  // 안정적 식별 이름(용어 키 menu.{name} 의 뒷부분). 관리 빌더가 편집/표시에 쓴다. 셸·엔진은 label 만 본다.
  name: string;
  label: string;
  description: string | null;
  parentId: string | null;
  rank: number;
  menuType: 'MENU' | 'SCREEN';
  icon: string | null;
  path: string;
  template: string | null;
  resourceUrl: string | null;
  gridSaveUrl: string | null;
  idField: string;
  pageSize: number;
  // 그리드 좌측 틀고정 컬럼 수(엑셀 틀고정). null=고정 없음.
  fixedColumns: number | null;
  // master-detail 배치 키(공통코드 VIEW_LAYOUT 코드값 — 'left-right'·'top-bottom'). null=상세 없음/기본.
  detailLayout: string | null;
  authority: string[] | null;
  visible: boolean;
}

/** 메뉴 트리 노드 — Menu + 정렬된 자식(네비 렌더용). */
export interface MenuNode extends Menu {
  children: MenuNode[];
}

/** 화면별 컬럼 메타(백엔드 MenuColumn 중 그리드 엔진이 쓰는 필드). */
export interface MenuColumn {
  id: string;
  menuId: string;
  name: string;
  // 명시 용어 키(예 'label.price'). null=관례 키 label.{name} 파생. 빌더가 편집한다.
  term: string | null;
  // 해석된 헤더 라벨(백엔드가 용어 레지스트리에서 baked-in). 엔진은 이것만 본다.
  label: string;
  colType: 'string' | 'number' | 'boolean' | 'date' | 'datetime';
  // 컬럼 정의 자체 순서(빌더 컬럼셋업 행 순서) — 그리드/검색 순서와 독립. 0=미지정(뒤로).
  rank: number;
  gridRank: number | null;
  gridWidth: number | null;
  gridAlign: 'left' | 'center' | 'right' | null;
  gridFormat: string | null;
  // 그리드 위젯 키(표시·편집 통합 — 필드 타입 레지스트리 키). null=colType 으로 표시 폴백.
  gridEditor: string | null;
  // 저장 시 이 컬럼을 무시할지(읽기 전용 표시 컬럼). 편집 그리드가 커밋에서 제외하는 기준(빌더에서 설정).
  ignoreOnSave: boolean;
  // 신규 행의 이 칸 기본값(문자열 직렬화 — boolean 은 'true'/'false'). null=타입의 빈 값.
  defVal: string | null;
  searchRank: number | null;
  // 검색 위젯 키(필드 타입 레지스트리 키). null=비검색.
  searchEditor: string | null;
  searchOper: string | null;
  searchInitVal: string | null;
  sortRank: number | null;
  reverseSort: boolean;
  // 옵션 소스 바인딩 — select 류 위젯의 선택지 출처('OptionSet'=정적 세트·'CommonCode'=공통코드 그룹).
  refType: 'OptionSet' | 'CommonCode' | null;
  refName: string | null;
  // CommonCode 바인딩 컬럼의 코드값 목록(rank 순) — 백엔드가 화면 메타에 bake-in 한다(클라 fetch 0).
  options?: CodeDetail[];
}

/** 버튼이 놓이는 4분면 위치 — 그리드 묶음(검색폼·표·페이저) 기준 상/하 × 좌/우(코드그룹 BUTTON_POSITION). */
export type ButtonPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** 화면별 액션 버튼 메타(그리드 4분면 버튼). */
export interface MenuButton {
  id: string;
  menuId: string;
  // 화면 내 안정적 식별 키(메뉴 내 유일). 용어 키 button.{name} 의 뒷부분이자 빌더가 편집 키로 쓴다.
  name: string;
  // 명시 용어 키(예 'button.save'). null=관례 키 button.{name} 파생(컬럼 term 동형).
  term: string | null;
  // 같은 위치(분면) 안에서의 표시 순서.
  rank: number;
  icon: string | null;
  text: string;
  // 동작 키 — 목록은 코드그룹 BUTTON_ACTION(DB)·실제 동작은 핸들러 레지스트리(buttons.ts)가 매핑한다.
  action: string;
  position: ButtonPosition;
  // 스타일 키 — 목록은 코드그룹 BUTTON_STYLE(DB)·시각 매핑(variant)은 grid-action-bar 코드가 한다.
  style: string;
  // 버튼 단위 권한 키. 인증(AuthModule) 호스트는 서버가 권한 밖 버튼을 응답에서 이미 걸러 보낸다. null=무제한.
  auth?: string | null;
}

/** master-detail 상세(자식) 섹션 정의(menu_details 1행) — 마스터 행 선택 시 자식 조회·저장의 계약. */
export interface MenuDetail {
  id: string;
  menuId: string;
  // 섹션 식별 이름(메뉴 내 유일). 빌더 상세 탭이 편집 키로 쓴다.
  name: string;
  viewSection: string | null;
  entityId: string | null;
  // 자식 데이터가 응답의 어느 속성에 있는지(예 'details'). null=루트 items.
  dataProp: string | null;
  association: string | null;
  // 자식 조회 URL — 마스터 행의 masterField 값이 :id 자리에 바인딩된다. null=조회 없음.
  searchUrl: string | null;
  // 자식 bulk 저장 URL. null=자식 편집이 휘발(저장 버튼 없음).
  saveUrl: string | null;
  // 마스터 행에서 자식 조회 키로 쓸 필드명. null=화면 idField.
  masterField: string | null;
  customView: string | null;
}

/** 자식 그리드 컬럼 메타 — menu_columns 와 동형이고 소속만 menuDetailId 로 다르다. */
export type MenuDetailColumn = Omit<MenuColumn, 'menuId'> & { menuDetailId: string };

/** 자식 그리드 버튼 메타 — 마스터 버튼과 동형(동작·4분면 위치·순서) + 참조 동형 logic. */
export interface MenuDetailButton {
  id: string;
  menuDetailId: string;
  name: string;
  // 명시 용어 키. null=관례 키 button.{name} 파생(마스터 버튼 동형).
  term: string | null;
  text: string;
  rank: number;
  icon: string | null;
  action: MenuButton['action'];
  position: ButtonPosition;
  style: MenuButton['style'];
  logic: string | null;
  // 버튼 단위 권한 키(마스터 버튼 auth 동형) — 서버(AuthModule)가 권한 밖 버튼을 걸러 보낸다. null=무제한.
  auth?: string | null;
}

/** 상세 섹션 한 개의 렌더 메타 — 섹션 정의 + 자식 컬럼·버튼(마스터와 같은 해석 적용). */
export interface ScreenDetail {
  detail: MenuDetail;
  columns: MenuDetailColumn[];
  buttons: MenuDetailButton[];
}

/** 화면 한 장의 렌더 메타(메뉴 + 컬럼 + 버튼 + 상세 섹션). */
export interface ScreenMeta {
  menu: Menu;
  columns: MenuColumn[];
  buttons: MenuButton[];
  details: ScreenDetail[];
}

/** 공통코드 코드값 1건 — name=저장되는 코드값·description=드롭다운/셀에 보이는 표시명. */
export interface CodeDetail {
  name: string;
  description: string;
  rank: number;
}

/** 그룹명→코드값 목록(rank 순) 맵 — 빌더 드롭다운·code-combo 옵션의 와이어 형태. */
export type CodeMap = Record<string, CodeDetail[]>;

/** 공통코드 그룹 머리 1건 — 빌더의 CommonCode 바인딩(선택지 세트) 드롭다운이 열거한다. */
export interface CodeGroup {
  id: string;
  name: string;
  description: string | null;
}

/** 서버사이드 그리드 한 페이지 응답(현재 페이지 행 + 필터 후 전체 건수). */
export interface GridPage<T> {
  items: T[];
  total: number;
}

/** 리스트 계약 응답의 행 — 화면마다 형상이 다르므로 키-값 맵으로 받는다. */
export type GridRow = Record<string, unknown>;

/** 엔진이 resourceUrl 로 보낼 그리드 쿼리(미지정 칸은 백엔드 기본값). */
export interface GridQuery {
  /** 컬럼별 필터 — URL 키(brandName·searchVolume_gte 등) → 값. 백엔드가 화이트리스트로 거른다. */
  filters?: Record<string, string>;
  sort?: string;
  dir?: 'asc' | 'desc';
  page?: number;
  size?: number;
}

/**
 * 셸이 그릴 메뉴 트리를 받는다 — 백엔드가 없거나 실패해도 셸 자체는 살아야 하므로 빈 배열로 떨어뜨린다.
 * (화면 데이터 fetch 는 따로 throw 해서 본문 error 경계가 연결 실패를 명확히 안내한다.)
 */
export async function getMenuTree(): Promise<MenuNode[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/menus`, { cache: 'no-store' });
    if (!res.ok) return [];
    return (await res.json()) as MenuNode[];
  } catch {
    return [];
  }
}

/**
 * 여러 공통코드 그룹의 코드값을 그룹명으로 한 번에 받는다 — 빌더(RSC)가 진입 시 드롭다운 선택지를 싣는다.
 * 백엔드가 없어도 빌더 자체는 떠야 하므로 실패는 빈 맵으로 떨어뜨린다(트리 로딩이 연결 실패를 따로 안내).
 * 없는 그룹은 빈 목록으로 온다 — 드롭다운이 '없음'만 보이면 시드(seed:platform)부터 확인한다.
 */
export async function getCodeMap(groups: string[]): Promise<CodeMap> {
  try {
    const res = await fetch(`${API_BASE_URL}/common-codes/codes?groups=${encodeURIComponent(groups.join(','))}`, {
      cache: 'no-store',
    });
    if (!res.ok) return {};
    return (await res.json()) as CodeMap;
  } catch {
    return {};
  }
}

/**
 * 공통코드 그룹 목록(이름순)을 받는다 — 빌더(RSC)가 진입 시 CommonCode 바인딩 드롭다운 선택지를 싣는다.
 * 백엔드가 없어도 빌더 자체는 떠야 하므로 실패는 빈 목록으로 떨어뜨린다(getCodeMap 과 동일 톤).
 */
export async function getCodeGroups(): Promise<CodeGroup[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/common-codes`, { cache: 'no-store' });
    if (!res.ok) return [];
    return (await res.json()) as CodeGroup[];
  } catch {
    return [];
  }
}

/**
 * path 로 화면 1장의 메타를 받는다. 없는 화면(404)은 null 로 돌려 호출부가 친절한 404 로 안내하게 하고,
 * 그 외 비정상 응답(서버 꺼짐·5xx)은 throw 해서 error 경계가 잡게 한다(빈 화면 ≠ 연결 실패).
 */
export async function getScreenMeta(path: string): Promise<ScreenMeta | null> {
  const res = await fetch(`${API_BASE_URL}/menus/screen?path=${encodeURIComponent(path)}`, {
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`화면 메타 조회 실패: HTTP ${res.status}`);
  }
  return (await res.json()) as ScreenMeta;
}

/**
 * 화면이 가리키는 리스트 계약 API 를 그리드 쿼리로 호출해 한 페이지를 받는다.
 * 비정상 응답은 throw(연결 실패 → error 경계). 빈 결과는 정상 200 의 {items:[],total:0} 으로 구분된다.
 */
export async function getGridPage(
  resourceUrl: string,
  query: GridQuery,
): Promise<GridPage<GridRow>> {
  const params = new URLSearchParams();
  // 컬럼별 필터 키를 그대로 와이어에 싣는다(백엔드가 filterable 화이트리스트로 거른다)
  if (query.filters) {
    for (const [key, value] of Object.entries(query.filters)) {
      if (value) params.set(key, value);
    }
  }
  if (query.sort) params.set('sort', query.sort);
  if (query.dir) params.set('dir', query.dir);
  if (query.page) params.set('page', String(query.page));
  if (query.size) params.set('size', String(query.size));
  const qs = params.toString();
  const url = `${API_BASE_URL}${resourceUrl}${qs ? `?${qs}` : ''}`;

  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`목록 조회 실패: HTTP ${res.status}`);
  }
  return (await res.json()) as GridPage<GridRow>;
}
