import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dispatchCellAction,
  hasCellAction,
  parseButtonFormat,
  registerCellAction,
} from './cell-actions.ts';

// 셀 버튼 액션 레지스트리 순수 모델 — 등록/판정/디스패치와 gridFormat 파싱만 본다(React 없음).

test('parseButtonFormat 은 action:label 을 가르고 라벨의 콜론을 보존한다', () => {
  assert.deepEqual(parseButtonFormat('role-accounts:담당 계정'), { action: 'role-accounts', label: '담당 계정' });
  // 라벨에 콜론이 더 있어도 첫 콜론만 가른다.
  assert.deepEqual(parseButtonFormat('open:A:B'), { action: 'open', label: 'A:B' });
  // 콜론 없으면 action 만, 라벨은 빈값.
  assert.deepEqual(parseButtonFormat('refresh'), { action: 'refresh', label: '' });
  assert.deepEqual(parseButtonFormat(null), { action: '', label: '' });
});

test('registerCellAction 등록 후 hasCellAction true·dispatchCellAction 이 값으로 핸들러를 부른다', () => {
  let got = null;
  assert.equal(hasCellAction('test-open'), false);
  registerCellAction('test-open', (value) => {
    got = value;
  });
  assert.equal(hasCellAction('test-open'), true);
  dispatchCellAction('test-open', 'role-42');
  assert.equal(got, 'role-42');
  // 미등록 액션 디스패치는 조용히 무시(throw 0).
  assert.doesNotThrow(() => dispatchCellAction('nope', 'x'));
});
