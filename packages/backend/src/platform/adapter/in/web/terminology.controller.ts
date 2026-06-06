import { BadRequestException, Body, Controller, Inject, Param, Put } from '@nestjs/common';
import { TermCategory } from '../../../domain/model/terminology';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../../../application/port/in/manage-platform.use-case';

/** 허용 카테고리 — 키 앞부분. 빌더가 보내는 값이 이 셋 중 하나인지 경계에서 검증한다. */
const CATEGORIES: readonly TermCategory[] = ['menu', 'label', 'button'];

/** 용어 upsert 요청 본문 — 표시 라벨과 선택 locale(없으면 서비스가 기본 ko-KR). */
interface SetTerminologyBody {
  value: string;
  locale?: string;
}

/**
 * 용어 레지스트리 쓰기 컨트롤러(인바운드 웹 어댑터) — 빌더가 표시 라벨을 등록/수정하는 진입점.
 *
 * 역할: PUT /terminologies/{category}/{name} 으로 라벨을 upsert 위임만 한다(비즈니스 로직 없음).
 *  쓰기 후 유스케이스가 용어 캐시와 메타 캐시를 함께 무효화해 다음 메타 조회에 새 라벨이 반영된다.
 * 운영: 빌더(Phase 3)가 라벨 입력 시 메타 CRUD 와 함께 이 엔드포인트를 호출한다. 잘못된 카테고리·빈
 *       라벨은 무엇이 왜 틀렸는지 친절히 안내한다(§7.6).
 */
@Controller('terminologies')
export class TerminologyController {
  constructor(
    @Inject(MANAGE_PLATFORM_USE_CASE)
    private readonly manage: ManagePlatformUseCase,
  ) {}

  @Put(':category/:name')
  async set(
    @Param('category') category: string,
    @Param('name') name: string,
    @Body() body: SetTerminologyBody,
  ): Promise<{ ok: true }> {
    if (!CATEGORIES.includes(category as TermCategory)) {
      throw new BadRequestException(
        `category 는 ${CATEGORIES.join('·')} 중 하나여야 해요. 받은 값: '${category}'`,
      );
    }
    if (!body?.value?.trim()) {
      throw new BadRequestException('value(표시 라벨)가 비어 있어요. 보여줄 문구를 넣어주세요.');
    }
    await this.manage.setTerminology(category as TermCategory, name, body.value, body.locale);
    return { ok: true };
  }
}
