import test from 'node:test';
import assert from 'node:assert/strict';
import { applyExclusiveToggle } from './exclusive.ts';

// 단일선택(radio) 토글 순수 변환 검증 — "한 컬럼에 한 행만 true" 규칙만 본다(React 없이).
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/exclusive.test.mjs

const rows = () => [
  { clientId: 'a', values: { checked: false, name: 'A' } },
  { clientId: 'b', values: { checked: true, name: 'B' } },
  { clientId: 'c', values: { checked: false, name: 'C' } },
];

test('켠 행만 true, 같은 컬럼 타 행은 모두 false 로 해제된다', () => {
  const out = applyExclusiveToggle(rows(), 'c', 'checked');
  assert.deepEqual(
    out.map((r) => [r.clientId, r.values.checked]),
    [['a', false], ['b', false], ['c', true]],
  );
});

test('이미 선택된 행을 다시 켜면 그 행만 true 로 수렴한다(다른 행 해제)', () => {
  const out = applyExclusiveToggle(rows(), 'b', 'checked');
  assert.equal(out.filter((r) => r.values.checked === true).length, 1);
  assert.equal(out.find((r) => r.clientId === 'b').values.checked, true);
});

test('값이 안 바뀌는 행은 객체 identity 를 보존한다(불필요한 리렌더 방지)', () => {
  const input = rows();
  const out = applyExclusiveToggle(input, 'b', 'checked');
  // b 는 이미 true → 그대로(같은 참조), a/c 는 false→false 라 역시 그대로.
  assert.equal(out[1], input[1]);
  assert.equal(out[0], input[0]);
  assert.equal(out[2], input[2]);
});

test('다른 컬럼(name)은 건드리지 않는다', () => {
  const out = applyExclusiveToggle(rows(), 'a', 'checked');
  assert.deepEqual(out.map((r) => r.values.name), ['A', 'B', 'C']);
});
