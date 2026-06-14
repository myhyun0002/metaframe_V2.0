import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import {
  MANAGE_DOMAINS_USE_CASE,
  ManageDomainsUseCase,
} from '../../platform/application/port/in/manage-domains.use-case';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../shared/auth/current-principal';
import { AUTH_ACCOUNT_STORE, AuthAccountStore } from '../domain/port/out/auth-account-store';
import {
  DomainGridEnvelope,
  SaveDomainGridUseCase,
} from './port/in/save-domain-grid.use-case';

/** 행값에서 문자열 필드를 뽑는다(없으면 빈 문자열) — 이름. */
function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** 행값에서 설명을 뽑는다 — 문자열이면 그 값, 아니면 null. */
function descOf(row: Record<string, unknown>): string | null {
  return typeof row.description === 'string' ? row.description : null;
}

/** 도메인 id 를 숫자로 — 정수가 아니거나 1 미만이면 null(호출부가 안내). */
function toDomainId(value: unknown): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id >= 1 ? id : null;
}

/**
 * 도메인 관리 화면의 전용 저장 유스케이스 — 표준 bulk 엔벨로프를 도메인 CRUD 로 팬아웃하며 권한을 서버 최종 강제한다.
 *
 * 역할: 도메인 관리 화면(메타 grid)의 grid_save_url 이 가리키는 단일 진입점. created=생성·updated=수정은
 *       platform ManageDomains 로 보내고, deleted=삭제는 "빈 도메인만"(계정 0·역할 0)을 확인한 뒤 remove 한다.
 *       빈 도메인 판정은 계정/역할(auth 소유)을 세야 하므로 이 auth 영역이 맡고, platform 은 정책 없는 삭제
 *       primitive 만 노출한다(platform→auth 역의존 0).
 * 운영: 전 op super 독점 — 평문 bulk 라 컨트롤러 데코만으로는 부족해 application 에서 principal.isSuper 를 직접
 *       단언한다(escalation 0·라우트 @RequireSuper 와 이중). 계정·역할이 남은 도메인 삭제는 400 으로 막는다.
 */
@Injectable()
export class SaveDomainGridService implements SaveDomainGridUseCase {
  constructor(
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
    @Inject(MANAGE_DOMAINS_USE_CASE) private readonly domains: ManageDomainsUseCase,
    @Inject(AUTH_ACCOUNT_STORE) private readonly store: AuthAccountStore,
  ) {}

  async saveDomains(envelope: DomainGridEnvelope): Promise<void> {
    this.assertSuper();
    for (const row of envelope.created) {
      await this.domains.create({ name: str(row.name), description: descOf(row) });
    }
    for (const row of envelope.updated) {
      const id = toDomainId(row.id);
      if (id === null) {
        throw new BadRequestException(
          'updated 행에 올바른 도메인 id 가 없어요. 그리드가 보낸 행에는 id 가 포함돼야 해요.',
        );
      }
      await this.domains.update(id, { name: str(row.name), description: descOf(row) });
    }
    for (const rawId of envelope.deleted) {
      const id = toDomainId(rawId);
      if (id === null) {
        throw new BadRequestException('삭제할 도메인 id 가 올바르지 않아요.');
      }
      // 빈 도메인만 삭제 — 계정·역할이 하나라도 남아 있으면 막는다(고아·격리 붕괴 방지).
      const users = await this.store.countUsersByDomain(id);
      const roles = await this.store.countRolesByDomain(id);
      if (users > 0 || roles > 0) {
        throw new BadRequestException(
          `이 도메인엔 계정 ${users}개·역할 ${roles}개가 남아 있어 삭제할 수 없어요. 계정을 다른 도메인으로 옮기고 역할을 지운 뒤 다시 시도해 주세요.`,
        );
      }
      await this.domains.remove(id);
    }
  }

  /** 도메인 생성/수정/삭제는 super 독점 — principal.isSuper 단일 출처(typed 엔드포인트와 같은 판정)를 재사용한다. */
  private assertSuper(): void {
    const principal = this.principals.get();
    if (!principal) {
      throw new ForbiddenException('로그인이 필요한 작업이에요.');
    }
    if (!principal.isSuper) {
      throw new ForbiddenException(
        '도메인 관리는 플랫폼 운영자(super)만 할 수 있어요. 변경이 필요하면 플랫폼 운영자에게 요청해 주세요.',
      );
    }
  }
}
