import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../shared/auth/current-principal';
import { AuthPrincipal } from '../../shared/auth/auth-principal';
import { AccountLevel, isAccountLevel } from '../domain/model/account-level';
import { crudPermissionKey } from '../domain/model/crud-permission';
import { Grants } from '../domain/model/grants';
import { AUTHORIZATION, Authorization } from './port/in/authorization.use-case';
import {
  MANAGE_DOMAIN_ACCOUNTS_USE_CASE,
  ManageDomainAccountsUseCase,
} from './port/in/manage-domain-accounts.use-case';
import {
  MANAGE_SUPER_ACCOUNTS_USE_CASE,
  ManageSuperAccountsUseCase,
} from './port/in/manage-super-accounts.use-case';
import {
  AccountGridEnvelope,
  SaveAccountGridUseCase,
} from './port/in/save-account-grid.use-case';

// 계정 활성(status) 변경에 요구하는 권한 키 — typed 엔드포인트(@RequirePermission('accounts','update'))와 같은 단일 출처.
const ACCOUNTS_UPDATE_KEY = crudPermissionKey('accounts', 'update');

/** 행값에서 계정 id 문자열을 뽑는다 — 그리드 행은 id 를 캐리한다(없으면 빈 문자열). */
function rowId(row: Record<string, unknown>): string {
  return typeof row.id === 'string' ? row.id : row.id != null ? String(row.id) : '';
}

/**
 * 계정 관리 화면의 전용 저장 유스케이스 — 표준 bulk 엔벨로프를 op 별 use-case 로 팬아웃하며 권한을 서버 최종 강제한다.
 *
 * 역할: 계정 관리 화면(메타 master-detail)의 grid_save_url·detail save_url 이 가리키는 단일 진입점. 좌측 저장은
 *       isAdmin·active 토글을 캐리 level·status 와 diff 해 레벨 변경(super)·상태 변경(accounts:update)으로 보내고,
 *       우측 저장은 체크된 도메인 1건으로 계정을 옮긴다(super). 실제 쓰기는 기존 ManageSuper/ManageDomain
 *       유스케이스에 위임하고, 이 서비스는 팬아웃 + op 별 권한 단언만 더한다(도메인 모델 변경 0).
 * 운영: 평문 bulk 라 단일 컨트롤러 데코로는 per-field 권한을 못 건다 — op 별로 직접 단언해 우회 0(escalation 0).
 *       단언은 Authorization 포트·principal.isSuper 로, 가드가 쓰는 것과 같은 판정을 재사용한다.
 */
@Injectable()
export class SaveAccountGridService implements SaveAccountGridUseCase {
  constructor(
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
    @Inject(MANAGE_SUPER_ACCOUNTS_USE_CASE) private readonly superAccounts: ManageSuperAccountsUseCase,
    @Inject(MANAGE_DOMAIN_ACCOUNTS_USE_CASE) private readonly domainAccounts: ManageDomainAccountsUseCase,
  ) {}

  async saveAccounts(envelope: AccountGridEnvelope): Promise<void> {
    // 이 화면은 계정 추가([계정 추가] 버튼)·삭제(절차 없음)를 그리드 저장으로 다루지 않는다 — 값이 오면 명시 안내.
    if (envelope.created.length > 0 || envelope.deleted.length > 0) {
      throw new BadRequestException(
        '이 화면에서는 계정 추가·삭제를 저장으로 다루지 않아요. 계정 추가는 [계정 추가] 버튼을 쓰고, 변경할 계정의 관리자·활성만 토글해 다시 저장해 주세요.',
      );
    }
    const { principal, grants } = await this.acting();
    for (const row of envelope.updated) {
      const id = rowId(row);
      if (!id) {
        throw new BadRequestException(
          'updated 행에 계정 id 가 없어요. 그리드가 보낸 행에는 id 가 포함돼야 해요.',
        );
      }
      // 관리자(isAdmin) 변동 → 레벨 변경(super 독점). 표시값 isAdmin 은 캐리 level≠'normal' 과 diff 한다.
      const level: AccountLevel = isAccountLevel(row.level) ? row.level : 'normal';
      const isAdmin = row.isAdmin === true;
      if (isAdmin !== (level !== 'normal')) {
        if (!principal.isSuper) {
          throw new ForbiddenException(
            '관리자 권한 변경은 플랫폼 운영자(super)만 할 수 있어요. 변경이 필요하면 플랫폼 운영자에게 요청해 주세요.',
          );
        }
        await this.superAccounts.setAccountLevel(id, isAdmin ? 'admin' : 'normal');
      }
      // 활성(active) 변동 → 상태 변경(accounts:update). 표시값 active 는 캐리 status==='active' 와 diff 한다.
      const active = row.active === true;
      if (active !== (row.status === 'active')) {
        if (!this.authorization.hasPermission(grants, ACCOUNTS_UPDATE_KEY, principal)) {
          throw new ForbiddenException(
            `계정 활성 상태를 바꿀 권한이 없어요. 관리자에게 '${ACCOUNTS_UPDATE_KEY}' 권한 부여를 요청해 주세요.`,
          );
        }
        await this.domainAccounts.updateAccount(id, { status: active ? 'active' : 'disabled' });
      }
    }
  }

  async saveDomain(accountId: string, envelope: AccountGridEnvelope): Promise<void> {
    const { principal } = await this.acting();
    // 체크된 도메인 행만 추린다(단일선택) — 그리드 radio 가 한 행만 true 로 두지만 서버가 최종 강제한다.
    const checked = [...envelope.created, ...envelope.updated].filter((row) => row.checked === true);
    if (checked.length !== 1) {
      throw new BadRequestException(
        '도메인은 하나만 선택할 수 있어요. 옮길 도메인 한 곳만 체크하고 다시 저장해 주세요.',
      );
    }
    // 소속 도메인 이동은 super 독점(접근 계층 토큰이라 위임 불가).
    if (!principal.isSuper) {
      throw new ForbiddenException(
        '계정의 소속 도메인 이동은 플랫폼 운영자(super)만 할 수 있어요. 변경이 필요하면 플랫폼 운영자에게 요청해 주세요.',
      );
    }
    const domainId = Number(checked[0].domainId);
    if (!Number.isInteger(domainId) || domainId < 1) {
      throw new BadRequestException(
        '옮길 도메인 id 가 올바르지 않아요. 도메인 목록에서 고른 도메인을 체크하고 다시 저장해 주세요.',
      );
    }
    await this.superAccounts.moveAccountToDomain(accountId, domainId);
  }

  /** 현재 요청의 acting principal 과 그 grants — 라우트 가드를 통과했으므로 principal 은 항상 있다. */
  private async acting(): Promise<{ principal: AuthPrincipal; grants: Grants }> {
    const principal = this.principals.get();
    if (!principal) {
      throw new ForbiddenException('로그인이 필요한 작업이에요.');
    }
    return { principal, grants: await this.authorization.grantsOf(principal) };
  }
}
