export const AUTH_CONFIG = Symbol('AUTH_CONFIG');

/**
 * 인증 모듈 설정 — 세션·쿠키·비밀번호 정책·잠금 임계의 단일 정의(환경마다 달라지는 튜닝값).
 *
 * 운영: 컴포지션 루트(AuthModule)가 환경변수에서 1회 조립해 주입한다 — 서비스·어댑터는 환경을 모른다.
 */
export interface AuthConfig {
  /** 세션 쿠키 서명 비밀키(env SESSION_SECRET — 필수). 값은 절대 로그·응답에 노출하지 않는다. */
  sessionSecret: string;
  /** 세션 rolling idle 만료(초, env AUTH_SESSION_TTL_SECONDS, 기본 3600) — 요청마다 연장된다. */
  sessionTtlSeconds: number;
  /** 세션 쿠키 Secure 플래그(env AUTH_COOKIE_SECURE, 기본 false — 로컬 http dev). 운영(https)은 true. */
  cookieSecure: boolean;
  /** 비밀번호 최소 길이(env AUTH_PASSWORD_MIN_LENGTH, 기본 8). 최대 길이는 고정 제약(정책 모듈). */
  passwordMinLength: number;
  /** 연속 로그인 실패 잠금 임계(env AUTH_LOCK_THRESHOLD, 기본 5). */
  lockThreshold: number;
  /** 잠금 지속 시간(초, env AUTH_LOCK_DURATION_SECONDS, 기본 900 = 15분). */
  lockDurationSeconds: number;
}

/** 양의 정수 env 값 — 없거나 형식이 아니면 기본값. */
function intEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/**
 * 환경변수에서 인증 설정을 조립한다 — AuthModule 임포트(=인증 opt-in) 시점에 1회 호출된다.
 * SESSION_SECRET 누락은 조용한 약한 비밀키 대신 무엇을 넣을지 안내하며 부팅을 막는다.
 */
export function buildAuthConfigFromEnv(): AuthConfig {
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    throw new Error(
      'SESSION_SECRET 환경변수가 필요해요(세션 쿠키 서명 키). .env 에 충분히 긴 무작위 문자열을 넣어 주세요. ' +
        "예: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
  }
  return {
    sessionSecret,
    sessionTtlSeconds: intEnv('AUTH_SESSION_TTL_SECONDS', 3600),
    cookieSecure: process.env.AUTH_COOKIE_SECURE === 'true',
    passwordMinLength: intEnv('AUTH_PASSWORD_MIN_LENGTH', 8),
    lockThreshold: intEnv('AUTH_LOCK_THRESHOLD', 5),
    lockDurationSeconds: intEnv('AUTH_LOCK_DURATION_SECONDS', 900),
  };
}
