import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDefVal } from './initial-values.ts';

// 신규 행 def_val 적용 — 빌더 기본값이 신규 행에 들어가는지(死메타 회귀 방지).
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/initial-values.test.mjs

test('def_val 문자열이 있으면 그 값', () => {
  assert.equal(applyDefVal('SELLING', ''), 'SELLING');
  // 코드콤보 def_val 은 코드값 그대로(표시 라벨은 resolveCellText 가 매칭) — 단일 출처 연계.
  assert.equal(applyDefVal('STOP', ''), 'STOP');
});

test('def_val 없으면 타입의 빈 값', () => {
  assert.equal(applyDefVal(null, ''), '');
  assert.equal(applyDefVal(undefined, ''), '');
  assert.equal(applyDefVal(null, false), false);
});

test('boolean 칸은 "true" 문자열만 참', () => {
  assert.equal(applyDefVal('true', false), true);
  assert.equal(applyDefVal('false', false), false);
  assert.equal(applyDefVal('1', false), false);
});
