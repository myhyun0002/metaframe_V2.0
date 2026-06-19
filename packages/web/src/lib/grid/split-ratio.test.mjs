import test from 'node:test';
import assert from 'node:assert/strict';
import { masterGrow, detailGrow } from './split-ratio.ts';

// master-detail 분리 비율 — 메타 split_ratio→flex-grow(미지정=5:5 보존·1~99 clamp).
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/split-ratio.test.mjs

test('masterGrow: 미지정/NaN 은 기본 50(현행 5:5 보존)', () => {
  assert.equal(masterGrow(null), 50);
  assert.equal(masterGrow(undefined), 50);
  assert.equal(masterGrow(NaN), 50);
});

test('masterGrow: 지정 비율·반올림·1~99 clamp(한쪽 안 사라지게)', () => {
  assert.equal(masterGrow(70), 70);
  assert.equal(masterGrow(33.4), 33);
  assert.equal(masterGrow(0), 1);
  assert.equal(masterGrow(100), 99);
});

test('detailGrow: 상세 그룹(100-비율)을 섹션 수로 동률 분배', () => {
  assert.equal(detailGrow(70, 1), 30); // master 70 : detail 30
  assert.equal(detailGrow(60, 2), 20); // 40 을 2섹션이 20씩
  assert.equal(detailGrow(null, 1), 50); // 기본 5:5
  assert.equal(detailGrow(50, 0), 0); // 섹션 없음
});
