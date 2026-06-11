import { buildStorageKey, isValidStorageKey } from './storage-key';

describe('storage-key (순수)', () => {
  it('buildStorageKey: 테넌트/파일 식별자를 {domainId}/{fileId} 로 잇는다', () => {
    expect(buildStorageKey(7, '2b1c9e4a-0000-4000-8000-000000000001')).toBe(
      '7/2b1c9e4a-0000-4000-8000-000000000001',
    );
  });

  it('isValidStorageKey: 코드 생성 형식(숫자/16진수·하이픈)만 통과한다', () => {
    expect(isValidStorageKey('7/2b1c9e4a-0000-4000-8000-000000000001')).toBe(true);
    expect(isValidStorageKey('1/abcdef0123456789')).toBe(true);
  });

  it('isValidStorageKey: 경로 주입·루트 이탈·빈 키는 거부한다(방어)', () => {
    expect(isValidStorageKey('../etc/passwd')).toBe(false);
    expect(isValidStorageKey('7/..')).toBe(false);
    expect(isValidStorageKey('abc/def')).toBe(false); // domain 이 숫자 아님
    expect(isValidStorageKey('7/UPPER')).toBe(false); // 대문자(16진수 아님)
    expect(isValidStorageKey('')).toBe(false);
    expect(isValidStorageKey('7')).toBe(false); // 슬래시 없음
  });
});
