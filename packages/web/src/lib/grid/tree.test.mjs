import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, visibleTreeRows, treeSearchKeep } from './tree.ts';

// 그리드 트리 모드 순수 계산 검증 — 평면→계층 펼침(depth)·접힘 시 자손 숨김·트리 검색(매치+조상 보존)·
// 고아/순환 parentId 안전. 死메타 방지: 토글·들여쓰기·검색이 실제로 동작함을 함수 단위로 못박는다.
// 실행: web/ 에서  node --experimental-strip-types --test src/lib/grid/tree.test.mjs

const id = (r) => r.id;
const parent = (r) => r.parentId;

// 정렬순서대로 부모 다음에 그 자식이 오는 평면 배열(메뉴 flatten 형태).
const rows = [
  { id: '1', parentId: null, name: 'a' },
  { id: '2', parentId: '1', name: 'a-1' },
  { id: '3', parentId: '2', name: 'a-1-1' },
  { id: '4', parentId: '1', name: 'a-2' },
  { id: '5', parentId: null, name: 'b' },
];

test('buildTree — 부모 다음에 자식, depth 부여, hasChildren 판정', () => {
  const tree = buildTree(rows, id, parent);
  assert.deepEqual(
    tree.map((n) => [n.row.id, n.depth, n.hasChildren]),
    [
      ['1', 0, true],
      ['2', 1, true],
      ['3', 2, false],
      ['4', 1, false],
      ['5', 0, false],
    ],
  );
});

test('buildTree — 부모가 rows 에 없으면(고아) 루트로 취급', () => {
  const orphan = [
    { id: '10', parentId: '999', name: 'orphan' }, // 999 부재
    { id: '11', parentId: '10', name: 'child' },
  ];
  const tree = buildTree(orphan, id, parent);
  assert.deepEqual(
    tree.map((n) => [n.row.id, n.depth]),
    [
      ['10', 0],
      ['11', 1],
    ],
  );
});

test('buildTree — 순환 참조여도 무한루프 없이 모든 행을 한 번씩 낸다', () => {
  const cyc = [
    { id: 'x', parentId: 'y' },
    { id: 'y', parentId: 'x' },
  ];
  const tree = buildTree(cyc, id, parent);
  assert.equal(tree.length, 2);
  assert.deepEqual(new Set(tree.map((n) => n.row.id)), new Set(['x', 'y']));
});

test('visibleTreeRows — 모두 펼침이면 전부 보인다', () => {
  const tree = buildTree(rows, id, parent);
  const expanded = new Set(['1', '2', '3', '4', '5']);
  assert.deepEqual(
    visibleTreeRows(tree, expanded, id).map((n) => n.row.id),
    ['1', '2', '3', '4', '5'],
  );
});

test('visibleTreeRows — 노드를 접으면 그 모든 자손이 숨는다', () => {
  const tree = buildTree(rows, id, parent);
  // '1' 만 접음 → 1 의 자손(2·3·4) 전부 숨고 형제 루트 5 는 남는다.
  const collapsed = new Set(['2', '3', '4', '5']); // 1 제외
  assert.deepEqual(
    visibleTreeRows(tree, collapsed, id).map((n) => n.row.id),
    ['1', '5'],
  );
});

test('visibleTreeRows — 중간 노드만 접으면 그 손자만 숨는다', () => {
  const tree = buildTree(rows, id, parent);
  // '2' 만 접음 → 2 의 자손(3)만 숨고 2 의 형제(4)·루트(5)는 보인다.
  const collapsed = new Set(['1', '3', '4', '5']); // 2 제외
  assert.deepEqual(
    visibleTreeRows(tree, collapsed, id).map((n) => n.row.id),
    ['1', '2', '4', '5'],
  );
});

test('treeSearchKeep — 매치 노드와 그 조상만 보존', () => {
  // 'a-1-1'(id 3) 매치 → 3·2·1 보존, 형제 4·다른 루트 5 는 제외.
  const keep = treeSearchKeep(rows, id, parent, (r) => r.name === 'a-1-1');
  assert.deepEqual(keep, new Set(['3', '2', '1']));
});

test('treeSearchKeep — 매치 0이면 빈 집합', () => {
  const keep = treeSearchKeep(rows, id, parent, () => false);
  assert.equal(keep.size, 0);
});
