/**
 * 계정 잠금 상태를 알리는 도메인 에러 — 인증 전략이 던지고 HTTP 어댑터가 423 으로 매핑한다.
 *
 * 무엇: "지금 잠겨 있어 인증을 시도조차 안 했다"는 결과. 일반 실패(null 반환 — 단일 문구 401)와
 *       달리 사용자에게 남은 시간을 안내해야 해서 별도 신호로 구분한다.
 * 운영: 로컬 전략(연속 실패 잠금)이 던지는 것이 baseline 이고, L2 전략도 같은 에러로 잠금을 알릴 수 있다.
 */
export class AccountLockedError extends Error {
  constructor(
    /** 잠금 해제까지 남은 시간(분, 올림) — 안내 문구(약 N분 후 재시도)에 쓴다. */
    readonly remainingMinutes: number,
  ) {
    super(`계정이 잠겨 있어요. 약 ${remainingMinutes}분 후 다시 시도해 주세요.`);
    this.name = 'AccountLockedError';
  }
}
