import {
  isLockedNow,
  lockRemainingMinutes,
  PASSWORD_MAX_LENGTH,
  passwordPolicyError,
  reachesLockThreshold,
} from './password-policy';

describe('passwordPolicyError', () => {
  it('최소 길이 미만이면 행동 가능한 사유를 돌려준다', () => {
    expect(passwordPolicyError('1234567', 8)).toContain('8자 이상');
  });

  it('최소 길이 이상·최대 길이 이하면 통과(null)', () => {
    expect(passwordPolicyError('12345678', 8)).toBeNull();
    expect(passwordPolicyError('a'.repeat(PASSWORD_MAX_LENGTH), 8)).toBeNull();
  });

  it('최대 길이(해시 DoS 상한)를 넘으면 거부한다', () => {
    expect(passwordPolicyError('a'.repeat(PASSWORD_MAX_LENGTH + 1), 8)).toContain(
      `${PASSWORD_MAX_LENGTH}자 이하`,
    );
  });
});

describe('isLockedNow · lockRemainingMinutes', () => {
  const now = new Date('2026-06-11T00:00:00Z');

  it('잠금 시각이 없으면 잠기지 않았다', () => {
    expect(isLockedNow(null, now)).toBe(false);
    expect(lockRemainingMinutes(null, now)).toBe(0);
  });

  it('잠금 해제 시각 전이면 잠겨 있고 남은 분을 올림으로 계산한다', () => {
    const until = new Date('2026-06-11T00:14:01Z');
    expect(isLockedNow(until, now)).toBe(true);
    expect(lockRemainingMinutes(until, now)).toBe(15);
  });

  it('잠금 해제 시각이 지나면 자동 해제다', () => {
    const until = new Date('2026-06-10T23:59:59Z');
    expect(isLockedNow(until, now)).toBe(false);
    expect(lockRemainingMinutes(until, now)).toBe(0);
  });
});

describe('reachesLockThreshold', () => {
  it('임계 도달·초과면 잠근다', () => {
    expect(reachesLockThreshold(5, 5)).toBe(true);
    expect(reachesLockThreshold(6, 5)).toBe(true);
  });

  it('임계 미만이면 잠그지 않는다', () => {
    expect(reachesLockThreshold(4, 5)).toBe(false);
  });
});
