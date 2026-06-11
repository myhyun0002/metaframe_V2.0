import { Request } from 'express';
import { Session } from 'express-session';

// 세션 쿠키 이름 — 발급(미들웨어)과 만료(로그아웃)가 같은 이름을 봐야 해서 이름 붙은 상수로 둔다.
export const SESSION_COOKIE_NAME = 'mf.sid';

/**
 * 이 프레임워크가 세션에 싣는 페이로드 — 식별자와 CSRF 비밀값뿐이다(최소 원칙).
 * 역할/권한은 세션에 굽지 않는다 — grants 캐시가 권한 변경을 즉시 반영하게 하기 위해서다.
 */
export interface AuthSessionData {
  /** 로그인한 사용자(users.id). 없으면 미인증 세션. */
  userId?: string;
  /** 로그인한 사용자의 홈 테넌트(domains.id) — 권한 스냅샷 로드의 스코프. */
  domainId?: number;
  /**
   * super 가 현재 보고 있는 활성 테넌트(domains.id) — 데이터 요청이 스코프되는 도메인.
   * 로그인 시 홈으로 기본 설정되고, super 만 POST /super/active-domain 으로 바꾼다. 일반 사용자는 무시된다.
   */
  activeDomainId?: number;
  /** CSRF synchronizer 토큰(로그인 시 발급) — 쓰기 요청의 X-CSRF-Token 헤더와 대조한다. */
  csrfSecret?: string;
}

/** 세션이 붙은 요청 — express-session 미들웨어 통과 후의 형태(인증 어댑터 전용 타입 좁힘). */
export interface AuthRequest extends Request {
  session: Session & AuthSessionData;
}
