import test from 'node:test';
import assert from 'node:assert/strict';
import { refDisplay, arrayItems } from './display-ref.ts';

// 참조 표시 해석 — 행의 `${col}__display` 동반 키로 표시명 우선·원본 폴백을 판정하는 순수 규칙 검증.
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/display-ref.test.mjs
test('refDisplay: 표시명이 있으면 표시명을 보이고 원본은 툴팁(title)으로 남긴다', () => {
  const row = { brandId: 'b-001', brandId__display: '에이스 브랜드' };
  assert.deepEqual(refDisplay(row, 'brandId'), { value: '에이스 브랜드', title: 'b-001' });
});

test('refDisplay: 표시명이 null(참조 미매칭)이면 원본 식별자로 폴백한다(정보 손실 0)', () => {
  const row = { brandId: 'b-zzz', brandId__display: null };
  assert.deepEqual(refDisplay(row, 'brandId'), { value: 'b-zzz' });
});

test('refDisplay: __display 동반 키가 없는 비참조 컬럼은 원본 그대로 통과한다(title 없음)', () => {
  assert.deepEqual(refDisplay({ name: '항목 A' }, 'name'), { value: '항목 A' });
  // 원본이 null 인 셀도 그대로(빈칸 렌더는 타입 def 소관)
  assert.deepEqual(refDisplay({ name: null }, 'name'), { value: null });
});

test('refDisplay: 숫자 원본도 툴팁은 문자열로 정규화한다', () => {
  const row = { categoryId: 42, categoryId__display: '식품' };
  assert.deepEqual(refDisplay(row, 'categoryId'), { value: '식품', title: '42' });
});

// 배열 다값 분해 — JSON 저장 형태·참조 표시 콤마 문자열·깨진 값 폴백 검증.
test('arrayItems: JSON 문자열 배열(비참조 저장 형태)은 원소 칩으로 분해한다', () => {
  assert.deepEqual(arrayItems('["v1","v2","v3"]'), ['v1', 'v2', 'v3']);
  assert.deepEqual(arrayItems('[1,2]'), ['1', '2']); // 숫자 원소도 문자열 칩으로
});

test('arrayItems: 콤마 문자열(참조 배열 표시명 인라인)은 콤마로 분해한다', () => {
  assert.deepEqual(arrayItems('에이스, 베스트, 클래식'), ['에이스', '베스트', '클래식']);
});

test('arrayItems: 깨진 JSON 은 원본 1개로 폴백한다(표시가 깨지지 않게)', () => {
  assert.deepEqual(arrayItems('["v1",'), ['["v1",']);
  // JSON 모양이지만 배열이 아닌 값도 원본 1개 폴백
  assert.deepEqual(arrayItems('[object]'), ['[object]']);
});

test('arrayItems: 빈 값은 빈 목록(칩 0개), 콤마 없는 평문은 1개 칩', () => {
  assert.deepEqual(arrayItems(null), []);
  assert.deepEqual(arrayItems(undefined), []);
  assert.deepEqual(arrayItems(''), []);
  assert.deepEqual(arrayItems('단일값'), ['단일값']);
});

test('arrayItems: 실제 배열 값이 오면 원소를 그대로 문자열 칩으로 쓴다', () => {
  assert.deepEqual(arrayItems(['a', 'b']), ['a', 'b']);
});
