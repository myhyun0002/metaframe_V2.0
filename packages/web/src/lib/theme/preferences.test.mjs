import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_PREFERENCES,
  normalizeThemePreferences,
  FONT_SIZE_MIN,
  FONT_SIZE_MAX,
} from './preferences.ts';

// 프리퍼런스 정규화 순수 검증 — 저장값 방어(깨진 값→기본)와 범위 클램프.
// 포인트 컬러 해석(resolvePrimaryColor)은 프리셋 데이터 옆에 있어 presets.test.mjs 가 본다.
// 실행: web/ 에서  node --test lib/theme/preferences.test.mjs

test('빈/깨진 입력은 기본값으로 정규화된다', () => {
  assert.deepEqual(normalizeThemePreferences(undefined), DEFAULT_THEME_PREFERENCES);
  assert.deepEqual(normalizeThemePreferences({}), DEFAULT_THEME_PREFERENCES);
  const bad = normalizeThemePreferences({ mode: 'nope', radius: 'x', fontSize: null, colorPrimary: '' });
  assert.equal(bad.mode, DEFAULT_THEME_PREFERENCES.mode);
  assert.equal(bad.radius, DEFAULT_THEME_PREFERENCES.radius);
  assert.equal(bad.fontSize, DEFAULT_THEME_PREFERENCES.fontSize);
  assert.equal(bad.colorPrimary, DEFAULT_THEME_PREFERENCES.colorPrimary);
});

test('radius 는 0~1, fontSize 는 범위로 클램프된다', () => {
  assert.equal(normalizeThemePreferences({ radius: 5 }).radius, 1);
  assert.equal(normalizeThemePreferences({ radius: -3 }).radius, 0);
  assert.equal(normalizeThemePreferences({ fontSize: 100 }).fontSize, FONT_SIZE_MAX);
  assert.equal(normalizeThemePreferences({ fontSize: 1 }).fontSize, FONT_SIZE_MIN);
});

test('유효한 값은 그대로 보존한다', () => {
  const ok = normalizeThemePreferences({
    builtinType: 'violet',
    colorPrimary: '245 82% 67%',
    mode: 'dark',
    radius: 0.75,
    fontSize: 18,
  });
  assert.deepEqual(ok, {
    builtinType: 'violet',
    colorPrimary: '245 82% 67%',
    mode: 'dark',
    radius: 0.75,
    fontSize: 18,
  });
});

test('기본값은 현재 정적 토큰과 같은 라이트·블루 포인트 — Provider 부착해도 기본 상태는 무변경', () => {
  assert.equal(DEFAULT_THEME_PREFERENCES.mode, 'light');
  assert.equal(DEFAULT_THEME_PREFERENCES.builtinType, 'default');
  assert.equal(DEFAULT_THEME_PREFERENCES.colorPrimary, '212 100% 45%');
});
