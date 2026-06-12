import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fileCategory,
  fileDisplayText,
  fileUrl,
  humanFileSize,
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

test('parseFileEnvelope: sizeBytes 는 유한한 숫자만 옵셔널로 받는다(옛 envelope 호환)', () => {
  assert.deepEqual(parseFileEnvelope(JSON.stringify({ fileId: 'f1', name: 'a', mime: 'image/png', sizeBytes: 2048 })), {
    fileId: 'f1',
    name: 'a',
    mime: 'image/png',
    sizeBytes: 2048,
  });
  // sizeBytes 없으면 키 자체가 없다(파리티 — 옛 envelope 와 deepEqual 동일).
  assert.equal('sizeBytes' in parseFileEnvelope(JSON.stringify({ fileId: 'f2', name: 'a', mime: 'x' })), false);
  // 비숫자·무한대는 무시한다.
  assert.equal('sizeBytes' in parseFileEnvelope(JSON.stringify({ fileId: 'f3', sizeBytes: 'big' })), false);
});

test('humanFileSize: 바이트를 인간친화 단위로(B·KB·MB) — 양수만, 그 외 빈 문자열', () => {
  assert.equal(humanFileSize(512), '512 B');
  assert.equal(humanFileSize(2048), '2 KB');
  assert.equal(humanFileSize(1024 * 1024 * 2.3), '2.3 MB');
  assert.equal(humanFileSize(0), '0 B');
  assert.equal(humanFileSize(-1), '');
  assert.equal(humanFileSize(undefined), '');
  assert.equal(humanFileSize(Infinity), '');
});

test('fileCategory: MIME 을 종류로 분류(아이콘 매핑의 단일 출처)', () => {
  assert.equal(fileCategory('image/png'), 'image');
  assert.equal(fileCategory('application/pdf'), 'document');
  assert.equal(fileCategory('text/plain'), 'document');
  assert.equal(fileCategory('application/vnd.ms-excel'), 'spreadsheet');
  assert.equal(fileCategory('text/csv'), 'spreadsheet');
  assert.equal(fileCategory('application/json'), 'code');
  assert.equal(fileCategory('application/zip'), 'archive');
  assert.equal(fileCategory('audio/mpeg'), 'audio');
  assert.equal(fileCategory('video/mp4'), 'video');
  assert.equal(fileCategory('application/octet-stream'), 'file');
  assert.equal(fileCategory(''), 'file');
});
