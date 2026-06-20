import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

/**
 * 백엔드 HTTP 계약 클라이언트 — 프론트의 유일한 백엔드 접점(§7.2).
 *
 * 역할: 제네릭 화면 엔진과 셸이 쓰는 읽기를 제공한다.
 *  - getMenuTree(): 셸(사이드바·⌘K·브레드크럼)이 그릴 메뉴 트리(GET /menus).
 *  - getScreenMeta(path): 엔진이 화면 1장을 그릴 메타(GET /menus/screen?path=).
 *  - getGridPage(resourceUrl, query): 화면이 가리키는 리스트 계약 API 를 q/sort/dir/page/size 로 호출.
 *  - getMe(): 인증 호스트에서 현재 로그인 사용자(없으면 null) — 셸 계정 표기용.
 * RSC 가 Next 서버에서 직접 호출하므로 절대 URL(API_BASE_URL)을 쓴다 — 브라우저가 백엔드를 직접
 * 치지 않아 CORS 가 필요 없다. 읽기모델은 자주 바뀌므로 캐시하지 않는다(no-store).
 *
 * 인증: 모든 RSC 읽기는 serverFetch 한 곳을 거친다 — 들어온 요청의 쿠키를 백엔드로 전달하고(세션 동봉),
 * 401(미인증)이면 /login 으로 리다이렉트한다(미들웨어 없이 데이터 fetch 의 401 로 게이트 — ADR 0054).
 * 인증을 안 켠 호스트는 401 이 없어 이 경로가 그대로 무인증으로 동작한다(파리티).
 */
const API_BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:3000';

/**
 * RSC 서버측 fetch 단일 지점 — 들어온 요청 쿠키를 백엔드로 전달하고 401 을 한 곳에서 처리한다(§3.5).
 * nextPath 가 있으면 미인증 시 /login?next= 로 돌아올 경로를 실어 보낸다. redirectOn401=false 면
 * 401 도 응답 그대로 돌려준다 — 셸용 회복형 읽기(메뉴·코드맵)가 리다이렉트 대신 빈 값으로 떨어지게.
 */
async function serverFetch(
  url: string,
  opts: { nextPath?: string; redirectOn401?: boolean } = {},
): Promise<Response> {
  // 브라우저→Next 요청의 쿠키를 그대로 백엔드(:다른 포트)로 전달한다 — 세션 쿠키 동봉.
  const cookie = (await headers()).get('cookie') ?? '';
  const res = await fetch(url, { cache: 'no-store', headers: cookie ? { cookie } : undefined });
  if (res.status === 401 && (opts.redirectOn401 ?? true)) {
    const next = opts.nextPath ? `?next=${encodeURIComponent(opts.nextPath)}` : '';
    redirect(`/login${next}`);
  }
  return res;
}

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
  // master-detail 분리 비율(마스터 영역 백분율 0~100·상세 그룹은 100-비율). null=기본 50(5:5).
  splitRatio: number | null;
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
  // 컬럼 설명(이 컬럼/조회가 무엇인지). 헤더 도움말 툴팁·검색 라벨 힌트로 보인다. null=설명 없음.
  description: string | null;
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
  // lookup 팝업 그리드의 원격 resource URL(직접 지정). null=refEntity 로 /data/:entity 파생.
  refUrl?: string | null;
  // 참조 대상 엔티티명 — lookup 팝업 데이터·표시명 해석(ADR 0043 참조 메타 재사용). null=참조 아님.
  refEntity?: string | null;
  // 참조측 매칭 컬럼(선택 시 셀에 들어갈 값). null=대상 엔티티 id.
  refValueField?: string | null;
  // 참조측 표시 컬럼(lookup 그리드·셀에 보일 사람이 읽는 값). null=refValueField.
  refDisplayField?: string | null;
  // 선택 시 다중 필드 자동 채움의 명시 매핑(JSON 문자열 `{현재컬럼:팝업필드}`). null=동명 컬럼 자동만.
  refFieldMap?: string | null;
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
    // 셸은 회복형 — 미인증(401)이어도 여기서 리다이렉트하지 않고 빈 트리로 떨어진다(본문 화면 fetch 가 게이트).
    const res = await serverFetch(`${API_BASE_URL}/menus`, { redirectOn401: false });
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
    const res = await serverFetch(
      `${API_BASE_URL}/common-codes/codes?groups=${encodeURIComponent(groups.join(','))}`,
      { redirectOn401: false },
    );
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
    const res = await serverFetch(`${API_BASE_URL}/common-codes`, { redirectOn401: false });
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
  // 미인증(401)이면 이 화면으로 돌아오도록 next 를 실어 /login 으로 보낸다(데이터 fetch 가 인증 게이트).
  const res = await serverFetch(`${API_BASE_URL}/menus/screen?path=${encodeURIComponent(path)}`, {
    nextPath: path,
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
  nextPath?: string,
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

  const res = await serverFetch(url, { nextPath });
  if (!res.ok) {
    throw new Error(`목록 조회 실패: HTTP ${res.status}`);
  }
  return (await res.json()) as GridPage<GridRow>;
}

/** 현재 로그인 사용자(principal) — 인증 호스트 셸의 계정 표기·super/admin 영역 진입 판단에 쓴다. */
export interface AuthPrincipal {
  userId: string;
  domainId: number;
  loginId: string;
  name: string;
  // 플랫폼 운영자(super)·도메인 운영자(admin) 여부 — 셸이 운영 영역(도메인 선택기·관리 화면) 노출을 가른다.
  isSuper: boolean;
  isAdmin: boolean;
}

/** /auth/me 전체 응답 — principal(플래그)·역할·권한 키 목록. 셸이 계정 표기 + 권한 게이팅에 함께 쓴다. */
export interface MyAuth {
  principal: AuthPrincipal;
  roles: string[];
  // 이 계정이 보유한 `{base}:{action}`·리터럴 권한 키들 — can() 게이팅의 입력(row_scope 는 서버 전용·미포함).
  permissions: string[];
}

/**
 * 현재 로그인 사용자의 인증 상태 전체를 받는다 — 셸이 계정 표기와 PermissionProvider 주입에 함께 쓴다(GET /auth/me).
 * 회복형: 인증을 안 켠 호스트(/auth/me 없음=404)나 미인증(401)이면 null 로 떨어진다 — 셸은 살아남고,
 * 미인증의 리다이렉트는 본문 화면의 데이터 fetch(serverFetch)가 담당한다(여기서 게이트하지 않는다).
 */
export async function getMyAuth(): Promise<MyAuth | null> {
  try {
    const res = await serverFetch(`${API_BASE_URL}/auth/me`, { redirectOn401: false });
    if (!res.ok) return null;
    return (await res.json()) as MyAuth;
  } catch {
    return null;
  }
}

/**
 * 현재 로그인 사용자(principal)만 받는다 — 셸이 계정 메뉴(이름·로그아웃)를 그리려 호출한다.
 * getMyAuth 의 principal 만 떼어 돌려주는 편의 래퍼(권한 키가 필요 없는 호출처용·단일 출처).
 */
export async function getMe(): Promise<AuthPrincipal | null> {
  return (await getMyAuth())?.principal ?? null;
}
