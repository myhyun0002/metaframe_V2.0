import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  GridPage,
  GridQuery,
  parseGridFilters,
  parsePositiveInt,
  SortDir,
} from '../../../../shared/query/grid-query';
import {
  CodeMap,
  CommonCode,
  COMMON_CODE_GRID_OPTIONS,
} from '../../../domain/model/common-code';
import {
  CommonCodeDetailChanges,
  CommonCodeDetailPatch,
  CommonCodeGroupChanges,
  CommonCodePatch,
  NewCommonCode,
  NewCommonCodeDetail,
} from '../../../domain/port/out/common-code-repository';
import {
  LIST_COMMON_CODES_USE_CASE,
  ListCommonCodesUseCase,
  CommonCodeGroupDetail,
} from '../../../application/port/in/list-common-codes.use-case';
import {
  MANAGE_COMMON_CODES_USE_CASE,
  ManageCommonCodesUseCase,
} from '../../../application/port/in/manage-common-codes.use-case';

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

/** 생성 행값 → 그룹 입력. name(그룹 코드)이 비면 무엇을 채울지 안내한다(§7.6). */
function toNewGroup(row: Record<string, unknown>, index: number): NewCommonCode {
  const name = str(row, 'name');
  if (!name) {
    throw new BadRequestException(
      `created[${index}] 에 name(그룹 코드)이 필요해요. 예: ALIGNMENT 처럼 그룹 코드를 채우고 다시 저장해 주세요.`,
    );
  }
  return { name, description: str(row, 'description'), bundle: str(row, 'bundle') };
}

/** 수정 행값 → {id, patch}. id 가 없으면 어느 그룹인지 알 수 없어 안내하고 거절한다(§7.6). */
function toGroupUpdate(
  row: Record<string, unknown>,
  index: number,
): { id: string; patch: CommonCodePatch } {
  const id = str(row, 'id');
  if (!id) {
    throw new BadRequestException(
      `updated[${index}] 에 id 가 없어요. 수정할 그룹 행의 id 를 포함해 다시 저장해 주세요.`,
    );
  }
  // 보낸 필드만 patch 로 만든다 — 안 보낸 필드는 건드리지 않는다(부분 수정).
  return {
    id,
    patch: { name: str(row, 'name'), description: str(row, 'description'), bundle: str(row, 'bundle') },
  };
}

/** 생성 행값 → 코드값 입력. name(코드값)·description(표시명)이 비면 무엇을 채울지 안내한다(§7.6). */
function toNewDetail(row: Record<string, unknown>, index: number): NewCommonCodeDetail {
  const name = str(row, 'name');
  const description = str(row, 'description');
  if (!name || !description) {
    throw new BadRequestException(
      `created[${index}] 에 name(코드값)과 description(표시명)이 필요해요. 두 칸을 채우고 다시 저장해 주세요.`,
    );
  }
  return { name, description, rank: int(row, 'rank') };
}

/** 수정 행값 → {id, patch}. id 가 없으면 어느 행인지 알 수 없어 안내하고 거절한다(§7.6). */
function toDetailUpdate(
  row: Record<string, unknown>,
  index: number,
): { id: string; patch: CommonCodeDetailPatch } {
  const id = str(row, 'id');
  if (!id) {
    throw new BadRequestException(
      `updated[${index}] 에 id 가 없어요. 수정할 코드값 행의 id 를 포함해 다시 저장해 주세요.`,
    );
  }
  // 보낸 필드만 patch 로 만든다 — 안 보낸 필드는 건드리지 않는다(부분 수정).
  return {
    id,
    patch: { name: str(row, 'name'), description: str(row, 'description'), rank: int(row, 'rank') },
  };
}

/**
 * 공통코드 REST 컨트롤러(인바운드 웹 어댑터) — 그룹 목록/상세 읽기와 그룹 CRUD·코드값 bulk 저장 진입점.
 *
 * 역할: HTTP 요청을 in-port 호출로 위임만 한다(비즈니스 로직 없음). 코드값 bulk 는 그리드 저장 계약
 *       {created, updated, deleted} 와이어를 도메인 변경 묶음으로 풀어 넘긴다.
 * 운영: 읽기는 코드 캐시를 타고, 쓰기는 저장소 반영 후 코드+메뉴 메타 캐시를 무효화한다(유스케이스가
 *       보장). 없는 그룹·빈 입력은 무엇을 어떻게 고칠지 친절히 안내한다(§7.6).
 */
@Controller('common-codes')
export class CommonCodeController {
  constructor(
    @Inject(LIST_COMMON_CODES_USE_CASE)
    private readonly list: ListCommonCodesUseCase,
    @Inject(MANAGE_COMMON_CODES_USE_CASE)
    private readonly manage: ManageCommonCodesUseCase,
  ) {}

  // 그룹 목록(이름순) — 관리 화면 마스터 그리드·빌더 그룹 열거가 읽는다.
  @Get()
  groups(): Promise<CommonCode[]> {
    return this.list.listGroups();
  }

  // 여러 그룹의 코드값을 그룹명으로 한 번에 — 빌더가 진입 시 드롭다운 선택지를 1회 요청으로 싣는다.
  // 정적 경로라 :id 보다 먼저 선언한다('codes' 가 그룹 id 로 안 잡히게). 없는 그룹은 빈 목록.
  @Get('codes')
  codes(@Query('groups') groups?: string): Promise<CodeMap> {
    const names = (groups ?? '').split(',').map((name) => name.trim()).filter(Boolean);
    if (names.length === 0) {
      throw new BadRequestException(
        'groups 쿼리가 비어 있어요. 예: /common-codes/codes?groups=ALIGNMENT,SEARCH_OPER',
      );
    }
    return this.list.getCodes(names);
  }

  // 그룹 목록을 그리드 계약({items,total})으로 — 메타 화면의 마스터 그리드(resource_url)가 읽는다.
  // 정적 경로라 :id 보다 먼저 선언한다. 검색·정렬 키는 화이트리스트(COMMON_CODE_GRID_OPTIONS)가 권위.
  @Get('grid')
  groupsGrid(@Query() raw: Record<string, string>): Promise<GridPage<CommonCode>> {
    const query: GridQuery = {
      filters: parseGridFilters(raw, COMMON_CODE_GRID_OPTIONS.filterable),
      sort: raw.sort || undefined,
      dir: raw.dir === 'asc' || raw.dir === 'desc' ? (raw.dir as SortDir) : undefined,
      page: parsePositiveInt(raw.page),
      size: parsePositiveInt(raw.size),
    };
    return this.list.listGroupsPage(query);
  }

  // 그룹 bulk 저장 — 관리 화면 마스터 그리드의 created/updated/deleted 를 단일 트랜잭션으로 반영한다.
  // 정적 경로라 :id 라우트들보다 먼저 선언한다. 삭제 그룹은 딸린 코드값도 함께 지워진다.
  @Post('bulk')
  async saveGroups(@Body() body: BulkBody): Promise<{ ok: true }> {
    const changes: CommonCodeGroupChanges = {
      created: (body?.created ?? []).map(toNewGroup),
      updated: (body?.updated ?? []).map(toGroupUpdate),
      deleted: body?.deleted ?? [],
    };
    await this.manage.saveGroups(changes);
    return { ok: true };
  }

  // 그룹 상세 — 그룹 1건 + 코드값 목록(rank 순). 코드값 조회가 read-through 캐시를 데운다.
  @Get(':id')
  async group(@Param('id') id: string): Promise<CommonCodeGroupDetail> {
    const found = await this.list.getGroup(id);
    if (!found) {
      throw new NotFoundException(`공통코드 그룹(id=${id})을 찾을 수 없어요. 그룹을 먼저 만들어 주세요.`);
    }
    return found;
  }

  @Post()
  createGroup(@Body() body: NewCommonCode): Promise<CommonCode> {
    if (!body?.name?.trim()) {
      throw new BadRequestException('name(그룹 코드)이 비어 있어요. 예: ALIGNMENT 처럼 그룹 코드를 넣어주세요.');
    }
    return this.manage.createGroup(body);
  }

  @Patch(':id')
  async updateGroup(@Param('id') id: string, @Body() patch: CommonCodePatch): Promise<CommonCode> {
    const group = await this.manage.updateGroup(id, patch);
    if (!group) {
      throw new NotFoundException(`공통코드 그룹(id=${id})을 찾을 수 없어요.`);
    }
    return group;
  }

  @Delete(':id')
  deleteGroup(@Param('id') id: string): Promise<void> {
    return this.manage.deleteGroup(id);
  }

  // 코드값 bulk 저장 — 한 그룹의 created/updated/deleted 를 단일 트랜잭션으로 반영한다.
  @Post(':id/details')
  async saveDetails(@Param('id') id: string, @Body() body: BulkBody): Promise<{ ok: true }> {
    const changes: CommonCodeDetailChanges = {
      created: (body?.created ?? []).map(toNewDetail),
      updated: (body?.updated ?? []).map(toDetailUpdate),
      deleted: body?.deleted ?? [],
    };
    const saved = await this.manage.saveDetails(id, changes);
    if (!saved) {
      throw new NotFoundException(`공통코드 그룹(id=${id})을 찾을 수 없어요. 그룹을 먼저 만들어 주세요.`);
    }
    return { ok: true };
  }
}
