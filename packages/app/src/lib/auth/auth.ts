import type { AuthPrincipal } from '../api/meta-types';

/**
 * 앱 인증 클라이언트 — 로그인·로그아웃·현재 사용자 조회의 단일 지점(웹 auth 의 모바일 대응).
 *
 * 무엇: 백엔드 세션 인증(/auth/login·/auth/logout·/auth/me)을 브라우저 fetch 로 친다.
 * 역할: 세션 쿠키를 cross-origin 으로 싣고(credentials include), 쓰기(login/logout)에 CSRF 토큰을 동봉한다.
 *       인증을 안 켠 호스트는 /auth/me 가 404 라 토큰이 빈 값이고 헤더가 0 으로 떨어진다(미도입 파리티).
 * 운영: 앱 부팅 시 me() 로 세션을 확인해 미인증이면 로그인 화면으로 보낸다. CSRF 토큰은 /auth/me 에서
 *       한 번 받아 캐시하고, 로그인/로그아웃으로 세션이 바뀌면 비운다.
 */
export interface AuthClient {
  // 현재 로그인 사용자(없으면 null). 인증 미도입 호스트도 null.
  me(): Promise<AuthPrincipal | null>;
  // 로그인 — 성공 시 principal, 실패 시 throw(호출부가 사유 메시지 표시).
  login(loginId: string, password: string): Promise<AuthPrincipal>;
  logout(): Promise<void>;
}

/** /auth/me 응답 중 앱이 쓰는 필드(principal·CSRF 토큰). */
interface MeResponse {
  principal?: AuthPrincipal;
  csrfToken?: string;
}

/**
 * 기본 인증 클라이언트 — 백엔드 세션 인증을 그대로 소비한다.
 * CSRF 토큰은 /auth/me 에서 받아 캐시하고, 세션이 바뀌면(login/logout) 캐시를 비운다.
 */
export function createSessionAuthClient(apiBaseUrl: string): AuthClient {
  const base = apiBaseUrl.replace(/\/+$/, '');
  // CSRF 토큰 1회 로드 캐시 — 동시 쓰기가 와도 /auth/me 를 한 번만 친다.
  let csrfPromise: Promise<string> | null = null;

  // /auth/me 를 친다 — principal·csrfToken 을 함께 받는다. 미인증/미도입은 응답으로 구분한다.
  const fetchMe = async (): Promise<MeResponse | null> => {
    try {
      const res = await fetch(`${base}/auth/me`, { credentials: 'include', cache: 'no-store' });
      if (!res.ok) return null; // 401(미인증) 또는 404(미도입) — 둘 다 로그인 안 된 상태로 본다.
      return (await res.json()) as MeResponse;
    } catch {
      return null;
    }
  };

  const getCsrf = (): Promise<string> => {
    if (!csrfPromise) csrfPromise = fetchMe().then((me) => me?.csrfToken ?? '');
    return csrfPromise;
  };

  // 쓰기 요청 — CSRF 헤더(토큰 있으면)와 세션 쿠키를 싣는다.
  const write = async (path: string, body?: unknown): Promise<Response> => {
    const token = await getCsrf();
    return fetch(`${base}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'X-CSRF-Token': token } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  };

  return {
    async me() {
      return (await fetchMe())?.principal ?? null;
    },
    async login(loginId, password) {
      const res = await write('/auth/login', { loginId, password });
      if (!res.ok) {
        // 잠금(423)·자격 불일치(401) 등 — 호출부가 사유를 표시하도록 상태를 담아 던진다.
        throw new LoginError(res.status);
      }
      csrfPromise = null; // 세션이 새로 생겼으니 토큰 캐시를 비운다(다음 쓰기에 새 토큰).
      const me = await fetchMe();
      if (!me?.principal) throw new LoginError(401);
      return me.principal;
    },
    async logout() {
      await write('/auth/logout');
      csrfPromise = null; // 세션이 끝났으니 토큰 캐시를 비운다.
    },
  };
}

/** 로그인 실패 — HTTP 상태를 담아 호출부가 잠금(423)·자격 불일치(401)를 구분해 안내한다. */
export class LoginError extends Error {
  constructor(readonly status: number) {
    super(`로그인 실패: HTTP ${status}`);
    this.name = 'LoginError';
  }
}
