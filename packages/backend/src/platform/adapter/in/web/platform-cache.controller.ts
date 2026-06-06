import { Controller, HttpCode, Inject, Post } from '@nestjs/common';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../../../application/port/in/manage-platform.use-case';

/**
 * platform 캐시 초기화 REST 컨트롤러(인바운드 웹 어댑터).
 *
 * 역할: '캐시 초기화' 버튼(메뉴 메타 cache-clear 액션)의 단일 엔드포인트 — 유스케이스에 위임만 한다.
 * 운영: DBeaver 등으로 DB 를 직접 고친 뒤 이걸 호출하면 현재 테넌트의 메뉴/화면·용어·공통코드 캐시가
 *       전부 비워져 다음 읽기에 새 값이 반영된다(read-through 라 즉시 재조립). 저빈도 관리 경로.
 */
@Controller('platform/cache')
export class PlatformCacheController {
  constructor(
    @Inject(MANAGE_PLATFORM_USE_CASE)
    private readonly manage: ManagePlatformUseCase,
  ) {}

  @Post('clear')
  @HttpCode(200)
  async clear(): Promise<{ ok: true }> {
    await this.manage.clearCaches();
    return { ok: true };
  }
}
