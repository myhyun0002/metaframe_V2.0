import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  DomainView,
  MANAGE_DOMAINS_USE_CASE,
  ManageDomainsUseCase,
} from '../../../../platform/application/port/in/manage-domains.use-case';
import { GridPage } from '../../../../shared/query/grid-query';
import {
  DomainGridEnvelope,
  SAVE_DOMAIN_GRID_USE_CASE,
  SaveDomainGridUseCase,
} from '../../../application/port/in/save-domain-grid.use-case';
import { TENANT_CONTEXT, TenantContext } from '../../../../shared/tenant/tenant-context';
import { isAccountLevel } from '../../../domain/model/account-level';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from '../../../application/port/in/manage-auth-accounts.use-case';
import {
  MANAGE_SUPER_ACCOUNTS_USE_CASE,
  ManageSuperAccountsUseCase,
  SuperAccountView,
} from '../../../application/port/in/manage-super-accounts.use-case';
import { RequireSuper } from './account-flags.decorator';
import { AuthRequest } from './auth-session';

/** POST /super/active-domain 본문 — 전환할 활성 테넌트 id(도메인 목록에서 고른 값). */
interface SetActiveDomainBody {
  domainId?: unknown;
}

/** 그리드 bulk 저장 와이어 본문 — 표준 {created, updated, deleted}(행값은 자유 객체·행 id 배열). */
interface BulkBody {
  created?: Record<string, unknown>[];
  updated?: Record<string, unknown>[];
  deleted?: string[];
}

/** 와이어 본문을 도메인 저장 엔벨로프로 정규화한다 — 누락 필드는 빈 배열(부분 본문 안전). */
function toDomainEnvelope(body: BulkBody): DomainGridEnvelope {
  return {
    created: body?.created ?? [],
    updated: body?.updated ?? [],
    deleted: body?.deleted ?? [],
  };
}

/** POST /super/domains 본문 — 새 도메인의 이름과 설명(선택). */
interface CreateDomainBody {
  name?: unknown;
  description?: unknown;
}

/** POST /super/domain-admin 본문 — 활성 도메인에 둘 운영자(admin) 계정. */
interface DesignateAdminBody {
  loginId?: unknown;
  name?: unknown;
  password?: unknown;
}

/** POST /super/accounts/:id/level 본문 — 설정할 권한레벨(normal|admin|super). */
interface SetAccountLevelBody {
  level?: unknown;
}

/** POST /super/accounts/:id/domain 본문 — 옮길 대상 도메인 id(도메인 목록에서 고른 값). */
interface MoveAccountBody {
  domainId?: unknown;
}

/** 도메인 운영자(admin) 역할 이름 — 도메인마다 모든 권한을 가진 운영 역할의 고정 이름. */
const DOMAIN_ADMIN_ROLE = 'admin';

/**
 * super 영역 REST 컨트롤러(인바운드 웹 어댑터) — 플랫폼 운영자(is_super) 전용 라우트의 진입점.
 *
 * 역할: 멀티테넌트 운영의 두 가지 cross-domain 권한을 다룬다 — ① 도메인(테넌트) 목록/생성 ② 활성 도메인
 *       전환. 그리고 활성 도메인에 운영자(admin)를 지정한다(역할/권한 시드 포함). 데이터는 늘 활성 테넌트로만
 *       스코프되므로, 전환은 격리를 벗는 게 아니라 어느 테넌트로 좁힐지의 선택이다.
 * 운영: 클래스 전체가 @RequireSuper 로 막혀 super 가 아니면 403. 도메인 셋업(역할/권한 시드)은 super 가
 *       위임 검사에서 면제되므로(ManageAuthAccounts 직접) 신생 도메인의 admin 에게 전 권한을 줄 수 있다.
 */
@RequireSuper()
@Controller('super')
export class SuperController {
  constructor(
    @Inject(TENANT_CONTEXT) private readonly tenant: TenantContext,
    @Inject(MANAGE_DOMAINS_USE_CASE) private readonly domains: ManageDomainsUseCase,
    @Inject(MANAGE_AUTH_ACCOUNTS_USE_CASE) private readonly accounts: ManageAuthAccountsUseCase,
    @Inject(MANAGE_SUPER_ACCOUNTS_USE_CASE)
    private readonly superAccounts: ManageSuperAccountsUseCase,
    @Inject(SAVE_DOMAIN_GRID_USE_CASE)
    private readonly saveDomainGrid: SaveDomainGridUseCase,
  ) {}

  @Get('domains')
  listDomains(): Promise<DomainView[]> {
    return this.domains.list();
  }

  // 도메인 관리 화면(메타 grid)의 소스 — q/sort/dir/page/size 로 한 페이지를 돌려준다(선택기와 같은 cross-domain 소스).
  @Get('domains/grid')
  domainsGrid(@Query() raw: Record<string, string>): Promise<GridPage<DomainView>> {
    return this.domains.grid(raw);
  }

  @Post('domains')
  async createDomain(@Body() body: CreateDomainBody): Promise<DomainView> {
    const name = typeof body?.name === 'string' ? body.name : '';
    const description = typeof body?.description === 'string' ? body.description : null;
    return this.domains.create({ name, description });
  }

  // 도메인 관리 화면의 전용 저장 — 표준 bulk 엔벨로프를 받아 생성/수정/삭제로 팬아웃한다(삭제는 빈 도메인만).
  // 라우트는 @RequireSuper 로 가두고, 서비스가 op 별 super 단언을 다시 한다(escalation 0·이중).
  @Post('domains/save')
  @HttpCode(200)
  async saveDomains(@Body() body: BulkBody): Promise<{ ok: true }> {
    await this.saveDomainGrid.saveDomains(toDomainEnvelope(body));
    return { ok: true };
  }

  @Get('active-domain')
  activeDomain(): { domainId: number } {
    // 미들웨어가 이미 활성 테넌트로 요청을 감았으므로 현재 해석값이 곧 활성 도메인이다.
    return { domainId: this.tenant.domainId() };
  }

  @Post('active-domain')
  @HttpCode(200)
  async setActiveDomain(
    @Req() req: AuthRequest,
    @Body() body: SetActiveDomainBody,
  ): Promise<{ domainId: number }> {
    const domainId = Number(body?.domainId);
    if (!Number.isInteger(domainId) || domainId < 1) {
      throw new BadRequestException(
        '전환할 도메인 id 가 올바르지 않아요. 도메인 목록에서 고른 id 를 보내 주세요.',
      );
    }
    if (!(await this.domains.exists(domainId))) {
      throw new BadRequestException(
        `id=${domainId} 도메인을 찾을 수 없어요. 도메인 목록에 있는 도메인으로 전환해 주세요.`,
      );
    }
    // 다음 요청부터 이 도메인으로 스코프된다 — express-session 이 응답 끝에 세션을 저장한다.
    req.session.activeDomainId = domainId;
    return { domainId };
  }

  @Post('domain-admin')
  @HttpCode(201)
  async designateAdmin(
    @Body() body: DesignateAdminBody,
  ): Promise<{ userId: string; loginId: string }> {
    const loginId = typeof body?.loginId === 'string' ? body.loginId.trim() : '';
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!loginId || !name || !password) {
      throw new BadRequestException('운영자 아이디·이름·비밀번호를 모두 입력해 주세요.');
    }
    // 활성 도메인(super 가 전환한 도메인)에 운영자를 둔다 — 역할(전 권한)과 계정을 멱등 보장한다.
    // super 는 위임 검사에서 면제되므로(ManageAuthAccounts 직접) 신생 도메인 운영자에게 전 권한을 줄 수 있다.
    const role = await this.accounts.ensureRole(DOMAIN_ADMIN_ROLE, '도메인 운영 역할(모든 권한)');
    await this.accounts.grantAllPermissionsToRole(role.id);
    const user = await this.accounts.ensureUser({ loginId, name, password, isAdmin: true });
    await this.accounts.assignRole(user.id, role.id);
    return { userId: user.id, loginId: user.loginId };
  }

  @Get('accounts')
  listAccounts(@Query('domainId') domainId?: string): Promise<SuperAccountView[]> {
    // 선택 도메인 필터 — 숫자가 아니면 필터 없이 전 도메인을 본다.
    const filter = domainId != null && domainId !== '' ? Number(domainId) : undefined;
    const valid = filter != null && Number.isInteger(filter) ? filter : undefined;
    return this.superAccounts.listAllAccounts(valid);
  }

  @Post('accounts/:id/level')
  @HttpCode(200)
  async setAccountLevel(
    @Param('id') id: string,
    @Body() body: SetAccountLevelBody,
  ): Promise<{ ok: true }> {
    if (!isAccountLevel(body?.level)) {
      throw new BadRequestException('권한레벨은 normal·admin·super 중 하나여야 해요.');
    }
    await this.superAccounts.setAccountLevel(id, body.level);
    return { ok: true };
  }

  @Post('accounts/:id/domain')
  @HttpCode(200)
  async moveAccount(
    @Param('id') id: string,
    @Body() body: MoveAccountBody,
  ): Promise<{ ok: true }> {
    const domainId = Number(body?.domainId);
    if (!Number.isInteger(domainId) || domainId < 1) {
      throw new BadRequestException(
        '옮길 도메인 id 가 올바르지 않아요. 도메인 목록에서 고른 id 를 보내 주세요.',
      );
    }
    // 실재하는 도메인으로만 옮긴다 — 목록 밖 도메인은 막는다(활성 도메인 전환과 동일 가드).
    if (!(await this.domains.exists(domainId))) {
      throw new BadRequestException(
        `id=${domainId} 도메인을 찾을 수 없어요. 도메인 목록에 있는 도메인으로 옮겨 주세요.`,
      );
    }
    await this.superAccounts.moveAccountToDomain(id, domainId);
    return { ok: true };
  }
}
