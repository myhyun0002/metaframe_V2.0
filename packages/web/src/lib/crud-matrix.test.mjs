import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CRUD_MATRIX_ACTIONS,
  buildScreenMatrix,
  nonCrudKeys,
  parseCrudKey,
} from './crud-matrix.ts';

// 권한 매트릭스 순수 모델 — 권한 키를 화면(엔티티)×CRUD 격자/버튼 격자로 푸는 규칙만 본다(React 없음).
// 실행: web/ 에서  node --experimental-strip-types --test lib/crud-matrix.test.mjs

test('CRUD_MATRIX_ACTIONS 는 화면 격자 열 순서(C·R·U·D)', () => {
  assert.deepEqual([...CRUD_MATRIX_ACTIONS], ['create', 'read', 'update', 'delete']);
});

test('parseCrudKey: CRUD 동작 접미사 키만 {entity, action} 으로 푼다', () => {
  assert.deepEqual(parseCrudKey('orders:read'), { entity: 'orders', action: 'read' });
  assert.deepEqual(parseCrudKey('orders:delete'), { entity: 'orders', action: 'delete' });
});

test('parseCrudKey: CRUD 가 아닌 키·형식 밖 키는 null', () => {
  assert.equal(parseCrudKey('btn:secured'), null); // secured 는 CRUD 동작 아님
  assert.equal(parseCrudKey('rows:own'), null);
  assert.equal(parseCrudKey('nokeys'), null); // 콜론 없음
  assert.equal(parseCrudKey(':read'), null); // 엔티티 없음
  assert.equal(parseCrudKey('orders:'), null); // 동작 없음
});

test('parseCrudKey: 콜론이 여럿이면 마지막 콜론 기준(엔티티에 콜론 허용)', () => {
  assert.deepEqual(parseCrudKey('ns:orders:update'), { entity: 'ns:orders', action: 'update' });
});

test('buildScreenMatrix: 엔티티별로 동작 키를 묶고 엔티티명 오름차순 정렬', () => {
  const rows = buildScreenMatrix([
    'orders:read',
    'orders:create',
    'accounts:read',
    'btn:secured', // CRUD 아님 → 제외
  ]);
  assert.deepEqual(rows, [
    { entity: 'accounts', keys: { read: 'accounts:read' } },
    { entity: 'orders', keys: { read: 'orders:read', create: 'orders:create' } },
  ]);
});

test('nonCrudKeys: CRUD 아닌 키만 골라 오름차순', () => {
  assert.deepEqual(
    nonCrudKeys(['orders:read', 'btn:secured', 'it:run', 'orders:create']),
    ['btn:secured', 'it:run'],
  );
});
