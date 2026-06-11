import { INestApplication } from '@nestjs/common';
import { AddressInfo } from 'net';

/**
 * 인증 통합 테스트의 HTTP 헬퍼 — 실제 리슨 중인 Nest 앱에 fetch 로 세션 쿠키·CSRF 헤더를 주고받는다.
 * supertest 없이 Node 내장 fetch 만 쓴다(의존성 0) — 세션 라운드트립을 실제 HTTP 로 실측하기 위한 것.
 */

/** 한 사용자의 인증된 HTTP 세션 — 쿠키와 CSRF 토큰을 함께 들고 다닌다. */
export interface HttpSession {
  cookie: string;
  csrf: string;
}

/** 앱을 임의 포트로 리슨시키고 베이스 URL 을 돌려준다. */
export async function listen(app: INestApplication): Promise<string> {
  await app.listen(0);
  const { port } = app.getHttpServer().address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

/** JSON 요청 한 번 — 세션 쿠키·CSRF 헤더는 선택. 응답 status 와 파싱된 body 를 돌려준다. */
export async function call(
  base: string,
  method: string,
  path: string,
  options: { session?: HttpSession; body?: unknown; cookie?: string } = {},
): Promise<{ status: number; body: any; setCookie: string[] }> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const cookie = options.cookie ?? options.session?.cookie;
  if (cookie) headers.cookie = cookie;
  if (options.session?.csrf) headers['x-csrf-token'] = options.session.csrf;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, setCookie: res.headers.getSetCookie() };
}

/** 로그인해 세션 쿠키와 CSRF 토큰을 얻는다 — 실패하면 테스트가 즉시 드러나게 던진다. */
export async function login(base: string, loginId: string, password: string): Promise<HttpSession> {
  const res = await call(base, 'POST', '/auth/login', { body: { loginId, password } });
  if (res.status !== 200) {
    throw new Error(`로그인 실패(status=${res.status}): ${JSON.stringify(res.body)}`);
  }
  const cookie = res.setCookie.map((c) => c.split(';')[0]).join('; ');
  const me = await call(base, 'GET', '/auth/me', { cookie });
  if (me.status !== 200) throw new Error(`/auth/me 실패(status=${me.status})`);
  return { cookie, csrf: me.body.csrfToken };
}
