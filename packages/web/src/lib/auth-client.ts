import { csrfHeaders } from '@metaframe/web/lib/auth/auth-logic';

/**
 * 브라우저 인증 클라이언트 — same-origin `/api/*` 프록시로 백엔드를 치는 쓰기 경로의 단일 지점(§3.5·§7.2).
 *
 * 역할: ① 쓰기 요청(POST/PATCH/PUT/DELETE)에 CSRF 토큰(X-CSRF-Token)을 자동 동봉한다 — 화면 코드는
 *       토큰을 신경 쓰지 않는다(쓰기 클라이언트 한 곳이 처리·ADR 0054 ④). ② 401(미인증) 응답이면
 *       /login 으로 보낸다(브라우저 fetch 게이트). ③ 로그인/로그아웃 호출을 제공한다.
 * 운영: 쿠키는 same-origin 이라 자동 동봉되고 Set-Cookie 도 프록시를 통과한다(배선 변경 0). CSRF 토큰은
 *       GET /api/auth/me 에서 한 번 받아 캐시한다 — 인증을 안 켠 호스트는 /auth/me 가 없어(404) 토큰이
 *       빈 값이고, csrfHeaders 가 헤더를 0 으로 떨어뜨려 기존 무인증 동작과 같다(파리티).
 */

// CSRF 토큰 1회 로드 캐시 — 여러 쓰기가 동시에 와도 /auth/me 를 한 번만 친다(재로그인 시 invalidate).
let csrfTokenPromise: Promise<string> | null = null;

/** GET /api/auth/me 로 현재 세션의 CSRF 토큰을 받는다. 미인증(401)은 로그인 이동, 미도입(404 등)은 빈 토큰. */
async function fetchCsrfToken(): Promise<string> {
  let res: Response;
  try {
    res = await fetch('/api/auth/me', { cache: 'no-store' });
  } catch {
    return '';
  }
  if (res.status === 401) {
    redirectToLogin();
    return '';
  }
  if (!res.ok) return ''; // 인증 미도입 호스트(/auth/me 없음) — CSRF 불필요.
  try {
    const body = (await res.json()) as { csrfToken?: unknown };
    return typeof body.csrfToken === 'string' ? body.csrfToken : '';
  } catch {
    return '';
  }
}

function getCsrfToken(): Promise<string> {
  if (!csrfTokenPromise) csrfTokenPromise = fetchCsrfToken();
  return csrfTokenPromise;
}

/** 토큰 캐시를 비운다 — 로그인/로그아웃으로 세션(=토큰)이 바뀌었을 때, 또는 CSRF 403 재시도 직전. */
function invalidateCsrfToken(): void {
  csrfTokenPromise = null;
}

/** 현재 경로를 next 로 실어 로그인 화면으로 보낸다 — 로그인 후 보던 화면으로 복귀시킨다. */
export function redirectToLogin(): void {
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.href = `/login?next=${next}`;
}

/**
 * 브라우저 쓰기/읽기의 단일 fetch — 쓰기에 CSRF 헤더를 얹고, 401 은 로그인으로 보낸다.
 * CSRF 403(토큰이 낡음 — 재로그인 등)은 토큰을 새로 받아 한 번만 재시도한다.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const token = method === 'GET' || method === 'HEAD' ? '' : await getCsrfToken();
  const res = await fetch(input, { ...init, headers: { ...init.headers, ...csrfHeaders(method, token) } });
  if (res.status === 401) {
    redirectToLogin();
    return res;
  }
  if (res.status === 403 && token) {
    invalidateCsrfToken();
    const fresh = await getCsrfToken();
    if (fresh && fresh !== token) {
      return fetch(input, { ...init, headers: { ...init.headers, ...csrfHeaders(method, fresh) } });
    }
  }
  return res;
}

/** 로그인 결과 — status(200=성공·401·423·0=연결 실패)와 서버 안내 문구(423 의 남은 시간 등). */
export interface LoginResult {
  status: number;
  message?: string;
}

/**
 * 로컬 로그인(POST /api/auth/login) — 성공 시 세션 쿠키가 프록시로 내려오고 CSRF 캐시를 비운다.
 * 로그인은 @Public(CSRF 면제)이라 apiFetch 를 거치지 않고 직접 POST 한다. 실패는 호출측이 status 로 안내(§7.6).
 */
export async function login(loginId: string, password: string): Promise<LoginResult> {
  let res: Response;
  try {
    res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ strategy: 'local', loginId, password }),
    });
  } catch {
    return { status: 0 }; // 연결 실패(백엔드 미실행 등)
  }
  if (res.ok) {
    invalidateCsrfToken(); // 새 세션의 새 토큰을 다음 쓰기에서 받도록.
    return { status: 200 };
  }
  let message: string | undefined;
  try {
    const body = (await res.json()) as { message?: unknown };
    if (typeof body.message === 'string') message = body.message;
  } catch {
    // 본문이 JSON 이 아니면 status 만으로 안내한다.
  }
  return { status: res.status, message };
}

/** 로그아웃(POST /api/auth/logout) — 멱등. 인증 미도입(404)이어도 무시하고 토큰 캐시만 비운다. */
export async function logout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // 연결 실패여도 화면은 로그인으로 이동한다(호출측이 처리).
  }
  invalidateCsrfToken();
}
