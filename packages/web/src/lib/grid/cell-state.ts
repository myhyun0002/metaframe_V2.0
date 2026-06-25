import type { ShellCellState } from '@metaframe/web/components/data-grid/grid-shell';

/**
 * 셀 상태 색 레이어 단일 출처 — 모든 그리드 셀의 배경(fill)·선택 틴트·활성 링 클래스를 한 곳에서 계산한다.
 *
 * 역할: 상태가 겹쳐도 읽히는 채널 분리 규칙을 코드 한 곳에 둔다(읽기·편집 그리드 공용).
 *  - 배경 채널 우선순위: error > dirty > locked > 범위선택 틴트 > 기본
 *  - 글자 뒤 큰 채움은 연한 틴트만 쓰고, "또렷함"은 셀 테두리(작은 솔리드 포인트)가 만든다 —
 *    dirty=블루 틴트+또렷한 블루 테두리+진한 글자, error=위험색 틴트+위험색 테두리+위험색 글자
 *  - 연블루 틴트는 dirty(미저장 수정) 전용 — 범위선택은 별도 cell-select 틴트라 "클릭만 한 셀"과
 *    "수정한 셀"이 색만으로 구분된다
 *  - 링 채널: 활성(앵커) 셀 전용 — 또렷한 포인트 컬러 2px(테두리 1px 인 dirty/error 와 두께로 구분)
 * 운영: 색은 전부 globals.css 토큰(primary/destructive/muted/cell-select)만 참조한다 — 임의 색 0.
 *  테두리는 inset box-shadow 라 레이아웃을 밀지 않고, Tailwind ring(box-shadow 합성)과 공존한다.
 */

/** 셀 배경(fill) 상태 — 에러(검증 위반)·dirty(미저장 수정)·잠금(readonly 키). null=기본. */
export type CellFill = 'error' | 'dirty' | 'locked' | null;

const FILL_CLASS: Record<Exclude<CellFill, null>, string> = {
  error: 'bg-destructive/10 shadow-[inset_0_0_0_1.5px_var(--destructive)] text-destructive',
  dirty: 'bg-primary/10 shadow-[inset_0_0_0_1.5px_var(--primary)]',
  locked: 'bg-muted text-muted-foreground',
};

/** fill(배경)+sel(범위선택/활성)을 합성한 셀 클래스 — 상태색은 이 함수 밖에서 만들지 않는다. */
export function cellStateClass(fill: CellFill, sel: ShellCellState): string | undefined {
  const classes: string[] = [];
  if (fill) classes.push(FILL_CLASS[fill]);
  else if (sel) classes.push('bg-cell-select'); // 범위선택 틴트 — 선택 전용 토큰(연블루=dirty 수정 전용이라 색으로 구분)
  // 활성(앵커·편집) 셀 — 가는 포인트 보더(1.5px) + 살짝 둥근 모서리 + 바깥 옅은 헤일로(시안 인라인 편집
  // 포커스링·1.5px #2F6BFF + 0 0 0 4px rgba blue .12·radius 10). 굵은 2px 링 대신 가늘게 떠 또렷하되 부담 없게.
  // ring 은 --tw-ring-shadow, 헤일로는 ring-offset(--tw-ring-offset-shadow) 채널이라 dirty/error 의
  // box-shadow(--tw-shadow)와 충돌 없이 합성된다(겹쳐도 셋 다 보인다).
  if (sel === 'active')
    classes.push('rounded-[10px] ring-[1.5px] ring-inset ring-primary ring-offset-4 ring-offset-[hsl(var(--primary)/0.12)]');
  return classes.length > 0 ? classes.join(' ') : undefined;
}
