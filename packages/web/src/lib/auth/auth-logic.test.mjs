import test from 'node:test';
import assert from 'node:assert/strict';
import { loginRequiredError, loginFailureKey, csrfHeaders } from './auth-logic.ts';

// 로그인·CSRF 순수 로직 — 빈 입력 검증·실패 상태 매핑·쓰기 전용 헤더.
// 실행: web/ 에서  node --experimental-strip-types --test lib/auth/auth-logic.test.mjs

test('loginRequiredError: 둘 다 있으면 통과(null)', () => {
  assert.equal(loginRequiredError({ loginId: 'admin', password: 'pw' }), null);
});

test('loginRequiredError: 한쪽이라도 비면 required (공백 아이디 포함)', () => {
  assert.equal(loginRequiredError({ loginId: '', password: 'pw' }), 'required');
  assert.equal(loginRequiredError({ loginId: 'admin', password: '' }), 'required');
  assert.equal(loginRequiredError({ loginId: '   ', password: 'pw' }), 'required');
});

test('loginFailureKey: 423=locked · 401=invalid · 그 외=network', () => {
  assert.equal(loginFailureKey(423), 'locked');
  assert.equal(loginFailureKey(401), 'invalid');
  assert.equal(loginFailureKey(0), 'network'); // 연결 실패(상태 없음)
  assert.equal(loginFailureKey(500), 'network');
});

test('csrfHeaders: 쓰기 메서드 + 토큰일 때만 X-CSRF-Token 동봉', () => {
  assert.deepEqual(csrfHeaders('POST', 'abc'), { 'X-CSRF-Token': 'abc' });
  assert.deepEqual(csrfHeaders('patch', 'abc'), { 'X-CSRF-Token': 'abc' }); // 대소문자 무관
  assert.deepEqual(csrfHeaders('DELETE', 'abc'), { 'X-CSRF-Token': 'abc' });
});

test('csrfHeaders: 읽기거나 토큰이 없으면 헤더 0', () => {
  assert.deepEqual(csrfHeaders('GET', 'abc'), {});
  assert.deepEqual(csrfHeaders('HEAD', 'abc'), {});
  assert.deepEqual(csrfHeaders('POST', ''), {}); // 토큰 없음(인증 미도입 호스트)
});
