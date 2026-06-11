/**
 * 인증된 사용자(principal)의 공유 표현 — 어떤 모듈이든 "지금 누가 요청하나"를 다룰 때 쓰는 평문 타입.
 *
 * 무엇: 로그인 전략이 인증 성공 시 돌려주는 신원 스냅샷. 세션·grants 캐시·감사 기록이 이 형태를 공유한다.
 * 운영: 비밀(해시·크레덴셜)은 절대 담지 않는다 — HTTP 응답(/auth/me)으로 그대로 나가도 안전한 값만.
 */
export interface AuthPrincipal {
  /** 사용자 행 식별자(users.id) — 세션·creator_id/updater_id 가 가리키는 값. */
  userId: string;
  /** 소속 테넌트(domains.id) — 세션 테넌트 바인딩 검증의 기준. */
  domainId: number;
  /** 로그인 아이디. */
  loginId: string;
  /** 표시 이름. */
  name: string;
}
