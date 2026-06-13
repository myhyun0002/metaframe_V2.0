/**
 * CRUD 권한 키 체계와 라우트→동작 매핑 — 데이터 동작(읽기·생성·수정·삭제) 권한의 명명·판정 순수 규칙.
 *
 * 무엇: 엔티티(화면) 한 곳당 `{entity}:{action}` 권한 4종의 이름을 만드는 헬퍼와, `/data/:entity` HTTP
 *       요청을 그 요청이 요구하는 동작 권한 키로 푸는 순수 함수. 부수효과·I/O 없음.
 * 운영: 자동 시드(프로비저너)·CRUD 가드·매트릭스 UI 가 전부 이 헬퍼만 써서 키를 만든다 — 권한 키
 *       문자열이 코드 곳곳에 흩어지지 않는 단일 출처. 기존 permissions 테이블·grants·hasPermission 을
 *       그대로 쓰므로 새 저장소·새 판정 경로가 없다.
 */

/** 데이터 동작 4종 — 새 동작은 이 배열에 추가(분기 아님). */
export const CRUD_ACTIONS = ['read', 'create', 'update', 'delete'] as const;

export type CrudAction = (typeof CRUD_ACTIONS)[number];

/** 동작별 사람이 읽는 이름 — 자동 시드가 permission.name 으로 쓴다. */
const ACTION_LABEL: Record<CrudAction, string> = {
  read: '읽기',
  create: '생성',
  update: '수정',
  delete: '삭제',
};

/** 한 엔티티·한 동작의 권한 키 — `{entity}:{action}`. */
export function crudPermissionKey(entity: string, action: CrudAction): string {
  return `${entity}:${action}`;
}

/** 한 엔티티의 CRUD 권한 키 4종. */
export function crudPermissionKeys(entity: string): string[] {
  return CRUD_ACTIONS.map((action) => crudPermissionKey(entity, action));
}

/** 한 엔티티·한 동작의 표시 이름 — 예: `it_crud 읽기`. */
export function crudPermissionName(entity: string, action: CrudAction): string {
  return `${entity} ${ACTION_LABEL[action]}`;
}

/** 한 동작이 CRUD 4종인지 — 키 파싱 시 동작 분기를 데이터 주도로 평탄하게 만든다. */
function isCrudAction(action: string): action is CrudAction {
  return (CRUD_ACTIONS as readonly string[]).includes(action);
}

/**
 * 권한 키 한 개의 표시 이름을 만든다 — `{base}:{action}`(action 이 CRUD 4종)이면 `{base} 읽기/...`,
 * 그 외(범용 키)는 키 문자열 그대로. 부여 경로의 lazy 권한 생성이 키만 받아 사람이 읽는 이름을 붙이는 단일 출처.
 */
export function permissionNameForKey(key: string): string {
  const idx = key.lastIndexOf(':');
  if (idx <= 0 || idx === key.length - 1) return key;
  const action = key.slice(idx + 1);
  return isCrudAction(action) ? crudPermissionName(key.slice(0, idx), action) : key;
}

/** bulk 본문에서 실제로 담긴 동작만 골라낸다 — 빈 목록인 동작은 요구하지 않는다. */
function bulkActions(body: unknown): CrudAction[] {
  const b = (body ?? {}) as { created?: unknown; updated?: unknown; deleted?: unknown };
  const actions: CrudAction[] = [];
  if (Array.isArray(b.created) && b.created.length > 0) actions.push('create');
  if (Array.isArray(b.updated) && b.updated.length > 0) actions.push('update');
  if (Array.isArray(b.deleted) && b.deleted.length > 0) actions.push('delete');
  return actions;
}

/**
 * `/data/:entity` 요청(메서드·경로·본문)이 요구하는 CRUD 권한 키들을 푼다 — /data 경로가 아니거나
 * 요구 동작이 없으면 null. GET=읽기·PUT=수정·DELETE=삭제·POST bulk=본문에 담긴 op(생성/수정/삭제)별.
 */
export function crudRequirementsFor(
  method: string,
  path: string,
  body: unknown,
): { entity: string; keys: string[] } | null {
  const segments = path.split('/').filter(Boolean);
  // /data/{entity}/... 형태만 대상 — 그 외 경로는 이 가드의 관할이 아니다.
  if (segments[0] !== 'data' || segments.length < 2) return null;
  const entity = decodeURIComponent(segments[1]);
  const actions = actionsForRequest(method, segments, body);
  if (actions.length === 0) return null;
  return { entity, keys: actions.map((action) => crudPermissionKey(entity, action)) };
}

/** 메서드·경로 세그먼트·본문 → 요구 동작 목록(데이터 주도 — 분기 평탄). */
function actionsForRequest(method: string, segments: string[], body: unknown): CrudAction[] {
  if (method === 'GET') return ['read']; // 목록·단건·옵션 전부 읽기
  if (method === 'PUT') return ['update'];
  if (method === 'DELETE') return ['delete'];
  if (method === 'POST' && segments[2] === 'bulk') return bulkActions(body);
  return [];
}
