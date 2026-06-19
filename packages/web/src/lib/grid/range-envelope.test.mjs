import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isRangeEnvelope,
  parseRangeEnvelope,
  rangeDisplayText,
  serializeRange,
} from './range-envelope.ts';

// 편집 가능 범위 — 한 컬럼 envelope {from,to} 두 값 저장·표시·검증.
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/range-envelope.test.mjs

test('serializeRange: 두 값을 envelope 으로(둘 다 비면 빈 값)', () => {
  assert.equal(serializeRange('1', '10'), '{"from":"1","to":"10"}');
  assert.equal(serializeRange(' 2024-01-01 ', '2024-12-31'), '{"from":"2024-01-01","to":"2024-12-31"}');
  assert.equal(serializeRange('', ''), '');
  // 한쪽만 = 열린 범위(빈쪽 보존)
  assert.equal(serializeRange('5', ''), '{"from":"5","to":""}');
});

test('parseRangeEnvelope: envelope 분해·비형식은 null', () => {
  assert.deepEqual(parseRangeEnvelope('{"from":"1","to":"10"}'), { from: '1', to: '10' });
  assert.equal(parseRangeEnvelope(''), null);
  assert.equal(parseRangeEnvelope(null), null);
  assert.equal(parseRangeEnvelope('not json'), null);
  assert.equal(parseRangeEnvelope('123'), null); // JSON 이지만 객체 아님
});

test('isRangeEnvelope: 붙여넣기 수용 판정', () => {
  assert.equal(isRangeEnvelope('{"from":"1","to":"10"}'), true);
  assert.equal(isRangeEnvelope('5'), false);
});

test('rangeDisplayText: from ~ to(열린 범위·빈 값·원문 폴백)', () => {
  assert.equal(rangeDisplayText('{"from":"1","to":"10"}'), '1 ~ 10');
  assert.equal(rangeDisplayText('{"from":"5","to":""}'), '5 ~ ');
  assert.equal(rangeDisplayText('{"from":"","to":""}'), '');
  assert.equal(rangeDisplayText(''), '');
  assert.equal(rangeDisplayText('legacy'), 'legacy'); // envelope 아니면 원문
});
