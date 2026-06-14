import test from 'node:test';
import assert from 'node:assert/strict';
import { canFor, grantableActions, grantableScreens, toPermissionPrincipal } from './can.ts';

// can() 범용 게이팅의 순수 코어 — base 자동 결합·플래그 질의·리터럴 키·super 우회.
// 실행: web/ 에서  node --experimental-strip-types --test lib/auth/can.test.mjs

/** 테스트용 컨텍스트 한 벌 — 보유 키 배열을 Set 으로 감싼다. */
function ctx({ isSuper = false, isAdmin = false, keys = [], base = null } = {}) {
  return { isSuper, isAdmin, permissionKeys: new Set(keys), base };
}

test("canFor: CRUD 토큰은 base 와 결합해 보유 키만 true", () => {
  const c = ctx({ keys: ['widget:delete', 'widget:read'], base: 'widget' });
  assert.equal(canFor(c, 'delete'), true);
  assert.equal(canFor(c, 'read'), true);
  assert.equal(canFor(c, 'create'), false); // widget:create 없음
  assert.equal(canFor(c, 'update'), false);
});

test("canFor: base 없으면 CRUD 토큰은 false(死메타 방지)", () => {
  const c = ctx({ keys: ['widget:delete'], base: null });
  assert.equal(canFor(c, 'delete'), false);
  assert.equal(canFor(c, 'read'), false);
});

test("canFor: ':' 포함 리터럴 키는 결합 없이 보유 여부로 질의", () => {
  const c = ctx({ keys: ['report:export'], base: 'widget' });
  assert.equal(canFor(c, 'report:export'), true);
  assert.equal(canFor(c, 'report:import'), false); // 미보유
});

test("canFor: super 플래그 질의 — super=true·admin=false(정확 식별)", () => {
  assert.equal(canFor(ctx({ isSuper: true }), 'super'), true);
  assert.equal(canFor(ctx({ isAdmin: true }), 'super'), false);
  assert.equal(canFor(ctx({}), 'super'), false);
});

test("canFor: admin 플래그 질의 — admin 또는 super 면 true", () => {
  assert.equal(canFor(ctx({ isAdmin: true }), 'admin'), true);
  assert.equal(canFor(ctx({ isSuper: true }), 'admin'), true); // super 도 admin
  assert.equal(canFor(ctx({}), 'admin'), false);
});

test("canFor: super 는 전 권한 우회(키·base 없어도 CRUD·리터럴 true)", () => {
  const c = ctx({ isSuper: true, base: 'widget' }); // 키 0
  assert.equal(canFor(c, 'delete'), true);
  assert.equal(canFor(c, 'report:export'), true);
  // base 없어도 super 는 CRUD true(우회가 死메타 분기보다 앞)
  assert.equal(canFor(ctx({ isSuper: true, base: null }), 'delete'), true);
});

test("canFor: 비-super 는 보유 키만 true(admin 도 우회 없음)", () => {
  const c = ctx({ isAdmin: true, keys: ['widget:read'], base: 'widget' });
  assert.equal(canFor(c, 'read'), true);
  assert.equal(canFor(c, 'delete'), false); // admin 이라도 키 없으면 false
});

test("canFor: 알 수 없는 토큰(CRUD·리터럴·플래그 아님)은 false", () => {
  assert.equal(canFor(ctx({ base: 'widget' }), 'wibble'), false);
  assert.equal(canFor(ctx({ isSuper: true, base: 'widget' }), 'wibble'), false); // super 라도 의미 없는 토큰은 false
});

test("grantableActions: 비-super 는 보유 `{base}:{action}` 동작만(순서 보존)", () => {
  const p = ctx({ isAdmin: true, keys: ['widget:read', 'widget:update'] });
  assert.deepEqual(grantableActions('widget', p), ['read', 'update']);
  assert.deepEqual(grantableActions('other', p), []); // 다른 base 키 없음
});

test("grantableActions: super 는 전 동작(키 없어도 전체)", () => {
  assert.deepEqual(grantableActions('widget', ctx({ isSuper: true })), [
    'read',
    'create',
    'update',
    'delete',
  ]);
});

test("grantableScreens: 비-super 는 부여 가능한 동작이 있는 화면만(보유 칸 0 숨김)", () => {
  const p = ctx({ isAdmin: true, keys: ['a:read', 'b:delete'] });
  const screens = [{ base: 'a' }, { base: 'b' }, { base: 'c' }];
  assert.deepEqual(grantableScreens(screens, p), [{ base: 'a' }, { base: 'b' }]); // c 는 숨김
});

test("grantableScreens: super 는 전체 화면", () => {
  const screens = [{ base: 'a' }, { base: 'b' }];
  assert.deepEqual(grantableScreens(screens, ctx({ isSuper: true })), screens);
});

test("toPermissionPrincipal: null(미인증/미도입)이면 빈 권한·우회 없음", () => {
  const p = toPermissionPrincipal(null);
  assert.equal(p.isSuper, false);
  assert.equal(p.isAdmin, false);
  assert.equal(p.permissionKeys.size, 0);
});

test("toPermissionPrincipal: me 에서 플래그·권한 키 셋을 단일 출처로 추출", () => {
  const p = toPermissionPrincipal({
    principal: { isSuper: false, isAdmin: true },
    permissions: ['widget:read', 'widget:create'],
  });
  assert.equal(p.isSuper, false);
  assert.equal(p.isAdmin, true);
  assert.equal(p.permissionKeys.has('widget:read'), true);
  assert.equal(p.permissionKeys.has('widget:create'), true);
  assert.equal(p.permissionKeys.size, 2);
});
