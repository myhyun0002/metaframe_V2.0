import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { GridPage } from '../../../../../shared/query/grid-query';
import {
  GENERIC_DATA_USE_CASE,
  GenericBulkBody,
  GenericDataUseCase,
  OptionItem,
} from '../../../application/port/in/generic-data.use-case';

/** 미등록 엔티티 404 안내(§7.6) — 어디서 등록하면 되는지까지 말한다. */
function unknownEntity(name: string): NotFoundException {
  return new NotFoundException(
    `'${name}' 엔티티가 등록돼 있지 않아요. 엔티티 관리에서 먼저 등록해 주세요.`,
  );
}

/**
 * 제네릭 데이터 REST 컨트롤러(인바운드 웹 어댑터) — /data/:entity 5라우트의 진입점.
 *
 * 역할: HTTP 요청을 제네릭 데이터 유스케이스로 위임만 한다(비즈니스 로직 없음). 어떤 엔티티가
 *       와도 코드가 같다 — 등록된 메타가 곧 라우팅·화이트리스트 권위다.
 * 운영: 화면 엔진의 그리드 계약(resource_url={items,total}·grid_save_url=bulk)을 그대로 따르므로
 *       menus 행에 /data/{name} 만 넣으면 기존 화면 엔진이 변경 0 으로 동작한다.
 */
@Controller('data')
export class DataController {
  constructor(
    @Inject(GENERIC_DATA_USE_CASE) private readonly data: GenericDataUseCase,
  ) {}

  // 그리드 한 페이지 — 검색/정렬/페이징 키는 entity_columns 파생 화이트리스트가 권위.
  @Get(':entity')
  async page(
    @Param('entity') entity: string,
    @Query() raw: Record<string, string>,
  ): Promise<GridPage<Record<string, unknown>>> {
    const page = await this.data.getPage(entity, raw);
    if (!page) throw unknownEntity(entity);
    return page;
  }

  // bulk 저장 — 정적 경로라 :id 보다 먼저 선언한다. {created,updated,deleted} 단일 트랜잭션.
  @Post(':entity/bulk')
  async bulk(
    @Param('entity') entity: string,
    @Body() body: GenericBulkBody,
  ): Promise<{ ok: true }> {
    const saved = await this.data.saveBulk(entity, body ?? {});
    if (!saved) throw unknownEntity(entity);
    return { ok: true };
  }

  // 검색 옵션 — 한 컬럼의 현재 distinct 값을 선택지로(검색 select 의 원격 옵션 소스). 3세그먼트라 :entity/:id 와 충돌 없음.
  @Get(':entity/options/:column')
  async options(
    @Param('entity') entity: string,
    @Param('column') column: string,
  ): Promise<OptionItem[]> {
    const options = await this.data.distinctOptions(entity, column);
    if (!options) throw unknownEntity(entity);
    return options;
  }

  @Get(':entity/:id')
  async one(
    @Param('entity') entity: string,
    @Param('id') id: string,
  ): Promise<Record<string, unknown>> {
    const row = await this.data.getOne(entity, id);
    if (!row) {
      throw new NotFoundException(
        `'${entity}' 에 해당 행(${id})이 없어요. 목록을 새로고침해 확인해 주세요.`,
      );
    }
    return row;
  }

  @Put(':entity/:id')
  async update(
    @Param('entity') entity: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const row = await this.data.update(entity, id, body ?? {});
    if (!row) throw unknownEntity(entity);
    return row;
  }

  @Delete(':entity/:id')
  async remove(
    @Param('entity') entity: string,
    @Param('id') id: string,
  ): Promise<{ ok: true }> {
    const removed = await this.data.remove(entity, id);
    if (!removed) throw unknownEntity(entity);
    return { ok: true };
  }
}
