import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import { IS_PUBLIC_KEY } from './public.decorator';

/**
 * 인증 전역 가드 — AuthModule 을 켠 호스트의 모든 라우트를 로그인 뒤로 옮긴다(opt-in 강제 지점).
 *
 * 역할: @Public 라우트만 익명 허용하고, 그 외에는 미들웨어가 바인딩한 principal 의 존재를 요구한다.
 *       세션 없음·만료·테넌트 불일치·삭제된 계정이 전부 "principal 없음" 한 가지로 수렴해 401 이다.
 * 운영: AuthModule 미도입 호스트에는 이 가드 자체가 없다 — 현행 무인증 그대로(비파괴 기본값).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    if (this.principals.get()) return true;
    throw new UnauthorizedException(
      '로그인이 필요해요. POST /auth/login 으로 로그인한 뒤 세션 쿠키와 함께 다시 요청해 주세요.',
    );
  }
}
