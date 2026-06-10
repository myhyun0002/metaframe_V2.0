/**
 * 참조 표시 해석(순수 모듈) — 백엔드가 행에 인라인한 참조 표시명(`${col}__display`)과 배열 다값을
 * 셀 표시용 값으로 푼다(렌더·상태 없음).
 *
 * 역할: 그리드 읽기 셀이 참조 컬럼을 사람 이름(표시명)으로 보이게 하는 규칙의 단일 출처.
 *  어느 컬럼이 참조인지는 메타가 아니라 행 자체로 판정한다 — 행에 `${col}__display` 키가 있으면
 *  백엔드가 표시를 인라인한 참조 컬럼이다(추가 메타·계약 0).
 * 운영: 표시명이 있으면 그것을 보이고 원본 식별자는 툴팁으로 남긴다(이름은 보이게·코드는 추적 가능).
 *  표시명이 비면(참조 미매칭) 원본 식별자로 폴백한다 — 빈칸 대신 코드라도 보여 정보 손실이 없다.
 */

/** 행에 동반되는 참조 표시명 키의 접미사 — 백엔드 인라인 규약과 동일. */
const DISPLAY_SUFFIX = '__display';

/** 한 셀의 표시 해석 결과 — value=셀에 그릴 값, title=표시명으로 그릴 때의 원본 식별자(툴팁). */
export interface CellDisplay {
  value: unknown;
  title?: string;
}

/**
 * 셀 표시 값 해석 — 행에 `${key}__display` 가 있으면 표시명 우선(원본은 title), 없거나 미매칭(null/빈값)이면
 * 원본 그대로(title 없음). 참조가 아닌 컬럼은 항상 원본 통과라 모든 셀에 안전하게 적용할 수 있다.
 */
export function refDisplay(values: Record<string, unknown>, key: string): CellDisplay {
  const original = values[key];
  const display = values[key + DISPLAY_SUFFIX];
  // 표시명 없음(비참조 컬럼·참조 미매칭 null) — 원본 폴백(정보 손실 0).
  if (display === null || display === undefined || display === '') return { value: original };
  return {
    value: display,
    title: original === null || original === undefined ? undefined : String(original),
  };
}

/**
 * 배열 다값 분해 — 셀 값을 칩으로 그릴 원소 목록으로 푼다.
 *  - JSON 문자열 배열(비참조 배열의 저장 형태 '["v1","v2"]') → 원소들.
 *  - 콤마 문자열(참조 배열 표시명 — 백엔드 string_agg 인라인) → 콤마 분해.
 *  - 빈 값 → 빈 목록. 그 외/파싱 실패 → 원본 문자열 1개(깨짐 대신 폴백).
 */
export function arrayItems(value: unknown): string[] {
  if (value === null || value === undefined || value === '') return [];
  if (Array.isArray(value)) return value.map((v) => String(v));
  const text = String(value);
  if (text.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v));
    } catch {
      // 깨진 JSON — 아래 원본 1개 폴백
    }
    return [text]; // JSON 모양인데 배열이 아니거나 파싱 실패 — 원본 1개 폴백(표시가 깨지지 않게)
  }
  return text
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}
