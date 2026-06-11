import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Post, Req } from '@nestjs/common';
import { TENANT_CONTEXT, TenantContext } from '../../../../shared/tenant/tenant-context';
import { RequireSuper } from './account-flags.decorator';
import { AuthRequest } from './auth-session';

/** POST /super/active-domain 본문 — 전환할 활성 테넌트 id(도메인 목록에서 고른 값). */
interface SetActiveDomainBody {
  domainId?: unknown;
}

/**
 * super 영역 REST 컨트롤러(인바운드 웹 어댑터) — 플랫폼 운영자(is_super) 전용 라우트의 진입점.
 *
 * 역할: 활성 도메인 전환의 단일 지점. super 가 어느 테넌트로 스코프해 볼지를 세션 activeDomainId 로 바꾼다 —
 *       전환은 격리를 벗는 게 아니라 좁히는 도메인을 고르는 것이고, 데이터는 늘 활성 테넌트로만 보인다.
 * 운영: 클래스 전체가 @RequireSuper 로 막혀 super 가 아니면 403. 도메인 CRUD·목록은 S4(super 영역 HTTP)에서
 *       이 컨트롤러에 합류한다 — 여기선 전환만 다룬다.
 */
@RequireSuper()
@Controller('super')
export class SuperController {
  constructor(@Inject(TENANT_CONTEXT) private readonly tenant: TenantContext) {}

  @Get('active-domain')
  activeDomain(): { domainId: number } {
    // 미들웨어가 이미 활성 테넌트로 요청을 감았으므로 현재 해석값이 곧 활성 도메인이다.
    return { domainId: this.tenant.domainId() };
  }

  @Post('active-domain')
  @HttpCode(200)
  setActiveDomain(@Req() req: AuthRequest, @Body() body: SetActiveDomainBody): { domainId: number } {
    const domainId = Number(body?.domainId);
    if (!Number.isInteger(domainId) || domainId < 1) {
      throw new BadRequestException(
        '전환할 도메인 id 가 올바르지 않아요. 도메인 목록에서 고른 id 를 보내 주세요.',
      );
    }
    // 다음 요청부터 이 도메인으로 스코프된다 — express-session 이 응답 끝에 세션을 저장한다.
    req.session.activeDomainId = domainId;
    return { domainId };
  }
}
