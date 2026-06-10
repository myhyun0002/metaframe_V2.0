import test from 'node:test';
import assert from 'node:assert/strict';
import { codeMapToOptions, toOptions } from './option-sources.ts';

// 원격 옵션 소스 어댑터의 응답 정규화(순수 매핑) 검증 — fetch 없이 매핑·폴백 규칙만 본다.
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/field-types/option-sources.test.mjs
test('codeMapToOptions: 그룹의 코드값을 선택지로 — 코드값=value·표시명=label·rank 순서 보존', () => {
  const codes = {
    sample_status: [
      { name: 'active', description: '활성', rank: 10 },
      { name: 'paused', description: '중지', rank: 20 },
    ],
  };
  assert.deepEqual(codeMapToOptions(codes, 'sample_status'), [
    { value: 'active', label: '활성' },
    { value: 'paused', label: '중지' },
  ]);
});

test('codeMapToOptions: 응답에 없는 그룹은 빈 선택지(미시드·오타 — 화면은 빈 상태 안내)', () => {
  assert.deepEqual(codeMapToOptions({}, 'nope'), []);
});

test('toOptions: value/label 행 배열을 선택지로 정규화한다(숫자 value 도 문자열로)', () => {
  assert.deepEqual(toOptions([{ value: 'a', label: 'A' }, { value: 10, label: '열' }]), [
    { value: 'a', label: 'A' },
    { value: '10', label: '열' },
  ]);
});

test('toOptions: 배열이 아닌 응답·형상 깨진 행·빈 value 는 버린다(화면이 죽지 않게)', () => {
  assert.deepEqual(toOptions(null), []);
  assert.deepEqual(toOptions({ value: 'a' }), []); // 객체 1개(배열 아님)
  assert.deepEqual(toOptions(['문자열행', null, { label: 'value 없음' }, { value: 'ok', label: 'OK' }]), [
    { value: 'ok', label: 'OK' },
  ]);
});
