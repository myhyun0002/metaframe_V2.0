import type { CellValue } from './field-types';

/**
 * 단일선택(radio) 토글의 순수 변환 — 그리드의 exclusiveSelection 컬럼이 "한 컬럼에 한 행만 true"를 강제하는 규칙.
 *
 * 역할: 한 셀을 true 로 켜면 같은 컬럼의 나머지 행을 모두 false 로 해제한다(데이터 주도 — 컬럼 하드코딩 0).
 *  그리드 편집 경로(클릭·키보드 토글)가 이 함수 하나로 라디오 동작을 얻는다. 부수효과·React 의존 없음(테스트 용이).
 * 운영: 값이 이미 목표 상태인 행은 새 객체를 만들지 않아(identity 보존) 불필요한 리렌더를 줄인다.
 */
export function applyExclusiveToggle<T extends { clientId: string; values: Record<string, CellValue> }>(
  rows: T[],
  clientId: string,
  key: string,
): T[] {
  return rows.map((row) => {
    const next = row.clientId === clientId; // 켠 행만 true, 나머지는 false
    if (row.values[key] === next) return row;
    return { ...row, values: { ...row.values, [key]: next } };
  });
}
