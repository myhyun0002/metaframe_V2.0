import { randomUUID } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TermCategory, Terminology } from '../../../domain/model/terminology';
import { TerminologyRepository } from '../../../domain/port/out/terminology-repository';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import { TENANT_CONTEXT, TenantContext } from '../../../../shared/tenant/tenant-context';
import { TerminologyOrmEntity } from './terminology.orm-entity';

/**
 * 용어 레지스트리 저장소 포트의 TypeORM(Postgres) 구현 — terminologies 테이블 접근.
 *
 * 역할: 한 locale 의 용어를 전부 읽어 도메인 타입으로 돌려주고(맵 조립용), 복합키 기준 upsert/삭제를 한다.
 *       빌더 쓰기는 같은 키를 덮어쓴다(중복 안 쌓임).
 * 운영: 읽기는 용어 캐시 미스 때만, 쓰기는 빌더에서만. 자연키(domainId,category,name,locale)로 찾아
 *       있으면 value 만 갱신·없으면 새 uuid 로 삽입한다(surrogate id 안정 유지).
 *       모든 읽기/쓰기는 TenantContext 의 domainId 로 스코프된다(같은 용어 키도 테넌트별 행).
 */
@Injectable()
export class TypeOrmTerminologyRepository implements TerminologyRepository {
  constructor(
    @InjectRepository(TerminologyOrmEntity)
    private readonly terms: Repository<TerminologyOrmEntity>,
    @Inject(TENANT_CONTEXT) private readonly tenant: TenantContext,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
  ) {}

  // 현재 요청의 principal id — 감사 컬럼 기록용(인증 미도입·익명이면 null).
  private principalId(): string | null {
    return this.principals.get()?.userId ?? null;
  }

  async findAll(locale: string): Promise<Terminology[]> {
    const rows = await this.terms.find({ where: { locale, domainId: this.tenant.domainId() } });
    return rows.map((row) => ({
      category: row.category as TermCategory,
      name: row.name,
      locale: row.locale,
      value: row.value,
    }));
  }

  async upsert(term: Terminology): Promise<void> {
    // PK 가 surrogate id 라 ON CONFLICT upsert 는 id 까지 덮는다 — 자연키로 찾아 갱신/삽입을 가른다
    // (id 안정 유지·같은 라벨 키 재저장에도 중복 0).
    const keys = {
      domainId: this.tenant.domainId(),
      category: term.category,
      name: term.name,
      locale: term.locale,
    };
    const existing = await this.terms.findOne({ where: keys });
    if (existing) {
      await this.terms.update({ id: existing.id }, { value: term.value, updaterId: this.principalId() });
    } else {
      const principalId = this.principalId();
      await this.terms.save({
        id: randomUUID(),
        ...keys,
        value: term.value,
        creatorId: principalId,
        updaterId: principalId,
      });
    }
  }

  async delete(category: TermCategory, name: string, locale: string): Promise<void> {
    await this.terms.delete({ category, name, locale, domainId: this.tenant.domainId() });
  }
}
