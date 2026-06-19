import test from 'node:test';
import assert from 'node:assert/strict';
import { optionLabelOf, resolveCellText } from './value-resolver.ts';

// 값→라벨 변환 단일 출처 — 코드값이 편집·읽기·readonly·상세·검색칩 전 상황에서 같은 라벨로 보이는지.
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/value-resolver.test.mjs

const OPTS = [
  { value: 'SELLING', label: '판매중' },
  { value: 'STOP', label: '중지' },
];

test('optionLabelOf: 매칭되면 라벨', () => {
  assert.equal(optionLabelOf('SELLING', OPTS), '판매중');
});

test('optionLabelOf: 미매칭은 원값 문자열', () => {
  assert.equal(optionLabelOf('GONE', OPTS), 'GONE');
  assert.equal(optionLabelOf(10, undefined), '10');
});

test('optionLabelOf: null/undefined 는 빈 문자열', () => {
  assert.equal(optionLabelOf(null, OPTS), '');
  assert.equal(optionLabelOf(undefined, OPTS), '');
});

test('resolveCellText: options 매칭이면 라벨(코드콤보 초기값·readonly 셀 동일 경로)', () => {
  assert.equal(resolveCellText('STOP', { mode: 'read', options: OPTS }), '중지');
  assert.equal(resolveCellText('STOP', { mode: 'draft', options: OPTS }), '중지');
});

test('resolveCellText: 미매칭 코드값은 원값(미등록 안내는 호출측 몫)', () => {
  assert.equal(resolveCellText('GONE', { mode: 'read', options: OPTS }), 'GONE');
});

test('resolveCellText: read number 포맷은 천단위', () => {
  assert.equal(resolveCellText(1234567, { mode: 'read', format: 'number' }), '1,234,567');
  // draft 모드나 포맷 미지정은 원값
  assert.equal(resolveCellText(1234567, { mode: 'draft', format: 'number' }), '1234567');
});

test('resolveCellText: 빈/없음은 빈 문자열', () => {
  assert.equal(resolveCellText('', { mode: 'read' }), '');
  assert.equal(resolveCellText(null, { mode: 'read' }), '');
  assert.equal(resolveCellText(undefined, { mode: 'read' }), '');
});
