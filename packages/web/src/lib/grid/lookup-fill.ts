/**
 * lookup 선택 행 → 현재 그리드 행 다중 필드 채움 해석(순수 모듈 — React·부수효과 없음, 단위 테스트 가능).
 *
 * 역할: lookup 팝업에서 행을 고르면 그 행 값을 현재 편집 행의 어느 컬럼에 넣을지 결정한다. 명시 매핑
 *  (ref_field_map)이 우선이고, 나머지는 현재 그리드 컬럼과 같은 이름(동명)으로 자동 매칭한다. 현재 그리드에
 *  없는 컬럼·선택 행에 없는 필드는 안전하게 무시한다 — 화면마다 매핑 코드를 쓰지 않고 데이터로 채운다.
 * 운영: 편집 셀의 onPick 이 선택 행과 현재 그리드 컬럼 key 목록·매핑을 넘겨 호출한다. 결과 맵을 그대로
 *  현재 행에 머지하면(setCell 다중) 한 번의 편집 커밋으로 묶여 undo 1동작이 된다.
 */

/** ref_field_map 의 매핑 형상 — 현재 그리드 컬럼 key → 선택 행(팝업)의 필드명. */
export type RefFieldMap = Record<string, string>;

/** ref_field_map JSON 문자열을 매핑 객체로 파싱한다 — 빈/깨진 값은 null(동명 자동만). 값이 문자열인 항목만 살린다. */
export function parseRefFieldMap(json: string | null | undefined): RefFieldMap | null {
  if (!json || !json.trim()) return null;
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const out: RefFieldMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string') out[key] = value;
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

/**
 * 선택 행 → 현재 행에 주입할 값 맵을 만든다.
 * ① 명시 매핑(refFieldMap) 우선 — 현재컬럼 ← 선택 행의 매핑 필드(현재 그리드에 있고 선택 행에 그 필드가 있을 때).
 * ② 나머지는 동명 매칭 — 현재 그리드 컬럼 key 가 선택 행에 같은 이름으로 있으면 그 값을 넣는다(①이 채운 컬럼 제외).
 * 현재 그리드에 없는 컬럼·선택 행에 없는 필드는 무시한다(死주입 0).
 */
export function resolveLookupFill(
  selectedRow: Record<string, unknown>,
  gridColumnKeys: string[],
  refFieldMap?: RefFieldMap | null,
): Record<string, unknown> {
  const cols = new Set(gridColumnKeys);
  const out: Record<string, unknown> = {};
  // ① 명시 매핑 — 현재 그리드에 있는 컬럼이면서 선택 행에 그 필드가 있을 때만.
  if (refFieldMap) {
    for (const [currentCol, popupField] of Object.entries(refFieldMap)) {
      if (cols.has(currentCol) && popupField in selectedRow) out[currentCol] = selectedRow[popupField];
    }
  }
  // ② 동명 매칭 — 명시 매핑이 채우지 않은 컬럼 중 선택 행에 같은 이름이 있는 것.
  for (const key of gridColumnKeys) {
    if (key in out) continue;
    if (key in selectedRow) out[key] = selectedRow[key];
  }
  return out;
}
