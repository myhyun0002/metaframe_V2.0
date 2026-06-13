import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LAYOUT_PREFERENCES,
  normalizeLayoutPreferences,
  SIDEBAR_DRAG_MIN,
  SIDEBAR_DRAG_MAX,
} from './preferences.ts';

// 레이아웃 프리퍼런스 정규화 순수 검증 — 저장값 방어(깨진 값→기본)와 사이드바 폭 클램프.
// 실행: web/ 에서  node --experimental-strip-types --test src/lib/layout/preferences.test.mjs

test('빈/깨진 입력은 기본값으로 정규화된다', () => {
  assert.deepEqual(normalizeLayoutPreferences(undefined), DEFAULT_LAYOUT_PREFERENCES);
  assert.deepEqual(normalizeLayoutPreferences({}), DEFAULT_LAYOUT_PREFERENCES);
  const bad = normalizeLayoutPreferences({
    layout: 'nope',
    headerMode: 'x',
    contentCompact: 'huge',
    sidebarCollapsed: 'yes',
    sidebarExpandOnHover: 1,
    sidebarWidth: 'wide',
  });
  assert.equal(bad.layout, DEFAULT_LAYOUT_PREFERENCES.layout);
  assert.equal(bad.headerMode, DEFAULT_LAYOUT_PREFERENCES.headerMode);
  assert.equal(bad.contentCompact, DEFAULT_LAYOUT_PREFERENCES.contentCompact);
  assert.equal(bad.sidebarCollapsed, DEFAULT_LAYOUT_PREFERENCES.sidebarCollapsed);
  assert.equal(bad.sidebarExpandOnHover, DEFAULT_LAYOUT_PREFERENCES.sidebarExpandOnHover);
  assert.equal(bad.sidebarWidth, DEFAULT_LAYOUT_PREFERENCES.sidebarWidth);
});

test('사이드바 폭은 드래그 한계로 클램프된다', () => {
  assert.equal(normalizeLayoutPreferences({ sidebarWidth: 9999 }).sidebarWidth, SIDEBAR_DRAG_MAX);
  assert.equal(normalizeLayoutPreferences({ sidebarWidth: 1 }).sidebarWidth, SIDEBAR_DRAG_MIN);
});

test('유효한 값은 그대로 보존한다', () => {
  const ok = normalizeLayoutPreferences({
    layout: 'mixed-nav',
    headerMode: 'auto-scroll',
    contentCompact: 'compact',
    sidebarCollapsed: true,
    sidebarExpandOnHover: false,
    sidebarWidth: 280,
  });
  assert.deepEqual(ok, {
    layout: 'mixed-nav',
    headerMode: 'auto-scroll',
    contentCompact: 'compact',
    sidebarCollapsed: true,
    sidebarExpandOnHover: false,
    sidebarWidth: 280,
  });
});

test('기본값은 기존 셸과 같은 좌측 사이드바 배치 — Provider 부착해도 기본 모양 익숙', () => {
  assert.equal(DEFAULT_LAYOUT_PREFERENCES.layout, 'sidebar-nav');
  assert.equal(DEFAULT_LAYOUT_PREFERENCES.headerMode, 'fixed');
  assert.equal(DEFAULT_LAYOUT_PREFERENCES.contentCompact, 'wide');
  assert.equal(DEFAULT_LAYOUT_PREFERENCES.sidebarWidth, 224);
});
