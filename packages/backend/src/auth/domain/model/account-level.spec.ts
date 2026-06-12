import {
  ACCOUNT_LEVELS,
  flagsForLevel,
  isAccountLevel,
  levelOf,
} from './account-level';

describe('account-level — 플래그 ↔ 레벨 매핑(순수)', () => {
  it('levelOf 는 super 를 admin 보다 우선해 가장 높은 레벨로 환원한다', () => {
    expect(levelOf({ isSuper: true, isAdmin: true })).toBe('super');
    expect(levelOf({ isSuper: true, isAdmin: false })).toBe('super');
    expect(levelOf({ isSuper: false, isAdmin: true })).toBe('admin');
    expect(levelOf({ isSuper: false, isAdmin: false })).toBe('normal');
  });

  it('flagsForLevel 은 레벨을 플래그 한 쌍으로 풀고 super 는 admin 도 포함한다', () => {
    expect(flagsForLevel('normal')).toEqual({ isSuper: false, isAdmin: false });
    expect(flagsForLevel('admin')).toEqual({ isSuper: false, isAdmin: true });
    expect(flagsForLevel('super')).toEqual({ isSuper: true, isAdmin: true });
  });

  it('levelOf∘flagsForLevel 은 모든 레벨에서 항등이다', () => {
    for (const level of ACCOUNT_LEVELS) {
      expect(levelOf(flagsForLevel(level))).toBe(level);
    }
  });

  it('isAccountLevel 은 유효한 레벨만 통과시킨다', () => {
    expect(isAccountLevel('normal')).toBe(true);
    expect(isAccountLevel('admin')).toBe(true);
    expect(isAccountLevel('super')).toBe(true);
    expect(isAccountLevel('root')).toBe(false);
    expect(isAccountLevel('')).toBe(false);
    expect(isAccountLevel(undefined)).toBe(false);
    expect(isAccountLevel(1)).toBe(false);
  });
});
