import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRefFieldMap, resolveLookupFill } from './lookup-fill.ts';

// lookup 선택 행 → 현재 행 다중 필드 채움(동명 자동 + ref_field_map 명시 우선·없는 컬럼/필드 무시).
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/lookup-fill.test.mjs

test('parseRefFieldMap — 빈/깨진 값은 null, 객체는 문자열 항목만', () => {
  assert.equal(parseRefFieldMap(null), null);
  assert.equal(parseRefFieldMap(''), null);
  assert.equal(parseRefFieldMap('   '), null);
  assert.equal(parseRefFieldMap('not json'), null);
  assert.equal(parseRefFieldMap('[1,2]'), null); // 배열은 매핑 아님
  assert.equal(parseRefFieldMap('{}'), null); // 빈 객체 = 매핑 없음
  assert.deepEqual(parseRefFieldMap('{"label":"name","n":3}'), { label: 'name' }); // 비문자열 항목 제외
  assert.deepEqual(parseRefFieldMap('{"a":"x","b":"y"}'), { a: 'x', b: 'y' });
});

test('동명 매칭 — 현재 그리드 컬럼과 선택 행에 같은 이름이 있는 것만', () => {
  const row = { id: 'u1', code: 'A', name: '알파', extra: 'z' };
  assert.deepEqual(resolveLookupFill(row, ['code', 'title', 'category']), { code: 'A' });
});

test('ref_field_map 우선 — 현재컬럼←팝업필드(이름 달라도)', () => {
  const row = { id: 'u1', code: 'A', name: '알파' };
  assert.deepEqual(resolveLookupFill(row, ['code', 'categoryLabel'], { categoryLabel: 'name' }), {
    code: 'A', // 동명 자동
    categoryLabel: '알파', // 명시 매핑
  });
});

test('명시 매핑이 동명보다 우선 — 같은 현재컬럼이면 매핑 값', () => {
  const row = { code: 'A', altCode: 'Z' };
  assert.deepEqual(resolveLookupFill(row, ['code'], { code: 'altCode' }), { code: 'Z' });
});

test('현재 그리드에 없는 컬럼·선택 행에 없는 필드는 무시', () => {
  const row = { name: '알파' };
  // 매핑이 가리키는 팝업 필드(missing)가 행에 없으면 그 항목은 건너뛴다.
  assert.deepEqual(resolveLookupFill(row, ['name', 'absent'], { ghost: 'name', name2: 'missing' }), {
    name: '알파', // 동명
  });
});
