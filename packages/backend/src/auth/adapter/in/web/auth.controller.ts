import { randomBytes } from 'crypto';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { Response } from 'express';
import { Session } from 'express-session';
import { AuthPrincipal } from '../../../../shared/auth/auth-principal';
import { AuthStrategyRegistry } from '../../../../shared/auth/auth-strategy';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import { AccountLockedError } from '../../../domain/model/account-locked-error';
import { AUTHORIZATION, Authorization } from '../../../application/port/in/authorization.use-case';
import { AuthRequest, SESSION_COOKIE_NAME } from './auth-session';
import { Public } from './public.decorator';

/** POST /auth/login 본문 — 전략 키(미지정 'local')와 그 전략이 해석할 자격 필드들. */
interface LoginBody {
  strategy?: string;
  [credential: string]: unknown;
}

/** 콜백식 세션 재발급을 await 가능하게 감싼다 — 로그인 성공 시 sid 교체(고정 공격 방지). */
function regenerate(session: Session): Promise<void> {
  return new Promise((resolve, reject) =>
    session.regenerate((err) => (err ? reject(err) : resolve())),
  );
}

/** 콜백식 세션 파기를 await 가능하게 감싼다 — 로그아웃. */
function destroy(session: Session): Promise<void> {
  return new Promise((resolve, reject) => session.destroy((err) => (err ? reject(err) : resolve())));
}

/**
 * 인증 REST 컨트롤러(인바운드 웹 어댑터) — 로그인/로그아웃/내 정보 세 라우트의 진입점.
 *
 * 역할: 전략 레지스트리로 인증을 위임하고 세션 수명주기(재발급·파기)와 CSRF 토큰 발급만 다룬다 —
 *       자격 검증·잠금은 전략, 권한 로드는 Authorization 포트의 일이다.
 * 운영: 로그인 실패는 사유 구분 없는 단일 문구 401(계정 존재 비노출), 잠금만 423 으로 남은 시간을
 *       안내한다. 로그아웃은 멱등 — 세션이 없어도 200 이다. /auth/me 가 web 의 부팅 정보원이다
 *       (principal·역할·권한 키·CSRF 토큰).
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly strategies: AuthStrategyRegistry,
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Req() req: AuthRequest, @Body() body: LoginBody): Promise<{ principal: AuthPrincipal }> {
    const { strategy = 'local', ...credentials } = body ?? {};
    const resolved = this.strategies.resolve(strategy);

    let principal: AuthPrincipal | null;
    try {
      principal = await resolved.authenticate(credentials);
    } catch (error) {
      // 잠금은 일반 실패와 달리 남은 시간을 안내해야 한다 — 423(Locked).
      if (error instanceof AccountLockedError) {
        throw new HttpException(error.message, HttpStatus.LOCKED);
      }
      throw error;
    }
    if (!principal) {
      // 없는 아이디·틀린 비번·disabled 전부 같은 문구다 — 계정 존재를 노출하지 않는다.
      throw new UnauthorizedException('아이디 또는 비밀번호가 올바르지 않아요. 다시 확인해 주세요.');
    }

    // sid 를 새로 발급해 로그인 전 세션 고정(fixation) 공격을 끊고, 최소 페이로드만 싣는다.
    await regenerate(req.session);
    req.session.userId = principal.userId;
    req.session.domainId = principal.domainId;
    // 활성 테넌트 기본값 = 자기 홈 도메인. super 는 이후 POST /super/active-domain 으로 바꿀 수 있다.
    req.session.activeDomainId = principal.domainId;
    req.session.csrfSecret = randomBytes(32).toString('hex');
    return { principal };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: true }> {
    // 멱등 — 세션이 있으면 파기하고, 없어도(이미 로그아웃) 같은 결과다.
    if (req.session) await destroy(req.session);
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return { ok: true };
  }

  @Get('me')
  async me(@Req() req: AuthRequest): Promise<{
    principal: AuthPrincipal;
    roles: string[];
    permissions: string[];
    csrfToken: string;
  }> {
    // 전역 AuthGuard 를 통과했으므로 principal 이 항상 있다.
    const principal = this.principals.get()!;
    const grants = await this.authorization.grantsOf(principal);
    return {
      principal,
      roles: grants.roles,
      // web 은 권한 키 목록으로 버튼 숨김을 판단한다 — row_scope 는 서버 전용이라 내보내지 않는다.
      permissions: Object.keys(grants.permissions),
      csrfToken: req.session.csrfSecret ?? '',
    };
  }
}
