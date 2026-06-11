import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fileDisplayText,
  fileUrl,
  isFileEnvelope,
  isImageMime,
  parseFileEnvelope,
} from './file-envelope.ts';

// file 필드타입 셀 값(envelope) 파싱·표시·판정 검증 — React 없이 순수 규칙만 본다.
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/file-envelope.test.mjs

test('parseFileEnvelope: 정상 envelope 를 파싱한다(fileId·name·mime)', () => {
  const v = JSON.stringify({ fileId: 'f1', name: '문서.pdf', mime: 'application/pdf' });
  assert.deepEqual(parseFileEnvelope(v), { fileId: 'f1', name: '문서.pdf', mime: 'application/pdf' });
});

test('parseFileEnvelope: name/mime 누락은 빈 문자열로 채운다(fileId 만 있으면 수용)', () => {
  assert.deepEqual(parseFileEnvelope(JSON.stringify({ fileId: 'f2' })), {
    fileId: 'f2',
    name: '',
    mime: '',
  });
});

test('parseFileEnvelope: 빈 값·깨진 JSON·fileId 없는 객체는 null(깨진 값 폴백)', () => {
  assert.equal(parseFileEnvelope(''), null);
  assert.equal(parseFileEnvelope('not-json'), null);
  assert.equal(parseFileEnvelope(JSON.stringify({ name: 'x' })), null);
  assert.equal(parseFileEnvelope(null), null);
  assert.equal(parseFileEnvelope(42), null);
});

test('isFileEnvelope: paste·validate 판정 — envelope 만 true', () => {
  assert.equal(isFileEnvelope(JSON.stringify({ fileId: 'f1', name: 'a', mime: 'image/png' })), true);
  assert.equal(isFileEnvelope('garbage'), false);
  assert.equal(isFileEnvelope(''), false);
});

test('fileDisplayText: 원본 파일명(envelope 아니면 원문 폴백·빈 값은 빈 문자열)', () => {
  assert.equal(fileDisplayText(JSON.stringify({ fileId: 'f1', name: 'pic.png', mime: 'image/png' })), 'pic.png');
  assert.equal(fileDisplayText('broken'), 'broken'); // 깨진 값 원문 폴백
  assert.equal(fileDisplayText(''), '');
  assert.equal(fileDisplayText(null), '');
});

test('fileDisplayText: name 이 비면 fileId 로 폴백한다', () => {
  assert.equal(fileDisplayText(JSON.stringify({ fileId: 'f9' })), 'f9');
});

test('fileUrl: same-origin /api 프록시 경로', () => {
  assert.equal(fileUrl('abc'), '/api/files/abc');
});

test('isImageMime: image/* 만 썸네일 분기', () => {
  assert.equal(isImageMime('image/png'), true);
  assert.equal(isImageMime('application/pdf'), false);
});
