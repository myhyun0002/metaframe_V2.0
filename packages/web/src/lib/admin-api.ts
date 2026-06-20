import type {
  GridPage,
  GridRow,
  Menu,
  MenuColumn,
  MenuButton,
  MenuDetail,
  MenuDetailButton,
  MenuDetailColumn,
  MenuNode,
  ScreenMeta,
} from '@metaframe/web/lib/api';
import type { CommitPayload } from '@metaframe/web/lib/grid/types';
import { apiFetch } from '@metaframe/web/lib/auth-client';

/**
 * 관리 빌더(브라우저)의 백엔드 쓰기 클라이언트 — platform 메타 CRUD + 용어 upsert(§7.2).
 *
 * 역할: 손수 코딩 화면(/settings/menus)이 메뉴를 만들고/고치고/지우고, 표시 라벨을 용어로 등록한다.
 *  - lib/api.ts 의 RSC 읽기는 서버에서 절대 URL(API_BASE_URL)로 호출하지만, 빌더 폼은 브라우저에서
 *    돌기 때문에 같은 오리진 `/api/*` 프록시(next.config rewrites)로 보낸다 → CORS 불필요.
 *  - 모든 요청은 apiFetch(auth-client) 한 곳을 거친다 — 쓰기에 CSRF 헤더 자동 동봉·401 은 로그인 이동.
 *    인증을 안 켠 호스트에선 CSRF 토큰이 빈 값이라 헤더가 0 으로 떨어져 기존 동작 그대로다(파리티).
 * 운영: 저빈도 쓰기 경로(관리 화면). 쓰기 성공 시 백엔드가 Redis 캐시를 무효화하므로, 호출측이 트리를
 *  다시 받고 router.refresh() 로 셸을 갱신하면 사이드바·엔진 화면에 즉시 반영된다.
 */

/** 빌더가 보내는 메뉴 생성/수정 본문 — 백엔드 NewMenu/MenuPatch 중 빌더가 다루는 필드(라벨은 용어로 따로). */
export interface MenuInput {
  name: string;
  path: string;
  menuType: 'MENU' | 'SCREEN';
  parentId: string | null;
  rank: number;
  icon: string | null;
  visible: boolean;
  template: string | null;
  resourceUrl: string | null;
  gridSaveUrl: string | null;
  idField: string;
  pageSize: number;
  fixedColumns: number | null;
  // master-detail 배치(VIEW_LAYOUT 코드값). 메뉴 폼이 아니라 상세 탭의 배치 선택이 PATCH 한다(옵셔널).
  detailLayout?: string | null;
  // master-detail 분리 비율(마스터 영역 백분율 0~100). 상세 탭의 비율 입력이 PATCH 한다(옵셔널·null=기본 50).
  splitRatio?: number | null;
}

/** 응답이 실패면 본문 메시지를 실어 throw 한다(§7.6 — 호출측이 원인을 보이게). */
async function unwrap<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { message?: string | string[] };
      if (body?.message) detail = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    } catch {
      // 본문이 JSON 이 아니면 상태코드만 (위 detail 유지)
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/**
 * 빌더가 쓰는 메뉴 트리 — visible=false(숨김) 메뉴까지 포함한 전체 트리를 받는다(?all=1).
 * 사이드바는 보이는 메뉴만 받지만, 빌더는 숨김 메뉴도 편집해야 하므로 전체를 받는다(브랜드 랭킹 등).
 * 실패는 throw(호출측 3상태).
 */
export async function fetchMenuTree(): Promise<MenuNode[]> {
  const res = await apiFetch('/api/menus?all=1', { cache: 'no-store' });
  return unwrap<MenuNode[]>(res);
}

/**
 * 현재 검색조건(필터·정렬)을 그대로 단 한 요청으로 전체 결과 행을 받는다(내보내기용).
 * size 를 전체 건수로 맞춰 한 페이지에 다 담는다(total 0 이면 최소 1) — RSC 가 아니라 브라우저에서 호출하므로
 * 같은 오리진 /api/* 프록시로 보낸다. 실패는 throw(호출측이 §7.6 으로 안내).
 */
export async function fetchAllGridRows(
  resourceUrl: string,
  query: { filters: Record<string, string>; sort?: string; dir?: 'asc' | 'desc'; total: number },
): Promise<GridRow[]> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query.filters)) {
    if (value) params.set(key, value);
  }
  if (query.sort) params.set('sort', query.sort);
  if (query.dir) params.set('dir', query.dir);
  params.set('page', '1');
  params.set('size', String(Math.max(1, query.total)));
  const res = await apiFetch(`/api${resourceUrl}?${params.toString()}`, { cache: 'no-store' });
  const page = await unwrap<GridPage<GridRow>>(res);
  return page.items;
}

/**
 * master-detail 자식 데이터 조회 — 바인딩된 search_url 을 호출해 행 배열을 받는다(브라우저 → /api 프록시).
 * dataProp 이 있으면 응답 객체의 그 속성에서(중첩 응답, 예 그룹 상세의 'details'), 없으면 그리드 계약의
 * items 에서 행 배열을 뽑는다. 배열이 아니면 빈 목록(형상 오설정을 빈 결과로 정직하게). 실패는 throw(3상태).
 */
export async function fetchDetailRows(boundUrl: string, dataProp: string | null): Promise<GridRow[]> {
  const res = await apiFetch(`/api${boundUrl}`, { cache: 'no-store' });
  const data = await unwrap<Record<string, unknown>>(res);
  const list = data?.[dataProp ?? 'items'];
  return Array.isArray(list) ? (list as GridRow[]) : [];
}

/**
 * 서버 소스 그리드 bulk 저장 — 화면 메타 grid_save_url 로 분류된 변경분을 한 번에 보낸다.
 * 와이어 형식은 {created: 행값[], updated: 행값[], deleted: 행id[]} — 처리 단위(단일 트랜잭션)는 백엔드 소관.
 * toWire 를 주면 행값을 와이어 값으로 변환해 보낸다(code-combo 의 colType 역직렬화 등 — 없으면 그대로).
 * 아직 이 계약을 구현한 엔드포인트가 없어 휴면 경로다(공통코드 화면이 첫 실증 — ADR 0032).
 */
export async function commitGridRows(
  saveUrl: string,
  payload: CommitPayload,
  toWire: (values: Record<string, unknown>) => Record<string, unknown> = (values) => values,
): Promise<void> {
  const body = {
    created: payload.created.map((r) => toWire(r.values)),
    updated: payload.updated.map((r) => toWire(r.values)),
    deleted: payload.deleted.map((r) => r.serverId).filter((id): id is string => !!id),
  };
  const res = await apiFetch(`/api${saveUrl}`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
  await unwrap<unknown>(res);
}

/** DDL 게이트 응답 — 계획 SQL·평이 요약·파괴 여부·실행 여부·영향 행 수·행동 안내(서버 단일 출처). */
export interface ApplyDdlResult {
  plan: string[];
  summary: string[]; // plan 과 같은 순서의 한국어 변경 요약 — 확인 다이얼로그 본문 리스트
  destructive: boolean;
  applied: boolean;
  lossEstimate: number | null;
  guidance: string | null;
}

/**
 * 엔티티 DDL 적용(POST /entities/:id/apply) — [엔티티 생성/적용] 버튼. 파괴적 변경은 1차 호출이
 * 차단 응답(plan·lossEstimate)을 돌려주고, 사용자가 확인하면 confirm=true 로 다시 부른다(2단계).
 */
export async function applyEntityDdl(id: string, confirm = false): Promise<ApplyDdlResult> {
  const res = await apiFetch(`/api/entities/${id}/apply${confirm ? '?confirm=true' : ''}`, { method: 'POST' });
  return unwrap<ApplyDdlResult>(res);
}

/** 화면 동기화 결과 — 새로 생긴 행 수와 화면 경로(이미 있던 행은 안 덮으므로 0 일 수 있다). */
export interface SyncScreenResult {
  createdMenu: boolean;
  createdColumns: number;
  createdButtons: number;
  path: string;
}

/** 화면 동기화(POST /entities/:id/sync) — 엔티티의 관리 화면(menus/menu_columns 행)을 만든다. */
export async function syncEntityScreen(id: string): Promise<SyncScreenResult> {
  const res = await apiFetch(`/api/entities/${id}/sync`, { method: 'POST' });
  return unwrap<SyncScreenResult>(res);
}

/** 서버 액션 실행 결과 — 백엔드 ActionResult 와 동형(성공 여부·사용자 메시지·데이터). */
export interface ServerActionResult {
  ok: boolean;
  message?: string;
  data?: unknown;
}

/**
 * 서버 액션 디스패치(POST /actions/:key) — 버튼 logic 키가 가리키는 서버 커스텀 동작을 실행한다.
 * logic 은 컨텍스트로 함께 보내고(핸들러가 설정으로 해석), input 은 선택 행 등 호출 입력이다.
 * 미등록 키·실패는 백엔드 안내 메시지를 실어 throw 한다(§7.6 — 호출측이 토스트로 보인다).
 */
export async function dispatchServerAction(
  key: string,
  logic: string | null,
  input: Record<string, unknown>,
): Promise<ServerActionResult> {
  const res = await apiFetch(`/api/actions/${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ logic, input }),
  });
  return unwrap<ServerActionResult>(res);
}

/**
 * platform 캐시 초기화 — DB 를 직접 고친 변경(DBeaver 등)을 화면에 반영시킨다.
 * 백엔드가 현재 테넌트의 메뉴/화면·용어·공통코드 캐시를 전부 비우고, 다음 읽기가 새로 조립한다.
 */
export async function clearPlatformCache(): Promise<void> {
  const res = await apiFetch('/api/platform/cache/clear', { method: 'POST' });
  await unwrap<{ ok: true }>(res);
}

export async function createMenu(input: MenuInput): Promise<Menu> {
  const res = await apiFetch('/api/menus', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
  return unwrap<Menu>(res);
}

export async function updateMenu(id: string, patch: Partial<MenuInput>): Promise<Menu> {
  const res = await apiFetch(`/api/menus/${id}`, {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify(patch),
  });
  return unwrap<Menu>(res);
}

export async function deleteMenu(id: string): Promise<void> {
  const res = await apiFetch(`/api/menus/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/**
 * 표시 문구를 용어 레지스트리에 upsert 한다(PUT /terminologies/{category}/{name}) — 라벨 단일 출처(§7.1).
 * category: 메뉴 라벨='menu', 컬럼 헤더='label', 버튼 텍스트='button'.
 */
export async function setTerm(category: 'menu' | 'label' | 'button', name: string, value: string): Promise<void> {
  const res = await apiFetch(`/api/terminologies/${category}/${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ value }),
  });
  await unwrap<{ ok: true }>(res);
}

/** 메뉴 표시 라벨 upsert — setTerm('menu', …) 의 이름 붙은 단축(기존 호출처 유지). */
export function setMenuLabel(name: string, value: string): Promise<void> {
  return setTerm('menu', name, value);
}

/** 빌더가 보내는 컬럼 생성/수정 본문 — 백엔드 NewMenuColumn 중 빌더가 다루는 필드(헤더 라벨은 용어로 따로). */
export interface ColumnInput {
  name: string;
  // 명시 용어 키(예 'label.price'). null 이면 백엔드가 label.{name} 으로 파생 해석.
  term: string | null;
  // 컬럼 설명(이 컬럼/조회가 무엇인지). 헤더 도움말 툴팁·검색 힌트로 노출. null=설명 없음.
  description: string | null;
  colType: MenuColumn['colType'];
  // 컬럼 정의 자체 순서(컬럼셋업 행 순서) — 그리드/검색 순서와 독립. 0=미지정(뒤로).
  rank: number;
  gridRank: number | null;
  gridWidth: number | null;
  gridAlign: MenuColumn['gridAlign'];
  gridFormat: string | null;
  gridEditor: string | null;
  sortRank: number | null;
  reverseSort: boolean;
  searchRank: number | null;
  searchEditor: string | null;
  searchOper: string | null;
  // 옵션 소스 바인딩 — select 류 위젯의 선택지 출처('OptionSet'=정적 세트·'CommonCode'=공통코드 그룹).
  refType: MenuColumn['refType'];
  refName: string | null;
  // 엔티티 참조(lookup) 소스 — 옵션 소스(refType/refName)와 별개. lookup 위젯 팝업·표시명 해석에 쓴다.
  refEntity?: string | null;
  refValueField?: string | null;
  refDisplayField?: string | null;
  // 선택 시 다중 필드 자동 채움의 명시 매핑(JSON 문자열 `{현재컬럼:팝업필드}`). null=동명 컬럼 자동만.
  refFieldMap?: string | null;
}

/** 빌더가 보내는 버튼 생성/수정 본문 — 백엔드 NewMenuButton 중 빌더가 다루는 필드(텍스트는 용어로 따로). */
export interface ButtonInput {
  name: string;
  // 명시 용어 키(예 'button.save'). null 이면 백엔드가 button.{name} 으로 파생 해석.
  term: string | null;
  action: MenuButton['action'];
  position: MenuButton['position'];
  style: MenuButton['style'];
  icon: string | null;
  rank: number;
}

/** 선택한 화면(SCREEN) 메뉴의 현재 컬럼·버튼 메타를 받아 셋업 탭 목록에 그린다. 실패는 throw(호출측 3상태). */
export async function fetchScreenMeta(path: string): Promise<ScreenMeta> {
  const res = await apiFetch(`/api/menus/screen?path=${encodeURIComponent(path)}`, { cache: 'no-store' });
  return unwrap<ScreenMeta>(res);
}

/** resource_url(예 /data/:entity)로 화면 메타를 받는다 — lookup 팝업이 대상 엔티티 화면을 그대로 쓸 때.
 *  그 resource 를 가진 화면이 없으면 throw(호출측이 잡아 기본 2칸 팝업으로 폴백한다). */
export async function fetchScreenMetaByResource(resourceUrl: string): Promise<ScreenMeta> {
  const res = await apiFetch(`/api/menus/screen?resource=${encodeURIComponent(resourceUrl)}`, { cache: 'no-store' });
  return unwrap<ScreenMeta>(res);
}

export async function createColumn(menuId: string, input: ColumnInput): Promise<MenuColumn> {
  const res = await apiFetch(`/api/menus/${menuId}/columns`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
  return unwrap<MenuColumn>(res);
}

/** 컬럼 부분 수정 — name 은 키라 보내지 않는다(만든 뒤 잠금). */
export async function updateColumn(columnId: string, patch: Partial<Omit<ColumnInput, 'name'>>): Promise<MenuColumn> {
  const res = await apiFetch(`/api/menus/columns/${columnId}`, {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify(patch),
  });
  return unwrap<MenuColumn>(res);
}

export async function deleteColumn(columnId: string): Promise<void> {
  const res = await apiFetch(`/api/menus/columns/${columnId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/** 엔티티 컬럼의 참조(lookup) 메타를 이름으로 맞춘다 — 빌더가 menu_columns 에 박은 참조를 엔티티 컬럼
 *  (표시 조인 buildRefSpecs 가 읽는 단일 출처)에도 반영한다. 엔티티/컬럼이 없으면 백엔드가 skipped 로 답한다.
 *  (시스템 화면 컬럼·미동기화 컬럼이면 정상적으로 아무 일도 안 한다 — 호출측은 결과를 그대로 흘려보낸다.) */
export async function setEntityColumnRef(
  entity: string,
  column: string,
  ref: { refEntity: string | null; refValueField: string | null; refDisplayField: string | null },
): Promise<void> {
  const res = await apiFetch(
    `/api/entities/by-name/${encodeURIComponent(entity)}/columns/${encodeURIComponent(column)}/ref`,
    { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(ref) },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export async function createButton(menuId: string, input: ButtonInput): Promise<MenuButton> {
  const res = await apiFetch(`/api/menus/${menuId}/buttons`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
  return unwrap<MenuButton>(res);
}

/** 버튼 부분 수정 — name 은 키라 보내지 않는다(만든 뒤 잠금). */
export async function updateButton(buttonId: string, patch: Partial<Omit<ButtonInput, 'name'>>): Promise<MenuButton> {
  const res = await apiFetch(`/api/menus/buttons/${buttonId}`, {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify(patch),
  });
  return unwrap<MenuButton>(res);
}

export async function deleteButton(buttonId: string): Promise<void> {
  const res = await apiFetch(`/api/menus/buttons/${buttonId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/** 빌더가 보내는 상세 섹션 생성/수정 본문 — 백엔드 NewMenuDetail 중 빌더가 다루는 필드. */
export interface DetailInput {
  name: string;
  searchUrl: string | null;
  saveUrl: string | null;
  masterField: string | null;
  dataProp: string | null;
}

export async function createDetail(menuId: string, input: DetailInput): Promise<MenuDetail> {
  const res = await apiFetch(`/api/menus/${menuId}/details`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
  return unwrap<MenuDetail>(res);
}

/** 상세 섹션 부분 수정 — name 은 키라 보내지 않는다(만든 뒤 잠금). */
export async function updateDetail(detailId: string, patch: Partial<Omit<DetailInput, 'name'>>): Promise<MenuDetail> {
  const res = await apiFetch(`/api/menus/details/${detailId}`, {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify(patch),
  });
  return unwrap<MenuDetail>(res);
}

export async function deleteDetail(detailId: string): Promise<void> {
  const res = await apiFetch(`/api/menus/details/${detailId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export async function createDetailColumn(detailId: string, input: ColumnInput): Promise<MenuDetailColumn> {
  const res = await apiFetch(`/api/menus/details/${detailId}/columns`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
  return unwrap<MenuDetailColumn>(res);
}

/** 상세 컬럼 부분 수정 — name 은 키라 보내지 않는다. */
export async function updateDetailColumn(
  columnId: string,
  patch: Partial<Omit<ColumnInput, 'name'>>,
): Promise<MenuDetailColumn> {
  const res = await apiFetch(`/api/menus/detail-columns/${columnId}`, {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify(patch),
  });
  return unwrap<MenuDetailColumn>(res);
}

export async function deleteDetailColumn(columnId: string): Promise<void> {
  const res = await apiFetch(`/api/menus/detail-columns/${columnId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/** 빌더가 보내는 상세 버튼 생성/수정 본문 — 마스터 버튼과 동형(동작·위치·순서·용어 키) + 참조 동형 logic. */
export interface DetailButtonInput {
  name: string;
  // 명시 용어 키. null 이면 백엔드가 button.{name} 으로 파생 해석(마스터 동형).
  term: string | null;
  action: MenuDetailButton['action'];
  position: MenuDetailButton['position'];
  style: MenuDetailButton['style'];
  icon: string | null;
  rank: number;
  logic: string | null;
}

export async function createDetailButton(detailId: string, input: DetailButtonInput): Promise<MenuDetailButton> {
  const res = await apiFetch(`/api/menus/details/${detailId}/buttons`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
  return unwrap<MenuDetailButton>(res);
}

/** 상세 버튼 부분 수정 — name 은 키라 보내지 않는다. */
export async function updateDetailButton(
  buttonId: string,
  patch: Partial<Omit<DetailButtonInput, 'name'>>,
): Promise<MenuDetailButton> {
  const res = await apiFetch(`/api/menus/detail-buttons/${buttonId}`, {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify(patch),
  });
  return unwrap<MenuDetailButton>(res);
}

export async function deleteDetailButton(buttonId: string): Promise<void> {
  const res = await apiFetch(`/api/menus/detail-buttons/${buttonId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}
