import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveScale, toHslChannel, SCALE_STEPS } from './colors.ts';

// 색 파생 순수 검증 — vben 과 같은 라이브러리(theme-colors+@ctrl/tinycolor)·같은 로직이라 출력이 일치한다.
// 핵심 고정값은 실측 스파이크(2026-06-13)에서 뽑았다: 500 단계는 입력색과 정확히 같다(무손실).
// 실행: web/ 에서  node --test lib/theme/colors.test.mjs

test('11단계를 옅은 쪽(50)부터 진한 쪽(950)까지 만든다', () => {
  const scale = deriveScale('212 100% 45%');
  assert.deepEqual(Object.keys(scale), [...SCALE_STEPS]);
  assert.equal(Object.keys(scale).length, 11);
});

test('500 단계 = 입력색 그대로(무손실) — 프리셋 포인트 컬러가 --primary 로 보존된다', () => {
  // 맨 HSL 채널 입력도 받아 hsl() 로 래핑해 파싱한다.
  assert.equal(deriveScale('212 100% 45%')['500'], '212 100% 45%');
  assert.equal(deriveScale('245 82% 67%')['500'], '245 82% 67%'); // violet
  assert.equal(deriveScale('161 90% 43%')['500'], '161 90% 43%'); // green
});

test('600 은 500 보다 진하다(hover 후보) — 실측 고정값', () => {
  const scale = deriveScale('212 100% 45%');
  assert.equal(scale['600'], '212 100% 41%');
  assert.equal(scale['700'], '212 100% 27%');
});

test('toHslChannel 은 H S% L% 채널로 반올림한다', () => {
  assert.equal(toHslChannel('hsl(212 100% 45%)'), '212 100% 45%');
  assert.equal(toHslChannel('#006be6'), '212 100% 45%');
});

test('맨 채널 문자열도 입력으로 받는다(hsl 래핑)', () => {
  // 토큰 단일 출처가 채널 포맷이라 프리셋·기본값을 채널로 들고 다닐 수 있어야 한다.
  assert.equal(deriveScale('0 0% 98%')['500'], '0 0% 98%'); // zinc darkPrimary(거의 흰색)
});

test('hex 입력도 동일하게 파생한다', () => {
  assert.equal(deriveScale('#006be6')['500'], '212 100% 45%');
});
