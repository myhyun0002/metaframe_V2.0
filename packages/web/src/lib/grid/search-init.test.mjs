import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialFilterValues,
  mergeInitValues,
  resetPatch,
  clearedPatchValue,
} from './search-init.ts';

// 검색 초기값(searchInitVal) 합성 규칙 — URL 권위 > initValue. 단일 출처에서 4 경로 파생.
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/search-init.test.mjs

// like(단일 키)에 초기값 'SELLING', range(between 2키)는 초기값 없음, eq 는 초기값 빈문자(미적용).
const FILTERS = [
  { name: 'status', label: '상태', widget: 'select', op: 'eq', keys: ['status'], initValue: 'SELLING' },
  { name: 'rank', label: '순서', widget: 'range', op: 'between', keys: ['rank_gte', 'rank_lte'], initValue: 'X' },
  { name: 'memo', label: '메모', widget: 'text', op: 'like', keys: ['memo'], initValue: '' },
  { name: 'note', label: '노트', widget: 'text', op: 'like', keys: ['note'], initValue: null },
];

test('mergeInitValues: URL 키 부재면 initValue 를 기본으로 적용', () => {
  const out = mergeInitValues({}, FILTERS);
  assert.deepEqual(out, { status: 'SELLING', rank_gte: 'X' }); // 하한 키에만, 빈/null 초기값은 미적용
});

test('mergeInitValues: URL 키 존재(빈 문자열 포함)면 URL 권위 — initValue 무시', () => {
  // status 를 명시 'BUY' → URL 권위
  assert.deepEqual(mergeInitValues({ status: 'BUY' }, FILTERS), { status: 'BUY', rank_gte: 'X' });
  // status 를 명시 빈('?status=') → 필터 없음(initValue 로 되살아나지 않는다)
  assert.deepEqual(mergeInitValues({ status: '' }, FILTERS), { rank_gte: 'X' });
});

test('mergeInitValues: initValue 빈/null 은 미적용', () => {
  const out = mergeInitValues({}, [FILTERS[2], FILTERS[3]]);
  assert.deepEqual(out, {}); // memo(빈)·note(null) 둘 다 적용 안 됨
});

test('initialFilterValues: between 류는 keys[0](하한)에만 initValue', () => {
  const out = initialFilterValues(FILTERS);
  assert.deepEqual(out, { status: 'SELLING', rank_gte: 'X' }); // rank_lte 에는 안 들어간다
});

test('resetPatch: initValue 있는 하한 키→initValue, 그 외 키→null', () => {
  const out = resetPatch(FILTERS);
  assert.deepEqual(out, {
    status: 'SELLING', // 초기값 복귀
    rank_gte: 'X', // 하한 키 초기값
    rank_lte: null, // 상한 키는 초기값 없음 → 제거
    memo: null, // 빈 초기값 → 제거
    note: null, // null 초기값 → 제거
  });
});

test('clearedPatchValue: 초기값 있는 키→명시 빈(""), 없으면 null', () => {
  assert.equal(clearedPatchValue(FILTERS[0], 'status'), ''); // initValue 有 → 명시 빈
  assert.equal(clearedPatchValue(FILTERS[1], 'rank_gte'), ''); // 하한 키 initValue 有 → 명시 빈
  assert.equal(clearedPatchValue(FILTERS[1], 'rank_lte'), null); // 상한 키는 초기값 없음 → 키 제거
  assert.equal(clearedPatchValue(FILTERS[2], 'memo'), null); // 빈 초기값 → 키 제거
  assert.equal(clearedPatchValue(FILTERS[3], 'note'), null); // null 초기값 → 키 제거
});
