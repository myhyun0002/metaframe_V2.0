import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { GridPage } from '../../../../shared/query/grid-query';
import { Permission, Role } from '../../../domain/model/user-account';
import {
  AccountDomainOptionRow,
  AccountGridRow,
  AccountView,
  MANAGE_DOMAIN_ACCOUNTS_USE_CASE,
  ManageDomainAccountsUseCase,
  RoleGridRow,
  RoleListItem,
} from '../../../application/port/in/manage-domain-accounts.use-case';
import {
  AccountGridEnvelope,
  SAVE_ACCOUNT_GRID_USE_CASE,
  SaveAccountGridUseCase,
} from '../../../application/port/in/save-account-grid.use-case';
import { RequirePermission } from './account-flags.decorator';

/** POST /admin/accounts 본문 — 새 계정의 아이디·이름·비밀번호. */
interface CreateAccountBody {
  loginId?: unknown;
  name?: unknown;
  password?: unknown;
}

/** PATCH /admin/accounts/:id 본문 — 이름·상태(active|disabled) 갱신. */
interface UpdateAccountBody {
  name?: unknown;
  status?: unknown;
}

/** POST /admin/roles 본문 — 새 역할 이름·설명. */
interface CreateRoleBody {
  name?: unknown;
  description?: unknown;
}

/** POST /admin/permissions 본문 — 새 권한 키·이름·행 scope. */
interface CreatePermissionBody {
  key?: unknown;
  name?: unknown;
  rowScope?: unknown;
}

/** POST /admin/roles/:id/permissions 본문 — 역할에 달 권한 키. */
interface GrantPermissionBody {
  permissionKey?: unknown;
}

/** POST /admin/accounts/:id/roles 본문 — 사용자에게 부여할 역할 id. */
interface AssignRoleBody {
  roleId?: unknown;
}

/** POST /admin/accounts/:id/password 본문 — 새 비밀번호(평문, 정책 검사·해시는 내부). */
interface ResetPasswordBody {
  password?: unknown;
}

/** 그리드 bulk 저장 와이어 본문 — 표준 {created, updated, deleted}(행값은 자유 객체·행 id 배열). */
interface BulkBody {
  created?: Record<string, unknown>[];
  updated?: Record<string, unknown>[];
  deleted?: string[];
}

/** 와이어 본문을 전용 저장 엔벨로프로 정규화한다 — 누락 필드는 빈 배열(부분 본문 안전). */
function toEnvelope(body: BulkBody): AccountGridEnvelope {
  return {
    created: body?.created ?? [],
    updated: body?.updated ?? [],
    deleted: body?.deleted ?? [],
  };
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * admin 영역 REST 컨트롤러(인바운드 웹 어댑터) — 도메인 운영자(is_admin) 전용 라우트의 진입점.
 *
 * 역할: 자기 도메인의 계정/역할/권한을 읽고 쓴다. 모든 작업은 요청 테넌트(=자기 도메인)로 스코프되고,
 *       권한을 남에게 주는 부여(역할 부여·권한 부여)는 위임 경계("가진 것만")가 강제된다 — 판정·쓰기는
 *       ManageDomainAccounts 유스케이스 하나가 맡고, 컨트롤러는 입력 검증과 라우팅만 한다.
 * 운영: 엔드포인트마다 @RequirePermission 으로 요구 권한 키(accounts:*·roles:*)를 선언해, 그 키 보유자(또는
 *       super 단락)만 통과한다 — 접근 결정은 계정 플래그가 아니라 권한 키다. 자격 해시는 응답에 절대 담기지 않는다.
 */
@Controller('admin')
export class AdminController {
  constructor(
    @Inject(MANAGE_DOMAIN_ACCOUNTS_USE_CASE)
    private readonly accounts: ManageDomainAccountsUseCase,
    @Inject(SAVE_ACCOUNT_GRID_USE_CASE)
    private readonly saveGrid: SaveAccountGridUseCase,
  ) {}

  @RequirePermission('accounts', 'read')
  @Get('accounts')
  listAccounts(): Promise<AccountView[]> {
    return this.accounts.listAccounts();
  }

  // 계정 관리 화면(메타 master-detail)의 마스터 그리드 소스 — q/sort/dir/page/size 로 한 페이지를 돌려준다.
  @RequirePermission('accounts', 'read')
  @Get('accounts/grid')
  accountsGrid(@Query() raw: Record<string, string>): Promise<GridPage<AccountGridRow>> {
    return this.accounts.accountsGrid(raw);
  }

  // 계정 관리 우측 detail(도메인 배정) 소스 — 도메인 옵션 + 현재 소속 checked(super 전체·비-super 1건).
  // master-detail 자식 계약(fetchDetailRows)은 행 배열을 items 키에서 읽으므로 그 형태로 감싼다.
  @RequirePermission('accounts', 'read')
  @Get('accounts/:id/domains')
  async domainOptions(@Param('id') id: string): Promise<{ items: AccountDomainOptionRow[] }> {
    return { items: await this.accounts.domainOptions(id) };
  }

  // 계정 관리 좌측 master 의 전용 저장 — 표준 bulk 엔벨로프를 받아 isAdmin/active diff 로 팬아웃한다.
  // 라우트는 accounts:read 로 진입만 가두고, op 별 권한(레벨=super·활성=accounts:update)은 서비스가 최종 강제(escalation 0).
  @RequirePermission('accounts', 'read')
  @Post('accounts/save')
  @HttpCode(200)
  async saveAccounts(@Body() body: BulkBody): Promise<{ ok: true }> {
    await this.saveGrid.saveAccounts(toEnvelope(body));
    return { ok: true };
  }

  // 계정 관리 우측 detail 의 전용 저장 — 체크된 도메인 1건으로 계정을 옮긴다(super 독점·서버 최종 강제).
  // :id 는 master 행 바인딩으로 들어온다(엔진 기존 동작).
  @RequirePermission('accounts', 'read')
  @Post('accounts/:id/domain')
  @HttpCode(200)
  async saveDomain(@Param('id') id: string, @Body() body: BulkBody): Promise<{ ok: true }> {
    await this.saveGrid.saveDomain(id, toEnvelope(body));
    return { ok: true };
  }

  @RequirePermission('accounts', 'create')
  @Post('accounts')
  @HttpCode(201)
  createAccount(@Body() body: CreateAccountBody): Promise<AccountView> {
    const loginId = str(body?.loginId);
    const name = str(body?.name);
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!loginId || !name || !password) {
      throw new BadRequestException('아이디·이름·비밀번호를 모두 입력해 주세요.');
    }
    return this.accounts.createAccount({ loginId, name, password });
  }

  @RequirePermission('accounts', 'update')
  @Patch('accounts/:id')
  @HttpCode(200)
  async updateAccount(@Param('id') id: string, @Body() body: UpdateAccountBody): Promise<{ ok: true }> {
    const name = typeof body?.name === 'string' ? body.name.trim() : undefined;
    const status = typeof body?.status === 'string' ? body.status : undefined;
    if (status !== undefined && status !== 'active' && status !== 'disabled') {
      throw new BadRequestException("상태는 'active' 또는 'disabled' 여야 해요.");
    }
    await this.accounts.updateAccount(id, { name, status });
    return { ok: true };
  }

  @RequirePermission('accounts', 'update')
  @Post('accounts/:id/password')
  @HttpCode(200)
  async resetPassword(
    @Param('id') id: string,
    @Body() body: ResetPasswordBody,
  ): Promise<{ ok: true }> {
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password) throw new BadRequestException('새 비밀번호를 입력해 주세요.');
    await this.accounts.resetPassword(id, password);
    return { ok: true };
  }

  @RequirePermission('accounts', 'update')
  @Post('accounts/:id/unlock')
  @HttpCode(200)
  async unlockAccount(@Param('id') id: string): Promise<{ ok: true }> {
    await this.accounts.unlockAccount(id);
    return { ok: true };
  }

  @RequirePermission('accounts', 'read')
  @Get('accounts/:id/roles')
  accountRoles(@Param('id') id: string): Promise<Role[]> {
    return this.accounts.accountRoles(id);
  }

  @RequirePermission('accounts', 'update')
  @Post('accounts/:id/roles')
  @HttpCode(200)
  async assignRole(@Param('id') id: string, @Body() body: AssignRoleBody): Promise<{ ok: true }> {
    const roleId = str(body?.roleId);
    if (!roleId) throw new BadRequestException('부여할 역할을 선택해 주세요.');
    await this.accounts.assignRole(id, roleId);
    return { ok: true };
  }

  @RequirePermission('accounts', 'update')
  @Delete('accounts/:id/roles/:roleId')
  @HttpCode(200)
  async revokeRole(@Param('id') id: string, @Param('roleId') roleId: string): Promise<{ ok: true }> {
    await this.accounts.revokeRole(id, roleId);
    return { ok: true };
  }

  @RequirePermission('roles', 'read')
  @Get('roles')
  listRoles(): Promise<RoleListItem[]> {
    return this.accounts.listRoles();
  }

  // 역할 관리 화면(메타 grid)의 소스 — q/sort/dir/page/size 로 한 페이지를 돌려준다.
  @RequirePermission('roles', 'read')
  @Get('roles/grid')
  rolesGrid(@Query() raw: Record<string, string>): Promise<GridPage<RoleGridRow>> {
    return this.accounts.rolesGrid(raw);
  }

  // 역할 관리의 [담당 계정] 팝업 — 그 역할을 가진 계정 목록(초기 체크 상태).
  @RequirePermission('roles', 'read')
  @Get('roles/:id/accounts')
  accountsOfRole(@Param('id') id: string): Promise<AccountView[]> {
    return this.accounts.accountsOfRole(id);
  }

  @RequirePermission('roles', 'create')
  @Post('roles')
  @HttpCode(201)
  createRole(@Body() body: CreateRoleBody): Promise<Role> {
    const name = str(body?.name);
    const description = typeof body?.description === 'string' ? body.description : null;
    if (!name) throw new BadRequestException('역할 이름을 입력해 주세요.');
    return this.accounts.createRole(name, description);
  }

  @RequirePermission('roles', 'read')
  @Get('roles/:id/permissions')
  rolePermissions(@Param('id') id: string): Promise<string[]> {
    return this.accounts.rolePermissionKeys(id);
  }

  @RequirePermission('roles', 'update')
  @Post('roles/:id/permissions')
  @HttpCode(200)
  async grantPermission(
    @Param('id') id: string,
    @Body() body: GrantPermissionBody,
  ): Promise<{ ok: true }> {
    const permissionKey = str(body?.permissionKey);
    if (!permissionKey) throw new BadRequestException('부여할 권한을 선택해 주세요.');
    await this.accounts.grantPermissionToRole(id, permissionKey);
    return { ok: true };
  }

  @RequirePermission('roles', 'update')
  @Delete('roles/:id/permissions/:key')
  @HttpCode(200)
  async revokePermission(
    @Param('id') id: string,
    @Param('key') key: string,
  ): Promise<{ ok: true }> {
    await this.accounts.revokePermissionFromRole(id, key);
    return { ok: true };
  }

  @RequirePermission('roles', 'read')
  @Get('permissions')
  listPermissions(): Promise<Permission[]> {
    return this.accounts.listPermissions();
  }

  @RequirePermission('roles', 'update')
  @Post('permissions')
  @HttpCode(201)
  createPermission(@Body() body: CreatePermissionBody): Promise<Permission> {
    const key = str(body?.key);
    const name = str(body?.name);
    const rowScope = typeof body?.rowScope === 'string' && body.rowScope ? body.rowScope : null;
    if (!key || !name) throw new BadRequestException('권한 키와 이름을 입력해 주세요.');
    return this.accounts.createPermission({ key, name, rowScope });
  }
}
