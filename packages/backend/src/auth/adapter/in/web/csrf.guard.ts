import { timingSafeEqual } from 'crypto';
import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthRequest } from './auth-session';
import { IS_PUBLIC_KEY } from './public.decorator';

// 상태를 바꾸지 않는 메서드 — CSRF 대상이 아니다(OWASP 기준 safe methods).
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** 길이 차이로 던지지 않는 타이밍 안전 문자열 비교 — 길이가 다르면 즉시 불일치다. */
function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/**
 * CSRF 전역 가드 — 쓰기 요청(POST/PATCH/PUT/DELETE)의 X-CSRF-Token 헤더를 세션의 synchronizer
 * 토큰과 대조한다(SameSite=Lax 1차 방어 위의 2차 방어).
 *
 * 역할: 로그인 시 세션에 발급된 토큰(GET /auth/me 가 동봉)을 쓰기 클라이언트가 헤더로 되돌려야
 *       통과한다 — 타 사이트발 위조 쓰기는 토큰을 알 수 없어 403 이다. 비교는 타이밍 안전.
 * 운영: @Public 라우트(로그인 등 — 세션 발급 전)와 읽기 메서드는 건너뛴다. 불일치 안내는 무엇을
 *       어떻게 보내면 되는지까지 말한다(§7.6).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    if (SAFE_METHODS.has(request.method)) return true;

    const secret = request.session?.csrfSecret;
    const header = request.headers['x-csrf-token'];
    if (typeof secret === 'string' && typeof header === 'string' && safeEquals(header, secret)) {
      return true;
    }
    throw new ForbiddenException(
      'CSRF 토큰이 없거나 일치하지 않아요. GET /auth/me 로 csrfToken 을 받아 X-CSRF-Token 헤더로 함께 보내 주세요.',
    );
  }
}
