/**
 * 인증된 사용자(principal)의 공유 표현 — 어떤 모듈이든 "지금 누가 요청하나"를 다룰 때 쓰는 평문 타입.
 *
 * 무엇: 로그인 전략이 인증 성공 시 돌려주는 신원 스냅샷. 세션·grants 캐시·감사 기록이 이 형태를 공유한다.
 * 운영: 비밀(해시·크레덴셜)은 절대 담지 않는다 — HTTP 응답(/auth/me)으로 그대로 나가도 안전한 값만.
 */
export interface AuthPrincipal {
  /** 사용자 행 식별자(users.id) — 세션·creator_id/updater_id 가 가리키는 값. */
  userId: string;
  /** 소속(홈) 테넌트(domains.id) — 세션 테넌트 바인딩 검증의 기준. super 는 활성 테넌트와 갈릴 수 있다. */
  domainId: number;
  /** 로그인 아이디. */
  loginId: string;
  /** 표시 이름. */
  name: string;
  /** 플랫폼 운영자 여부 — 도메인 cross-domain 관리·활성 도메인 전환 허용(데이터 격리는 그대로). */
  isSuper: boolean;
  /** 도메인 운영자 여부 — 자기 도메인 계정/역할/권한 관리 영역 진입(위임 경계 안). */
  isAdmin: boolean;
}
