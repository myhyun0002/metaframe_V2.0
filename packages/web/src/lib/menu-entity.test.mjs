import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectPermissionScreens,
  collectScreenMenus,
  entityOfMenu,
  menuCrudKey,
  menuPermissionBase,
} from './menu-entity.ts';

// 메뉴↔엔티티 환원 순수 모델 — resourceUrl→엔티티, 트리 평탄화, 권한 키 생성만 본다(React 없음).
// 실행: web/ 에서  node --experimental-strip-types --test lib/menu-entity.test.mjs

test('entityOfMenu 는 /data/{entity} 에서 엔티티를 뽑고 형식이 아니면 null', () => {
  assert.equal(entityOfMenu({ resourceUrl: '/data/sample_report' }), 'sample_report');
  assert.equal(entityOfMenu({ resourceUrl: '/data/sample_report?q=1' }), 'sample_report');
  assert.equal(entityOfMenu({ resourceUrl: '/data/sample_report/options/x' }), 'sample_report');
  assert.equal(entityOfMenu({ resourceUrl: null }), null);
  assert.equal(entityOfMenu({ resourceUrl: '/dashboard' }), null);
});

test('menuCrudKey 는 {entity}:{action} 형식(백엔드 계약)', () => {
  assert.equal(menuCrudKey('sample_report', 'read'), 'sample_report:read');
  assert.equal(menuCrudKey('sample_report', 'delete'), 'sample_report:delete');
});

test('collectScreenMenus 는 resourceUrl 있는 메뉴만 깊이 순서로 평탄화한다', () => {
  const tree = [
    {
      id: 'g1',
      label: '그룹',
      resourceUrl: null, // 그룹 노드 — 제외
      children: [
        { id: 's1', label: '리포트', resourceUrl: '/data/report', children: [] },
        { id: 's2', label: '주문', resourceUrl: '/data/order', children: [] },
      ],
    },
    { id: 'home', label: '홈', resourceUrl: null, children: [] }, // 커스텀 화면 — 제외
  ];
  const screens = collectScreenMenus(tree);
  assert.deepEqual(
    screens.map((s) => ({ entity: s.entity, depth: s.depth })),
    [
      { entity: 'report', depth: 1 },
      { entity: 'order', depth: 1 },
    ],
  );
});

test('menuPermissionBase 는 데이터→entity·시스템 SCREEN→name·그룹→null', () => {
  assert.equal(
    menuPermissionBase({ resourceUrl: '/data/order', menuType: 'SCREEN', name: 'orders' }),
    'order',
  );
  assert.equal(menuPermissionBase({ resourceUrl: null, menuType: 'SCREEN', name: 'accounts' }), 'accounts');
  assert.equal(menuPermissionBase({ resourceUrl: null, menuType: 'MENU', name: 'settings' }), null);
});

test('collectPermissionScreens 는 모든 SCREEN(데이터·시스템) 을 평탄화하고 그룹은 행에서 뺀다', () => {
  const tree = [
    {
      id: 'g1',
      name: 'settings',
      label: '설정',
      menuType: 'MENU',
      resourceUrl: null,
      authority: null,
      children: [
        {
          id: 's1',
          name: 'orders',
          label: '주문',
          menuType: 'SCREEN',
          resourceUrl: '/data/order',
          authority: ['viewer'],
          children: [],
        },
        {
          id: 's2',
          name: 'accounts',
          label: '계정',
          menuType: 'SCREEN',
          resourceUrl: null,
          authority: ['@admin'],
          children: [],
        },
      ],
    },
  ];
  const screens = collectPermissionScreens(tree);
  assert.deepEqual(
    screens.map((s) => ({ base: s.base, isData: s.isData, depth: s.depth })),
    [
      { base: 'order', isData: true, depth: 1 },
      { base: 'accounts', isData: false, depth: 1 },
    ],
  );
  // authority 가 행에 실려 조회 토글 초기 상태를 만든다.
  assert.deepEqual(screens[0].authority, ['viewer']);
});
