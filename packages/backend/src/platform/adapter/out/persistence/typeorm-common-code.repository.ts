import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { In, Repository } from 'typeorm';
import { GridPage } from '../../../../shared/query/grid-query';
import { queryPage } from '../../../../shared/query/query-runner';
import { QuerySpec } from '../../../../shared/query/query-spec';
import { CommonCode, CommonCodeDetail } from '../../../domain/model/common-code';
import {
  CommonCodeDetailChanges,
  CommonCodeGroupChanges,
  CommonCodePatch,
  CommonCodeRepository,
  NewCommonCode,
} from '../../../domain/port/out/common-code-repository';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import { TENANT_CONTEXT, TenantContext } from '../../../../shared/tenant/tenant-context';
import { CommonCodeMapper } from './common-code.mapper';
import { CommonCodeOrmEntity } from './common-code.orm-entity';
import { CommonCodeDetailOrmEntity } from './common-code-detail.orm-entity';

/** 객체에서 undefined 값 키를 떼어낸다 — 부분 수정(update)이 안 보낸 컬럼을 건드리지 않게. */
function pruneUndefined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/**
 * 공통코드 저장소 포트의 TypeORM(Postgres) 구현 — common_codes/common_code_details 두 테이블 접근.
 *
 * 역할: 도메인 타입과 ORM 엔티티를 매퍼로 주고받으며 읽기(코드 캐시 채움용)와 시드·관리 화면의
 *       CRUD/bulk 를 수행한다.
 * 운영: 모든 읽기/쓰기는 TenantContext 의 domainId 로 스코프된다. 코드값 bulk 는 단일 트랜잭션 —
 *       생성은 한 번에 모아 insert 하고(batch), 부분 실패 시 전체가 롤백된다.
 */
@Injectable()
export class TypeOrmCommonCodeRepository implements CommonCodeRepository {
  private readonly logger = new Logger(TypeOrmCommonCodeRepository.name);

  constructor(
    @InjectRepository(CommonCodeOrmEntity)
    private readonly groups: Repository<CommonCodeOrmEntity>,
    @InjectRepository(CommonCodeDetailOrmEntity)
    private readonly details: Repository<CommonCodeDetailOrmEntity>,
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

  async findAllGroups(): Promise<CommonCode[]> {
    const rows = await this.groups.find({
      where: { domainId: this.tenant.domainId() },
      order: { name: 'ASC' },
    });
    return rows.map((row) => CommonCodeMapper.toGroup(row));
  }

  // 그룹 한 페이지를 SQL 로 — 검색·정렬·페이징을 DB 에 내리고 현재 테넌트로 스코프한다.
  async findGroupsPage(spec: QuerySpec<CommonCode>): Promise<GridPage<CommonCode>> {
    const page = await queryPage(
      this.groups,
      spec as QuerySpec<CommonCodeOrmEntity>,
      { domainId: this.tenant.domainId() },
    );
    return { items: page.items.map((row) => CommonCodeMapper.toGroup(row)), total: page.total };
  }

  async findGroupById(id: string): Promise<CommonCode | null> {
    const row = await this.groups.findOne({ where: { id, domainId: this.tenant.domainId() } });
    return row ? CommonCodeMapper.toGroup(row) : null;
  }

  async findGroupByName(name: string): Promise<CommonCode | null> {
    const row = await this.groups.findOne({ where: { name, domainId: this.tenant.domainId() } });
    return row ? CommonCodeMapper.toGroup(row) : null;
  }

  async findDetails(parentId: string): Promise<CommonCodeDetail[]> {
    const rows = await this.details.find({
      where: { parentId, domainId: this.tenant.domainId() },
      order: { rank: 'ASC' },
    });
    return rows.map((row) => CommonCodeMapper.toDetail(row));
  }

  async insertGroup(input: NewCommonCode): Promise<CommonCode> {
    const saved = await this.groups.save(CommonCodeMapper.fromNewGroup(input, this.tenant.domainId(), this.principalId()));
    this.logger.log(`공통코드 그룹 생성 (name=${saved.name})`);
    return CommonCodeMapper.toGroup(saved);
  }

  async updateGroup(id: string, patch: CommonCodePatch): Promise<CommonCode | null> {
    await this.groups.update(
      { id, domainId: this.tenant.domainId() },
      this.withUpdater(patch) as QueryDeepPartialEntity<CommonCodeOrmEntity>,
    );
    return this.findGroupById(id);
  }

  async deleteGroup(id: string): Promise<void> {
    // 그룹과 딸린 코드값을 한 트랜잭션으로 지운다 — 고아 코드값이 남지 않게.
    const domainId = this.tenant.domainId();
    await this.groups.manager.transaction(async (em) => {
      await em.delete(CommonCodeDetailOrmEntity, { parentId: id, domainId });
      await em.delete(CommonCodeOrmEntity, { id, domainId });
    });
  }

  async applyDetailChanges(parentId: string, changes: CommonCodeDetailChanges): Promise<void> {
    const domainId = this.tenant.domainId();
    // created/updated/deleted 를 한 트랜잭션으로 — 부분 성공이 데이터를 어중간하게 남기지 않는다.
    await this.details.manager.transaction(async (em) => {
      if (changes.deleted.length > 0) {
        await em.delete(CommonCodeDetailOrmEntity, { id: In(changes.deleted), parentId, domainId });
      }
      for (const { id, patch } of changes.updated) {
        await em.update(
          CommonCodeDetailOrmEntity,
          { id, parentId, domainId },
          this.withUpdater(patch) as QueryDeepPartialEntity<CommonCodeDetailOrmEntity>,
        );
      }
      if (changes.created.length > 0) {
        // 생성분은 모아서 한 번에 insert 한다(batch).
        await em.save(
          changes.created.map((input) => CommonCodeMapper.fromNewDetail(input, parentId, domainId, this.principalId())),
        );
      }
    });
    this.logger.log(
      `공통코드 코드값 bulk 반영 (parentId=${parentId}, +${changes.created.length} ~${changes.updated.length} -${changes.deleted.length})`,
    );
  }

  async applyGroupChanges(changes: CommonCodeGroupChanges): Promise<void> {
    const domainId = this.tenant.domainId();
    // created/updated/deleted 를 한 트랜잭션으로 — 부분 성공이 데이터를 어중간하게 남기지 않는다.
    await this.groups.manager.transaction(async (em) => {
      if (changes.deleted.length > 0) {
        // 삭제 그룹의 코드값을 먼저 지운다(고아 행 방지) — deleteGroup 과 같은 동반 삭제.
        await em.delete(CommonCodeDetailOrmEntity, { parentId: In(changes.deleted), domainId });
        await em.delete(CommonCodeOrmEntity, { id: In(changes.deleted), domainId });
      }
      for (const { id, patch } of changes.updated) {
        await em.update(
          CommonCodeOrmEntity,
          { id, domainId },
          this.withUpdater(patch) as QueryDeepPartialEntity<CommonCodeOrmEntity>,
        );
      }
      if (changes.created.length > 0) {
        // 생성분은 모아서 한 번에 insert 한다(batch).
        await em.save(changes.created.map((input) => CommonCodeMapper.fromNewGroup(input, domainId, this.principalId())));
      }
    });
    this.logger.log(
      `공통코드 그룹 bulk 반영 (+${changes.created.length} ~${changes.updated.length} -${changes.deleted.length})`,
    );
  }
}
