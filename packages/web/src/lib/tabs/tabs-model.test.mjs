import test from 'node:test';
import assert from 'node:assert/strict';
import {
  orderedTabs,
  addOrUpdateTab,
  removeTab,
  closeLeft,
  closeRight,
  closeOther,
  closeAll,
  togglePin,
  moveTab,
  neighborKeyAfterClose,
  tabDisableState,
} from './tabs-model.ts';

// 탭바 순수 모델 검증 — 정렬·추가/갱신·닫기류·고정·이동·이웃·컨텍스트 활성.
// 실행: web/ 에서  node --experimental-strip-types --test src/lib/tabs/tabs-model.test.mjs

const mk = (key, affix = false, order = 0) => ({
  key,
  path: key,
  fullPath: key,
  title: key,
  icon: 'default',
  affixTab: affix,
  affixOrder: order,
});

test('고정 탭은 순서대로 앞, 일반 탭은 삽입 순서 뒤', () => {
  const tabs = [mk('/a'), mk('/home', true, 0), mk('/b'), mk('/dash', true, -1)];
  assert.deepEqual(
    orderedTabs(tabs).map((t) => t.key),
    ['/dash', '/home', '/a', '/b'],
  );
});

test('addOrUpdate: 없으면 추가, 있으면 fullPath 갱신(중복 0)', () => {
  let tabs = [];
  tabs = addOrUpdateTab(tabs, { path: '/a', fullPath: '/a', title: 'A', icon: 'x' });
  tabs = addOrUpdateTab(tabs, { path: '/a', fullPath: '/a?p=2', title: 'A', icon: 'x' });
  assert.equal(tabs.length, 1);
  assert.equal(tabs[0].fullPath, '/a?p=2');
});

test('removeTab: 일반은 닫히고 고정은 안 닫힌다', () => {
  const tabs = [mk('/home', true), mk('/a')];
  assert.deepEqual(removeTab(tabs, '/a').map((t) => t.key), ['/home']);
  assert.deepEqual(removeTab(tabs, '/home').map((t) => t.key), ['/home', '/a']);
});

test('closeLeft/Right/Other/All: 고정 탭은 보존', () => {
  const tabs = [mk('/home', true), mk('/a'), mk('/b'), mk('/c')];
  assert.deepEqual(closeLeft(tabs, '/b').map((t) => t.key), ['/home', '/b', '/c']);
  assert.deepEqual(closeRight(tabs, '/b').map((t) => t.key), ['/home', '/a', '/b']);
  assert.deepEqual(closeOther(tabs, '/b').map((t) => t.key), ['/home', '/b']);
  assert.deepEqual(closeAll(tabs).map((t) => t.key), ['/home']);
});

test('togglePin: 고정↔해제', () => {
  const tabs = [mk('/a')];
  assert.equal(togglePin(tabs, '/a')[0].affixTab, true);
  assert.equal(togglePin(togglePin(tabs, '/a'), '/a')[0].affixTab, false);
});

test('moveTab: 정렬 순서 기준 재배치', () => {
  const tabs = [mk('/a'), mk('/b'), mk('/c')];
  assert.deepEqual(moveTab(tabs, 0, 2).map((t) => t.key), ['/b', '/c', '/a']);
});

test('neighborKeyAfterClose: 다음 우선, 없으면 이전', () => {
  const tabs = [mk('/a'), mk('/b'), mk('/c')];
  assert.equal(neighborKeyAfterClose(tabs, '/b'), '/c');
  assert.equal(neighborKeyAfterClose(tabs, '/c'), '/b');
});

test('tabDisableState: 고정 닫기 불가·끝 탭 닫기방향·새로고침 현재만', () => {
  const tabs = [mk('/home', true), mk('/a'), mk('/b')];
  const left = tabDisableState(tabs, '/a', '/a');
  assert.equal(left.disabledClose, false);
  assert.equal(left.disabledCloseLeft, true); // 왼쪽은 고정 탭뿐
  assert.equal(left.disabledCloseRight, false);
  assert.equal(left.disabledRefresh, false);
  const home = tabDisableState(tabs, '/home', '/a');
  assert.equal(home.disabledClose, true); // 고정
  assert.equal(home.disabledRefresh, true); // 현재 아님
});
