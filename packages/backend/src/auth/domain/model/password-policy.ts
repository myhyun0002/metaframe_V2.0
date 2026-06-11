/**
 * 비밀번호 정책·계정 잠금 판정 순수 함수 — 인증 도메인의 규칙 계산(부수효과·I/O 없음).
 *
 * 무엇: 새 비밀번호의 길이 정책 검사와, 실패 카운터/잠금 시각으로 "지금 잠겨 있는가·이번 실패로
 *       잠가야 하는가"를 판정한다. 임계값(최소 길이·실패 횟수·잠금 시간)은 호출자가 환경설정에서
 *       읽어 인자로 넘긴다 — 이 모듈은 환경을 모른다.
 * 운영: 로그인 전략(검증·잠금)과 계정 생성(시드·관리)이 같은 함수를 쓴다 — 정책 규칙의 단일 출처.
 */

// 비밀번호 최대 길이 — 해시 입력 비용 상한(긴 입력으로 해시 연산을 부풀리는 DoS 차단). 튜닝값이 아닌 고정 제약.
export const PASSWORD_MAX_LENGTH = 128;

/**
 * 새 비밀번호의 정책 위반 사유를 돌려준다 — 통과하면 null. 사유 문구는 사용자에게 그대로 보여도
 * 되는 행동 가능한 한국어다(무엇이 왜 안 되고 어떻게 고치나).
 */
export function passwordPolicyError(password: string, minLength: number): string | null {
  if (password.length < minLength) {
    return `비밀번호가 너무 짧아요. ${minLength}자 이상으로 정해 주세요.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `비밀번호가 너무 길어요. ${PASSWORD_MAX_LENGTH}자 이하로 정해 주세요.`;
  }
  return null;
}

/** 계정이 지금 잠겨 있는지 — 잠금 해제 시각이 있고 아직 지나지 않았으면 true(지났으면 자동 해제). */
export function isLockedNow(lockedUntil: Date | null, now: Date): boolean {
  return lockedUntil !== null && lockedUntil.getTime() > now.getTime();
}

/** 이번 실패까지 누적한 연속 실패 횟수가 잠금 임계에 도달했는지. */
export function reachesLockThreshold(failedCount: number, threshold: number): boolean {
  return failedCount >= threshold;
}

/** 잠금 해제까지 남은 시간(분, 올림) — 잠금 안내 문구(약 N분 후 재시도)에 쓴다. 잠금이 아니면 0. */
export function lockRemainingMinutes(lockedUntil: Date | null, now: Date): number {
  if (!isLockedNow(lockedUntil, now)) return 0;
  return Math.ceil((lockedUntil!.getTime() - now.getTime()) / 60_000);
}
