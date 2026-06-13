import test from 'node:test';
import assert from 'node:assert/strict';
import { isExternalAllSelected } from './selection.ts';

// 외부 다중선택 헤더 전체선택 상태의 순수 계산 검증 — 핵심은 선택 기능이 꺼진 그리드(rowSelection 미전달)에서
// 데이터가 있어도 안전해야 한다는 것(읽기 그리드가 데이터를 받은 채 다중선택을 안 쓰면 렌더 본문이 여기를 거친다).
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/selection.test.mjs

test('rowSelection 미전달이면 식별행이 있어도 false — undefined 접근 없이 안전', () => {
  // 다중선택을 안 쓰는 읽기 그리드에 데이터가 있는 상황. 가드가 없으면 rowSelection.selectedIds 에서 크래시했다.
  assert.equal(isExternalAllSelected(['a', 'b'], undefined), false);
});

test('rowSelection 있고 식별행이 모두 선택되면 true', () => {
  assert.equal(isExternalAllSelected(['a', 'b'], { selectedIds: new Set(['a', 'b']) }), true);
});

test('rowSelection 있어도 일부만 선택이면 false', () => {
  assert.equal(isExternalAllSelected(['a', 'b'], { selectedIds: new Set(['a']) }), false);
});

test('식별 가능한 행이 없으면 false (빈 결과)', () => {
  assert.equal(isExternalAllSelected([], { selectedIds: new Set(['a']) }), false);
});
