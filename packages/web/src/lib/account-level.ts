/**
 * 계정 권한레벨(web) — (isSuper, isAdmin) 플래그를 화면이 다루는 하나의 레벨로 환원하는 순수 모델.
 *
 * 무엇: 통합 계정 관리 화면이 계정 그리드의 레벨 배지·레벨 변경 select 에서 쓰는 단일 출처. 백엔드의 같은
 *       매핑(auth/domain/model/account-level)과 형상을 맞춘다 — web 은 HTTP 만 소비하므로 독립 정의한다.
 * 운영: 부수효과·I/O 없음(.test.mjs 로 검증). super 는 admin 권한도 포함하므로(super ⊃ admin) 레벨 우선순위는
 *       super > admin > normal 이다.
 */

/** 계정 권한레벨 — 일반·도메인 운영자(admin)·플랫폼 운영자(super). */
export type AccountLevel = 'normal' | 'admin' | 'super';

/** 선택 가능한 레벨 목록(레벨 변경 select 의 단일 출처). */
export const ACCOUNT_LEVELS: readonly AccountLevel[] = ['normal', 'admin', 'super'];

/** 플래그 → 레벨 — super 가 admin 보다 우선(가장 높은 레벨로 환원). */
export function levelOf(flags: { isSuper: boolean; isAdmin: boolean }): AccountLevel {
  if (flags.isSuper) return 'super';
  if (flags.isAdmin) return 'admin';
  return 'normal';
}
