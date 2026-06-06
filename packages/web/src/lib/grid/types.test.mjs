import test from 'node:test';
import assert from 'node:assert/strict';
import { toEnvelope, envelopeValues, deserializeByColType } from './types.ts';

// 읽기 평면 행을 드래프트 봉투로 감싸는 순수 어댑터 검증 — origin=values 복제·serverId=idField 값.
// 실행: web/ 에서  node --experimental-strip-types --test lib/grid/types.test.mjs
test('toEnvelope: 읽기 행을 origin=values 복제·serverId=idField 로 감싼다', () => {
  const row = { id: 'abc', brandName: '나이키', searchVolume: 12000 };
  const env = toEnvelope(row, 'id');

  assert.equal(env.serverId, 'abc'); // idField 값이 serverId 로 박힌다
  assert.deepEqual(env.values, row); // 현재 값 = 원본 행 값
  assert.deepEqual(env.origin, row); // origin = 로드 시점 값(= values 와 동일)
  assert.notEqual(env.values, row); // 원본 행을 공유하지 않고 얕게 복제한다
  assert.notEqual(env.origin, env.values); // origin 도 별도 복제(이후 편집이 origin 을 오염하지 않게)
  assert.equal(env.clientId, undefined); // 읽기 봉투는 클라 id 없음
  assert.equal(env.deleted, undefined);
});

// 숫자 식별자는 문자열 serverId 로 정규화, 식별자가 없으면 serverId 미지정.
test('toEnvelope: 숫자 id 는 문자열화, id 없으면 serverId 미지정', () => {
  assert.equal(toEnvelope({ id: 42 }, 'id').serverId, '42');
  assert.equal(toEnvelope({ name: 'x' }, 'id').serverId, undefined);
});

// 역변환 — 봉투에서 현재 값 묶음만 그대로 꺼낸다.
test('envelopeValues: 봉투의 values 를 그대로 돌려준다', () => {
  const env = toEnvelope({ id: 'a', n: '1' }, 'id');
  assert.equal(envelopeValues(env), env.values);
});

// 커밋 와이어 역직렬화 — colType 이 직렬화 권위(code-combo 의 commitValue 가 이 규칙을 공유).
test('deserializeByColType: number 컬럼은 코드값 문자열을 숫자로, 빈값은 null 로 되돌린다', () => {
  assert.equal(deserializeByColType('10', 'number'), 10); // '10'(STATUS 코드값) → 10
  assert.equal(deserializeByColType('', 'number'), null); // 빈값 = 값 없음 확정
  assert.equal(deserializeByColType(' 20 ', 'number'), 20); // 공백 허용
});

test('deserializeByColType: number 가 아니면 셀 값 그대로 보낸다', () => {
  assert.equal(deserializeByColType('SELLING', 'string'), 'SELLING'); // 문자열 코드값 그대로
  assert.equal(deserializeByColType('10', undefined), '10'); // colType 미상 = 변환 안 함
  assert.equal(deserializeByColType('', 'string'), '');
});
