import { NextResponse, type NextRequest } from 'next/server';

/**
 * 로그인 게이트 골격(STUB) — 미로그인 접근을 /login 으로 보내는 자리만 잡아둔 미들웨어.
 *
 * 역할: 모든 화면 요청이 이 게이트를 지나며, 로그인 판정이 거짓이면 /login 으로 리다이렉트한다.
 * 운영(STUB): 실제 세션·로그인 폼·사용자 저장소·인증 방식은 아직 결정 전(baseline H — 별도 설계)이라,
 *  지금은 항상 로그인 상태로 간주해 전부 통과한다(동작 변화 0). 실제 인증이 들어오면 isAuthenticated
 *  판정만 교체하면 게이트가 작동한다.
 */

// STUB: 항상 로그인 간주 — 실제 판정(세션 쿠키 검증 등)은 인증 설계(baseline H)에서 교체한다.
function isAuthenticated(_request: NextRequest): boolean {
  return true;
}

export function middleware(request: NextRequest) {
  // 미로그인 → /login 으로(로그인 화면 자신은 제외해 리다이렉트 루프 방지).
  if (!isAuthenticated(request) && request.nextUrl.pathname !== '/login') {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

// 정적 자산·Next 내부 경로는 게이트를 안 거친다(화면 요청만 판정).
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'],
};
