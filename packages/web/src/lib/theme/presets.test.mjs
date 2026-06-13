import test from 'node:test';
import assert from 'node:assert/strict';
import { findPreset, resolvePrimaryColor, BUILTIN_THEME_PRESETS } from './presets.ts';

// 프리셋 테이블·포인트 컬러 해석 순수 검증 — 라이트/다크에서 어떤 색이 --primary 로 들어갈지 고정한다.
// 이 색이 색 파생(colors.test)으로 들어가 화면 토큰이 되므로, 둘이 합쳐 설정→토큰 매핑(死메타0)을 묶는다.
// 실행: web/ 에서  node --test lib/theme/presets.test.mjs

test('14 프리셋 + custom 이 데이터 테이블로 존재한다(분기 아님)', () => {
  assert.equal(BUILTIN_THEME_PRESETS.length, 15);
  assert.equal(BUILTIN_THEME_PRESETS.at(-1).type, 'custom');
  assert.equal(findPreset('default')?.color, '212 100% 45%');
  assert.equal(findPreset('nope'), undefined);
});

test('custom 프리셋은 colorPrimary 를 그대로 쓴다(라이트·다크 동일)', () => {
  const prefs = { builtinType: 'custom', colorPrimary: '300 80% 50%' };
  assert.equal(resolvePrimaryColor(prefs, false), '300 80% 50%');
  assert.equal(resolvePrimaryColor(prefs, true), '300 80% 50%');
});

test('일반 프리셋은 라이트·다크 모두 preset.color (override 없음)', () => {
  const prefs = { builtinType: 'violet', colorPrimary: '' };
  assert.equal(resolvePrimaryColor(prefs, false), '245 82% 67%');
  assert.equal(resolvePrimaryColor(prefs, true), '245 82% 67%');
});

test('zinc 중립 프리셋은 라이트=어두운 색·다크=밝은 색으로 뒤집힌다', () => {
  const prefs = { builtinType: 'zinc', colorPrimary: '' };
  assert.equal(resolvePrimaryColor(prefs, false), '240 5.9% 10%'); // 라이트 primaryColor
  assert.equal(resolvePrimaryColor(prefs, true), '0 0% 98%'); // 다크 darkPrimaryColor
});

test('default 프리셋은 양쪽 모두 212 100% 45%(다크 override 없음)', () => {
  const prefs = { builtinType: 'default', colorPrimary: '212 100% 45%' };
  assert.equal(resolvePrimaryColor(prefs, false), '212 100% 45%');
  assert.equal(resolvePrimaryColor(prefs, true), '212 100% 45%');
});

test('알 수 없는 프리셋은 colorPrimary 로 폴백(엔진이 죽지 않음)', () => {
  const prefs = { builtinType: 'ghost', colorPrimary: '212 100% 45%' };
  assert.equal(resolvePrimaryColor(prefs, false), '212 100% 45%');
});
