import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupSourceOf } from './lookup.ts';

// lookup 팝업 소스 해석 — refUrl 우선·refEntity 파생·미설정 null(I-43 refUrl 소생).
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/lookup.test.mjs

test('refUrl 이 있으면 그 원격 URL 을 그대로', () => {
  assert.deepEqual(
    lookupSourceOf({ refUrl: '/remote/pick', refValueField: 'code', refDisplayField: 'name' }),
    { resourceUrl: '/remote/pick', valueField: 'code', displayField: 'name' },
  );
});

test('refUrl 이 없으면 refEntity 로 /data/:entity 파생', () => {
  assert.deepEqual(lookupSourceOf({ refEntity: 'product', refValueField: 'sku', refDisplayField: 'title' }), {
    resourceUrl: '/data/product',
    valueField: 'sku',
    displayField: 'title',
  });
});

test('value/display 미지정 폴백 — value=id·display=value', () => {
  assert.deepEqual(lookupSourceOf({ refEntity: 'product' }), {
    resourceUrl: '/data/product',
    valueField: 'id',
    displayField: 'id',
  });
});

test('refUrl·refEntity 둘 다 없으면 null(참조 메타 미설정)', () => {
  assert.equal(lookupSourceOf({}), null);
  assert.equal(lookupSourceOf({ refUrl: '  ', refEntity: '' }), null);
});
