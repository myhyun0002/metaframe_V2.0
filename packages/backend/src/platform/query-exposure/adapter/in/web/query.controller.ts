import { Controller, Get, Inject, NotFoundException, Param, Query } from '@nestjs/common';
import { ExposedQueryPage } from '../../../domain/model/exposed-query';
import {
  RUN_EXPOSED_QUERY_USE_CASE,
  RunExposedQueryUseCase,
} from '../../../application/port/in/run-exposed-query.use-case';

/**
 * 노출 쿼리 REST 컨트롤러(인바운드 웹 어댑터) — GET /query/:name 한 라우트의 진입점(읽기 전용).
 *
 * 역할: HTTP 요청을 노출 쿼리 유스케이스로 위임만 한다(비즈니스 로직 없음). 등록된 어떤 쿼리든 코드가
 *       같다 — 등록된 디스크립터가 곧 라우팅·검색/정렬 화이트리스트 권위다.
 * 운영: 응답이 /data/:entity 그리드 계약({items,total})과 동형이라 menus 행에 /query/{name} 만 넣으면
 *       표준 그리드 화면 엔진이 변경 0 으로 렌더한다. 등록 안 된 이름은 404 로 무엇을 해야 하는지 안내한다.
 */
@Controller('query')
export class QueryController {
  constructor(
    @Inject(RUN_EXPOSED_QUERY_USE_CASE) private readonly queries: RunExposedQueryUseCase,
  ) {}

  // 그리드 한 페이지 — 검색/정렬/페이징 키는 등록 디스크립터(columns) 화이트리스트가 권위.
  @Get(':name')
  async page(
    @Param('name') name: string,
    @Query() raw: Record<string, string>,
  ): Promise<ExposedQueryPage> {
    const page = await this.queries.run(name, raw);
    if (!page) {
      throw new NotFoundException(
        `'${name}' 쿼리가 등록돼 있지 않아요. 노출 쿼리를 먼저 등록(registerExposedQuery)해 주세요.`,
      );
    }
    return page;
  }
}
