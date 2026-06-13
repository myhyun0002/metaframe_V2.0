/**
 * 읽기 그리드의 외부 다중선택(rowSelection) 관련 순수 계산.
 *
 * 무엇: 읽기 그리드는 행을 외부로 선택시킬 수 있다(rowSelection prop). 이 모듈은 그 선택 상태를
 * 컴포넌트 밖에서 부수효과 없이 계산해, 렌더 본문이 옵셔널 prop 을 안전하게 다루도록 한다.
 *
 * 운영: 선택 기능이 꺼진 그리드(rowSelection 미전달)에서도 렌더 본문은 이 계산을 거치므로,
 * 미전달을 항상 먼저 가드해 undefined 접근으로 화면이 깨지지 않게 한다.
 */

/** 외부 선택 상태 — 선택된 행 식별자 집합. */
export interface RowSelectionState {
  selectedIds: Set<string>;
}

/**
 * 헤더 전체선택 체크박스의 checked 상태를 계산한다.
 * 선택 기능이 꺼져 있으면(rowSelection 미전달) 항상 false — 헤더 체크박스 자체가 없어 의미가 없다.
 * 식별 가능한 행(externalIds)이 하나 이상 있고 그 행들이 모두 선택돼 있을 때만 true.
 */
export function isExternalAllSelected(
  externalIds: string[],
  rowSelection?: RowSelectionState,
): boolean {
  return (
    !!rowSelection &&
    externalIds.length > 0 &&
    externalIds.every((id) => rowSelection.selectedIds.has(id))
  );
}
