/**
 * 계정 권한레벨 — (is_super, is_admin) 플래그의 표현 계층(순수·부수효과 없음).
 *
 * 무엇: 계정의 두 플래그를 화면·와이어가 다루기 쉬운 하나의 레벨('normal'|'admin'|'super')로 환원하고,
 *       그 반대(레벨→플래그)도 한 곳에서 매핑한다. 새 DB 컬럼 없이 기존 플래그를 표현만 바꾼다.
 * 운영: super 영역(계정 목록·레벨 변경 HTTP)과 통합 계정 관리 화면이 이 단일 출처만 쓴다 — 플래그 조합을
 *       곳곳에서 해석하지 않게(분기 흩기 0). super 는 도메인 운영도 포함하므로 isAdmin 도 함께 true 다.
 */

/** 계정 권한레벨 — 일반(normal)·도메인 운영자(admin)·플랫폼 운영자(super). */
export type AccountLevel = 'normal' | 'admin' | 'super';

/** 선택 가능한 레벨 목록(화면 드롭다운·검증의 단일 출처). */
export const ACCOUNT_LEVELS: readonly AccountLevel[] = ['normal', 'admin', 'super'];

// 레벨 → 플래그 매핑(룩업 테이블 — 분기 대신 데이터). super 는 admin 권한도 포함한다(super ⊃ admin).
const FLAGS_BY_LEVEL: Record<AccountLevel, { isSuper: boolean; isAdmin: boolean }> = {
  normal: { isSuper: false, isAdmin: false },
  admin: { isSuper: false, isAdmin: true },
  super: { isSuper: true, isAdmin: true },
};

/** 플래그 → 레벨 — super 가 admin 보다 우선(가장 높은 레벨로 환원). */
export function levelOf(flags: { isSuper: boolean; isAdmin: boolean }): AccountLevel {
  if (flags.isSuper) return 'super';
  if (flags.isAdmin) return 'admin';
  return 'normal';
}

/** 레벨 → 설정할 플래그 한 쌍 — 레벨 변경 API 가 users 행에 그대로 쓴다. */
export function flagsForLevel(level: AccountLevel): { isSuper: boolean; isAdmin: boolean } {
  return FLAGS_BY_LEVEL[level];
}

/** 외부 입력(문자열)이 유효한 레벨인지 — HTTP 본문 검증의 단일 출처. */
export function isAccountLevel(value: unknown): value is AccountLevel {
  return typeof value === 'string' && value in FLAGS_BY_LEVEL;
}
