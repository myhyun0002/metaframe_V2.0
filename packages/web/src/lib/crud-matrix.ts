/**
 * 권한 매트릭스의 순수 모델 — 권한 키 목록을 역할×화면(CRUD) 격자와 버튼/기타 격자로 푼다(부수효과 없음).
 *
 * 역할: admin 화면의 매트릭스 UI 가 listPermissions 의 키 목록을 받아 화면(엔티티)별 CRUD 격자와
 *       그 밖의(버튼/액션) 평면 격자로 묶는 데 쓰는 계산. 키 형식 `{entity}:{action}` 은 백엔드와의 계약이라
 *       여기선 `:` 분해로 그대로 푼다(file-envelope 동형 — 형식이 단일 출처).
 * 운영: 매트릭스가 보여주는 화면 행 = CRUD 권한이 정의된 엔티티(=가드가 실제로 게이트하는 것)라, 켜고 끄는
 *       체크가 곧 살아있는 동작 권한 변화다(死메타 0).
 */

/** 화면 격자의 열 표시 순서 — C·R·U·D. */
export const CRUD_MATRIX_ACTIONS = ['create', 'read', 'update', 'delete'] as const;

export type CrudMatrixAction = (typeof CRUD_MATRIX_ACTIONS)[number];

const CRUD_ACTION_SET = new Set<string>(CRUD_MATRIX_ACTIONS);

/** 권한 키를 {entity, action} 으로 푼다 — CRUD 동작 접미사가 아니면 null(버튼/기타 키). */
export function parseCrudKey(key: string): { entity: string; action: CrudMatrixAction } | null {
  const idx = key.lastIndexOf(':');
  if (idx <= 0 || idx === key.length - 1) return null;
  const action = key.slice(idx + 1);
  if (!CRUD_ACTION_SET.has(action)) return null;
  return { entity: key.slice(0, idx), action: action as CrudMatrixAction };
}

/** 한 화면(엔티티) 행 — 엔티티명 + 정의된 동작별 권한 키. */
export interface ScreenMatrixRow {
  entity: string;
  keys: Partial<Record<CrudMatrixAction, string>>;
}

/** 권한 키 목록을 화면(엔티티)×CRUD 격자 행으로 묶는다 — CRUD 키만, 엔티티명 오름차순. */
export function buildScreenMatrix(permissionKeys: string[]): ScreenMatrixRow[] {
  const byEntity = new Map<string, Partial<Record<CrudMatrixAction, string>>>();
  for (const key of permissionKeys) {
    const parsed = parseCrudKey(key);
    if (!parsed) continue;
    const row = byEntity.get(parsed.entity) ?? {};
    row[parsed.action] = key;
    byEntity.set(parsed.entity, row);
  }
  return [...byEntity.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([entity, keys]) => ({ entity, keys }));
}

/** CRUD 가 아닌 권한 키(버튼/액션/기타) — 평면 격자 행, 키 오름차순. */
export function nonCrudKeys(permissionKeys: string[]): string[] {
  return permissionKeys.filter((key) => parseCrudKey(key) === null).sort((a, b) => a.localeCompare(b));
}
