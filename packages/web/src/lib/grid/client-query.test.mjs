import test from 'node:test';
import assert from 'node:assert/strict';
import { applyClientGridQuery, filterSortRows } from './client-query.ts';

// master-detail 자식 그리드의 클라이언트 쿼리 검증 — 백엔드 applyGridQuery 와 같은 연산자·clamp 규칙.
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/client-query.test.mjs

const ROWS = [
  { id: 'a', name: 'left', description: '왼쪽', rank: 10 },
  { id: 'b', name: 'center', description: '가운데', rank: 20 },
  { id: 'c', name: 'right', description: '오른쪽', rank: 30 },
];

// 검색 위젯 명세(화이트리스트) — name=like·rank=between(_gte/_lte 2키).
const FILTERS = [
  { name: 'name', label: '코드값', widget: 'text', op: 'like', keys: ['name'], initValue: null },
  { name: 'rank', label: '순서', widget: 'range', op: 'between', keys: ['rank_gte', 'rank_lte'], initValue: null },
];

const QUERY = { filters: {}, sort: '', dir: 'asc', page: 1, size: 20 };

test('like 필터: 부분일치·대소문자 무시, 명세에 없는 키는 무시', () => {
  const { items, total } = applyClientGridQuery(ROWS, { ...QUERY, filters: { name: 'EFT', bogus: 'x' } }, FILTERS);
  assert.equal(total, 1);
  assert.equal(items[0].id, 'a');
});

test('between 필터: _gte/_lte 두 키가 수치 하한/상한으로 갈라진다', () => {
  const { items } = applyClientGridQuery(ROWS, { ...QUERY, filters: { rank_gte: '15', rank_lte: '25' } }, FILTERS);
  assert.deepEqual(items.map((r) => r.id), ['b']);
});

test('정렬: 숫자 컬럼 desc + 원본 불변', () => {
  const { items } = applyClientGridQuery(ROWS, { ...QUERY, sort: 'rank', dir: 'desc' }, FILTERS);
  assert.deepEqual(items.map((r) => r.rank), [30, 20, 10]);
  assert.equal(ROWS[0].id, 'a'); // 입력 배열은 그대로
});

test('페이지: 슬라이스 + 범위 초과 page 는 마지막 페이지로 clamp(빈 결과 아님)', () => {
  const page2 = applyClientGridQuery(ROWS, { ...QUERY, page: 2, size: 2 }, FILTERS);
  assert.deepEqual(page2.items.map((r) => r.id), ['c']);
  assert.equal(page2.total, 3);
  const over = applyClientGridQuery(ROWS, { ...QUERY, page: 99, size: 2 }, FILTERS);
  assert.deepEqual(over.items.map((r) => r.id), ['c']); // 마지막 페이지
});

test('filterSortRows: 페이지 무관 전량(내보내기 경로) — 필터+정렬만 적용', () => {
  const all = filterSortRows(ROWS, { filters: { name: 'e' }, sort: 'rank', dir: 'desc' }, FILTERS);
  assert.deepEqual(all.map((r) => r.id), ['b', 'a']); // 'e' 포함 2건을 rank desc 로
});
