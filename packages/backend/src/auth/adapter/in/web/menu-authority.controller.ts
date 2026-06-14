import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../../../../platform/application/port/in/manage-platform.use-case';
import { RequirePermission } from './account-flags.decorator';

/** POST /admin/menus/:id/authority 본문 — 메뉴 가시성에 더할 역할 이름. */
interface MenuAuthorityBody {
  role?: unknown;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * 메뉴 가시성(authority) 토글 REST 컨트롤러(인바운드 웹 어댑터) — 역할 권한 모달의 "조회(read)" 토글 진입점.
 *
 * 역할: 메뉴 authority 배열에 역할명을 더하거나 빼는 두 라우트만 노출한다. 가시성은 menus.authority 단일
 *       출처라, 이 토글이 곧 "그 역할 보유자에게 메뉴를 보일지"를 정한다(서버 메뉴 트리 필터가 즉시 반영).
 *       실제 변경·캐시 무효화는 platform 의 ManagePlatform 유스케이스가 맡고, 컨트롤러는 검증·라우팅만.
 * 운영: 클래스 전체가 roles:update 권한 키를 요구해(가시성 토글이 역할 권한 모달의 일부라) 그 키 보유자(또는
 *       super)만 호출한다. 저장소가 테넌트로 스코프돼 다른 도메인 메뉴는 찾지 못하므로 404 로 안내한다(타도메인 토글 불가).
 */
@RequirePermission('roles', 'update')
@Controller('admin/menus')
export class MenuAuthorityController {
  constructor(
    @Inject(MANAGE_PLATFORM_USE_CASE)
    private readonly platform: ManagePlatformUseCase,
  ) {}

  @Post(':id/authority')
  @HttpCode(200)
  async addAuthority(@Param('id') id: string, @Body() body: MenuAuthorityBody): Promise<{ ok: true }> {
    const role = str(body?.role);
    if (!role) throw new BadRequestException('가시성을 부여할 역할을 선택해 주세요.');
    const applied = await this.platform.addMenuAuthorityRole(id, role);
    if (!applied) throw new NotFoundException(`메뉴(id=${id})를 찾을 수 없어요.`);
    return { ok: true };
  }

  @Delete(':id/authority/:role')
  @HttpCode(200)
  async removeAuthority(@Param('id') id: string, @Param('role') role: string): Promise<{ ok: true }> {
    const applied = await this.platform.removeMenuAuthorityRole(id, str(role));
    if (!applied) throw new NotFoundException(`메뉴(id=${id})를 찾을 수 없어요.`);
    return { ok: true };
  }
}
