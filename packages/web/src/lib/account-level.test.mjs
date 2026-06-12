import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_LEVELS, levelOf } from './account-level.ts';

// 계정 권한레벨(web) 순수 모델 — 플래그→레벨 환원 규칙만 본다(React 없음).
// 실행: web/ 에서  node --experimental-strip-types --test lib/account-level.test.mjs

test('ACCOUNT_LEVELS 는 normal·admin·super 순서', () => {
  assert.deepEqual([...ACCOUNT_LEVELS], ['normal', 'admin', 'super']);
});

test('levelOf 는 super 를 admin 보다 우선해 환원한다', () => {
  assert.equal(levelOf({ isSuper: true, isAdmin: true }), 'super');
  assert.equal(levelOf({ isSuper: true, isAdmin: false }), 'super');
  assert.equal(levelOf({ isSuper: false, isAdmin: true }), 'admin');
  assert.equal(levelOf({ isSuper: false, isAdmin: false }), 'normal');
});
