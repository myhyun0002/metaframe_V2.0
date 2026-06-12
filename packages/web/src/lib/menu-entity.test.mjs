import test from 'node:test';
import assert from 'node:assert/strict';
import { collectScreenMenus, entityOfMenu, menuCrudKey } from './menu-entity.ts';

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
