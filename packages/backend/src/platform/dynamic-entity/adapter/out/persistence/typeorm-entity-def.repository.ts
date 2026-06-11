import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { In, Repository } from 'typeorm';
import { GridPage } from '../../../../../shared/query/grid-query';
import { queryPage } from '../../../../../shared/query/query-runner';
import { QuerySpec } from '../../../../../shared/query/query-spec';
import { EntityColumnDef, EntityDef } from '../../../domain/model/entity-def';
import {
  EntityColumnChanges,
  EntityDefChanges,
  EntityDefRepository,
} from '../../../domain/port/out/entity-def-repository';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../../shared/auth/current-principal';
import {
  TENANT_CONTEXT,
  TenantContext,
} from '../../../../../shared/tenant/tenant-context';
import { EntityChildDefOrmEntity } from './entity-child-def.orm-entity';
import { EntityColumnDefOrmEntity } from './entity-column-def.orm-entity';
import { EntityDefMapper } from './entity-def.mapper';
import { EntityDefOrmEntity } from './entity-def.orm-entity';

/** 객체에서 undefined 값 키를 떼어낸다 — 부분 수정(update)이 안 보낸 컬럼을 건드리지 않게. */
function pruneUndefined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/**
 * 동적 엔티티 메타 저장소 포트의 TypeORM(Postgres) 구현 — entities/entity_columns 읽기·쓰기(메인 DataSource).
 *
 * 역할: 부팅 부트스트랩·DDL 게이트·제네릭 CRUD 에 정의를 공급하고, 관리 화면(/settings/entities)의
 *       bulk 저장을 단일 트랜잭션으로 반영한다.
 * 운영: 모든 조회·쓰기는 TenantContext 의 domainId 로 스코프된다(다른 테넌트 정의는 안 보인다).
 *       엔티티 삭제는 컬럼·자식 관계 정의를 동반 삭제한다(고아 행 방지 — 동적 테이블·데이터는 보존).
 */
@Injectable()
export class TypeOrmEntityDefRepository implements EntityDefRepository {
  private readonly logger = new Logger(TypeOrmEntityDefRepository.name);

  constructor(
    @InjectRepository(EntityDefOrmEntity)
    private readonly defs: Repository<EntityDefOrmEntity>,
    @InjectRepository(EntityColumnDefOrmEntity)
    private readonly columns: Repository<EntityColumnDefOrmEntity>,
    @Inject(TENANT_CONTEXT) private readonly tenant: TenantContext,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
  ) {}

  // 현재 요청의 principal id — 감사 컬럼 기록용(인증 미도입·익명이면 null).
  private principalId(): string | null {
    return this.principals.get()?.userId ?? null;
  }

  // 부분 수정 패치에 수정자 기록을 병합한다 — 모든 update 가 같은 규칙을 쓴다.
  private withUpdater<T extends object>(patch: T): Partial<T> & { updaterId: string | null } {
    return { ...pruneUndefined(patch), updaterId: this.principalId() };
  }

  async findAll(): Promise<EntityDef[]> {
    const rows = await this.defs.find({
      where: { domainId: this.tenant.domainId() },
      order: { name: 'ASC' },
    });
    return rows.map((row) => EntityDefMapper.toDef(row));
  }

  // 엔티티 정의 한 페이지를 SQL 로 — 검색·정렬·페이징을 DB 에 내리고 현재 테넌트로 스코프한다.
  async findDefsPage(spec: QuerySpec<EntityDef>): Promise<GridPage<EntityDef>> {
    const page = await queryPage(
      this.defs,
      spec as QuerySpec<EntityDefOrmEntity>,
      { domainId: this.tenant.domainId() },
    );
    return { items: page.items.map((row) => EntityDefMapper.toDef(row)), total: page.total };
  }

  async findById(id: string): Promise<EntityDef | null> {
    const row = await this.defs.findOne({ where: { id, domainId: this.tenant.domainId() } });
    return row ? EntityDefMapper.toDef(row) : null;
  }

  async findByName(name: string): Promise<EntityDef | null> {
    const row = await this.defs.findOne({ where: { name, domainId: this.tenant.domainId() } });
    return row ? EntityDefMapper.toDef(row) : null;
  }

  async findColumns(entityId: string): Promise<EntityColumnDef[]> {
    const rows = await this.columns.find({
      where: { entityId, domainId: this.tenant.domainId() },
      order: { rank: 'ASC' },
    });
    return rows.map((row) => EntityDefMapper.toColumn(row));
  }

  async applyEntityChanges(changes: EntityDefChanges): Promise<void> {
    const domainId = this.tenant.domainId();
    // created/updated/deleted 를 한 트랜잭션으로 — 부분 성공이 메타를 어중간하게 남기지 않는다.
    await this.defs.manager.transaction(async (em) => {
      if (changes.deleted.length > 0) {
        // 삭제 엔티티의 컬럼·자식 관계 정의를 먼저 지운다(고아 행 방지) — 동적 테이블·데이터는 보존(졸업 동형).
        await em.delete(EntityColumnDefOrmEntity, { entityId: In(changes.deleted), domainId });
        await em.delete(EntityChildDefOrmEntity, { entityId: In(changes.deleted), domainId });
        await em.delete(EntityChildDefOrmEntity, { childEntityId: In(changes.deleted), domainId });
        await em.delete(EntityDefOrmEntity, { id: In(changes.deleted), domainId });
      }
      for (const { id, patch } of changes.updated) {
        await em.update(
          EntityDefOrmEntity,
          { id, domainId },
          this.withUpdater(patch) as QueryDeepPartialEntity<EntityDefOrmEntity>,
        );
      }
      if (changes.created.length > 0) {
        // 생성분은 모아서 한 번에 insert 한다(batch).
        await em.save(changes.created.map((input) => EntityDefMapper.fromNewDef(input, domainId, this.principalId())));
      }
    });
    this.logger.log(
      `엔티티 정의 bulk 반영 (+${changes.created.length} ~${changes.updated.length} -${changes.deleted.length})`,
    );
  }

  async applyColumnChanges(entityId: string, changes: EntityColumnChanges): Promise<void> {
    const domainId = this.tenant.domainId();
    await this.columns.manager.transaction(async (em) => {
      if (changes.deleted.length > 0) {
        await em.delete(EntityColumnDefOrmEntity, { id: In(changes.deleted), entityId, domainId });
      }
      for (const { id, patch } of changes.updated) {
        await em.update(
          EntityColumnDefOrmEntity,
          { id, entityId, domainId },
          this.withUpdater(patch) as QueryDeepPartialEntity<EntityColumnDefOrmEntity>,
        );
      }
      if (changes.created.length > 0) {
        await em.save(
          changes.created.map((input) => EntityDefMapper.fromNewColumn(input, entityId, domainId, this.principalId())),
        );
      }
    });
    this.logger.log(
      `엔티티 컬럼 bulk 반영 (entityId=${entityId}, +${changes.created.length} ~${changes.updated.length} -${changes.deleted.length})`,
    );
  }
}
