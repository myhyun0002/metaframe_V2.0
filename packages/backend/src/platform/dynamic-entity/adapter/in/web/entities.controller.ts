import {
  BadRequestException,
  Body,
  Controller,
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
  ColType,
  EntityDef,
  IdType,
} from '../../../domain/model/entity-def';
import {
  EntityColumnChanges,
  EntityColumnDefPatch,
  EntityDefChanges,
  EntityDefPatch,
  NewEntityColumnDef,
  NewEntityDef,
} from '../../../domain/port/out/entity-def-repository';
import {
  EntityColumnRef,
  EntityDefDetail,
  MANAGE_ENTITY_DEFS_USE_CASE,
  ManageEntityDefsUseCase,
  SetColumnRefResult,
} from '../../../application/port/in/manage-entity-defs.use-case';
import {
  SYNC_ENTITY_SCREEN_USE_CASE,
  SyncEntityScreenUseCase,
  SyncScreenResult,
} from '../../../application/port/in/sync-entity-screen.use-case';

/** bulk 저장 와이어 본문 — 그리드 저장 계약 {created, updated, deleted} (행값은 자유 객체). */
interface BulkBody {
  created?: Record<string, unknown>[];
  updated?: Record<string, unknown>[];
  deleted?: string[];
}

/** 행값에서 문자열 필드를 집는다 — 없거나 빈 값이면 undefined. */
function str(row: Record<string, unknown>, key: string): string | undefined {
  const value = row[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** 행값에서 정수 필드를 집는다 — 숫자로 못 읽으면 undefined(그리드 셀 값은 문자열로 올 수 있다). */
function int(row: Record<string, unknown>, key: string): number | undefined {
  const value = row[key];
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : undefined;
}

/** 행값에서 불리언 필드를 집는다 — boolean 또는 'true'/'false' 문자열만 인정, 그 외 undefined. */
function bool(row: Record<string, unknown>, key: string): boolean | undefined {
  const value = row[key];
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

/** 생성 행값 → 엔티티 입력. name 만 필수 — 테이블명·REST 경로는 name 에서 파생한다(§7.6 안내). */
function toNewEntity(row: Record<string, unknown>, index: number): NewEntityDef {
  const name = str(row, 'name');
  if (!name) {
    throw new BadRequestException(
      `created[${index}] 에 name(엔티티명)이 필요해요. 영문 소문자·숫자·밑줄로 이름을 채우고 다시 저장해 주세요.`,
    );
  }
  return {
    name,
    tableName: str(row, 'tableName') ?? name,
    description: str(row, 'description'),
    resourceUrl: str(row, 'resourceUrl') ?? `/data/${name}`,
    saveUrl: str(row, 'saveUrl') ?? `/data/${name}/bulk`,
    idField: str(row, 'idField'),
    idType: str(row, 'idType') as IdType | undefined,
    clearPlatformCacheOnSave: bool(row, 'clearPlatformCacheOnSave'),
  };
}

/** 수정 행값 → {id, patch}. id 가 없으면 어느 엔티티인지 알 수 없어 안내하고 거절한다(§7.6). */
function toEntityUpdate(
  row: Record<string, unknown>,
  index: number,
): { id: string; patch: EntityDefPatch } {
  const id = str(row, 'id');
  if (!id) {
    throw new BadRequestException(
      `updated[${index}] 에 id 가 없어요. 수정할 엔티티 행의 id 를 포함해 다시 저장해 주세요.`,
    );
  }
  // 보낸 필드만 patch 로 만든다 — 안 보낸 필드는 건드리지 않는다(부분 수정).
  return {
    id,
    patch: {
      name: str(row, 'name'),
      tableName: str(row, 'tableName'),
      description: str(row, 'description'),
      resourceUrl: str(row, 'resourceUrl'),
      saveUrl: str(row, 'saveUrl'),
      idField: str(row, 'idField'),
      idType: str(row, 'idType') as IdType | undefined,
      clearPlatformCacheOnSave: bool(row, 'clearPlatformCacheOnSave'),
    },
  };
}

/** 생성 행값 → 컬럼 입력. name·colType 이 비면 무엇을 채울지 안내한다(§7.6). */
function toNewColumn(row: Record<string, unknown>, index: number): NewEntityColumnDef {
  const name = str(row, 'name');
  const colType = str(row, 'colType');
  if (!name || !colType) {
    throw new BadRequestException(
      `created[${index}] 에 name(컬럼명)과 colType(값 종류)이 필요해요. 두 칸을 채우고 다시 저장해 주세요.`,
    );
  }
  return {
    name,
    description: str(row, 'description'),
    colType: colType as ColType,
    colSize: int(row, 'colSize'),
    nullable: bool(row, 'nullable'),
    pk: bool(row, 'pk'),
    rank: int(row, 'rank'),
    uniqRank: int(row, 'uniqRank'),
    term: str(row, 'term'),
  };
}

/** 수정 행값 → {id, patch}. id 가 없으면 어느 컬럼인지 알 수 없어 안내하고 거절한다(§7.6). */
function toColumnUpdate(
  row: Record<string, unknown>,
  index: number,
): { id: string; patch: EntityColumnDefPatch } {
  const id = str(row, 'id');
  if (!id) {
    throw new BadRequestException(
      `updated[${index}] 에 id 가 없어요. 수정할 컬럼 행의 id 를 포함해 다시 저장해 주세요.`,
    );
  }
  return {
    id,
    patch: {
      name: str(row, 'name'),
      description: str(row, 'description'),
      colType: str(row, 'colType') as ColType | undefined,
      colSize: int(row, 'colSize'),
      nullable: bool(row, 'nullable'),
      pk: bool(row, 'pk'),
      rank: int(row, 'rank'),
      uniqRank: int(row, 'uniqRank'),
      term: str(row, 'term'),
    },
  };
}

/** 없는 엔티티 404 안내(§7.6). */
function unknownEntity(id: string): NotFoundException {
  return new NotFoundException(`엔티티(id=${id})를 찾을 수 없어요. 엔티티 관리에서 먼저 등록해 주세요.`);
}

/**
 * 엔티티 메타 REST 컨트롤러(인바운드 웹 어댑터) — 관리 화면(/settings/entities)의 손수 계약 진입점.
 *
 * 역할: HTTP 요청을 in-port 호출로 위임만 한다(비즈니스 로직 없음). 그리드 저장 계약
 *       {created,updated,deleted} 와이어를 도메인 변경 묶음으로 풀어 넘긴다(공통코드 컨트롤러 동형).
 * 운영: 엔티티 메타 쓰기는 DB 에만 반영된다 — 실제 테이블 반영은 [엔티티 생성/적용](POST :id/apply,
 *       EntityDdlController), 화면 생성은 [동기화](POST :id/sync)가 가져간다.
 */
@Controller('entities')
export class EntitiesController {
  constructor(
    @Inject(MANAGE_ENTITY_DEFS_USE_CASE) private readonly manage: ManageEntityDefsUseCase,
    @Inject(SYNC_ENTITY_SCREEN_USE_CASE) private readonly syncScreen: SyncEntityScreenUseCase,
  ) {}

  // 엔티티 목록을 그리드 계약({items,total})으로 — 관리 화면 마스터 그리드(resource_url)가 읽는다.
  // 정적 경로라 :id 보다 먼저 선언한다. 검색·정렬 키 해석·화이트리스트 권위는 유스케이스가 가진다.
  @Get('grid')
  grid(@Query() raw: Record<string, string>): Promise<GridPage<EntityDef>> {
    return this.manage.listPage(raw);
  }

  // 엔티티 bulk 저장 — 마스터 그리드의 created/updated/deleted 를 단일 트랜잭션으로 반영한다.
  // 정적 경로라 :id 라우트들보다 먼저 선언한다. 삭제 엔티티는 컬럼 정의도 함께 지워진다(테이블은 보존).
  @Post('bulk')
  async saveEntities(@Body() body: BulkBody): Promise<{ ok: true }> {
    const changes: EntityDefChanges = {
      created: (body?.created ?? []).map(toNewEntity),
      updated: (body?.updated ?? []).map(toEntityUpdate),
      deleted: body?.deleted ?? [],
    };
    await this.manage.saveEntities(changes);
    return { ok: true };
  }

  // 엔티티 상세 — 정의 1건 + 컬럼 목록(rank 순). 자식 그리드가 dataProp 'columns' 로 행을 집는다.
  @Get(':id')
  async detail(@Param('id') id: string): Promise<EntityDefDetail> {
    const found = await this.manage.getDetail(id);
    if (!found) throw unknownEntity(id);
    return found;
  }

  // 컬럼 bulk 저장 — 한 엔티티의 created/updated/deleted 를 단일 트랜잭션으로 반영한다.
  @Post(':id/columns')
  async saveColumns(@Param('id') id: string, @Body() body: BulkBody): Promise<{ ok: true }> {
    const changes: EntityColumnChanges = {
      created: (body?.created ?? []).map(toNewColumn),
      updated: (body?.updated ?? []).map(toColumnUpdate),
      deleted: body?.deleted ?? [],
    };
    const saved = await this.manage.saveColumns(id, changes);
    if (!saved) throw unknownEntity(id);
    return { ok: true };
  }

  // 이름 기반 참조 메타 반영 — 빌더 컬럼셋업이 menu_columns 에 참조(lookup 소스)를 박을 때, 같은 참조를
  // 엔티티 컬럼(참조의 단일 출처·표시 조인 buildRefSpecs 가 읽는 곳)에도 맞춰 둔다. 엔티티/컬럼이 없으면
  // skipped 로 답해 시스템 화면 컬럼·미동기화 컬럼을 조용히 흘려보낸다(死박스 금지).
  @Put('by-name/:name/columns/:column/ref')
  async setColumnRef(
    @Param('name') name: string,
    @Param('column') column: string,
    @Body() body: EntityColumnRef,
  ): Promise<{ result: SetColumnRefResult }> {
    const result = await this.manage.setColumnRef(name, column, {
      refEntity: body?.refEntity ?? null,
      refValueField: body?.refValueField ?? null,
      refDisplayField: body?.refDisplayField ?? null,
    });
    return { result };
  }

  // 화면 동기화 — menus/menu_columns/menu_buttons 행 생성(있으면 새 컬럼만 추가 — 빌더 편집 우선).
  @Post(':id/sync')
  async sync(@Param('id') id: string): Promise<SyncScreenResult> {
    const result = await this.syncScreen.sync(id);
    if (!result) throw unknownEntity(id);
    return result;
  }
}
