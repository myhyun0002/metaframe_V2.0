import { Controller, Inject, NotFoundException, Param, Post, Query } from '@nestjs/common';
import {
  APPLY_ENTITY_DDL_USE_CASE,
  ApplyDdlResult,
  ApplyEntityDdlUseCase,
} from '../../../application/port/in/apply-entity-ddl.use-case';

/**
 * 동적 엔티티 DDL 적용 컨트롤러(인바운드 웹 어댑터) — [엔티티 생성/적용] 버튼의 HTTP 진입점.
 *
 * 역할: POST /entities/:id/apply 를 DDL 게이트 유스케이스로 위임만 한다. 파괴적 변경은 응답의
 *       plan·lossEstimate 를 보고 사용자가 ?confirm=true 로 재호출해야 실행된다(2단계 확인).
 * 운영: 엔티티 메타 자체의 grid/bulk 손수 계약은 S3 에서 이 컨트롤러 옆에 합류한다.
 */
@Controller('entities')
export class EntityDdlController {
  constructor(
    @Inject(APPLY_ENTITY_DDL_USE_CASE) private readonly applyDdl: ApplyEntityDdlUseCase,
  ) {}

  @Post(':id/apply')
  async apply(
    @Param('id') id: string,
    @Query('confirm') confirm?: string,
  ): Promise<ApplyDdlResult> {
    const result = await this.applyDdl.apply(id, confirm === 'true');
    if (!result) {
      throw new NotFoundException(`엔티티(id=${id})를 찾을 수 없어요. 엔티티 관리에서 먼저 등록해 주세요.`);
    }
    return result;
  }
}
