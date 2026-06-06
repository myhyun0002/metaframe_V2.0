import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { pgUserMessage } from '../../../shared/persistence/pg-user-message';
import {
  applyGridQuery,
  GridPage,
  GridQuery,
  parseGridFilters,
  parsePositiveInt,
  SortDir,
} from '../../../shared/query/grid-query';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../../application/port/in/manage-platform.use-case';
import { EntityColumnDef, EntityDef } from '../domain/model/entity-def';
import { deriveGridOptions, normalizeFilterValues } from '../domain/model/grid-options';
import { sanitizeWriteValues, stripHiddenColumns } from '../domain/model/row-codec';
import {
  DYNAMIC_ENTITY_STORE,
  DynamicBulkChanges,
  DynamicEntityStore,
} from '../domain/port/out/dynamic-entity-store';
import {
  ENTITY_DEF_REPOSITORY,
  EntityDefRepository,
} from '../domain/port/out/entity-def-repository';
import { GenericBulkBody, GenericDataUseCase } from './port/in/generic-data.use-case';
import {
  REGISTER_ENTITY_USE_CASE,
  RegisterEntityUseCase,
} from './port/in/register-entity.use-case';

/** 그리드 기본 페이지 크기 — 화면 메타(menus.page_size)와 별개인 API 기본값. */
const DEFAULT_PAGE_SIZE = 20;

/** PG 에러 코드 — 테이블/컬럼이 아직 없을 때(메타만 있고 apply 전). 행동 안내로 바꿔 던진다. */
const PG_UNDEFINED_TABLE = '42P01';
const PG_UNDEFINED_COLUMN = '42703';

/**
 * 제네릭 데이터 유스케이스 — 등록된 어떤 동적 엔티티든 한 구현으로 읽고 쓴다(/data/:entity 본체).
 *
 * 역할: 검색·정렬·페이징=entity_columns 파생 화이트리스트(공유 applyGridQuery), 쓰기 값=col_type
 *       역직렬화+표준 컬럼 키 제거(서버 권위 — 테넌트·감사·id 는 저장소가 채운다), 응답=감사·테넌트
 *       컬럼 제거. clear_platform_cache_on_save 엔티티는 쓰기 후 메타 캐시 전체를 무효화한다.
 * 운영: 특정 엔티티를 아는 코드가 여기 생기면 안 된다(경계 신호 — 그 엔티티는 정적 승격 대상).
 */
@Injectable()
export class GenericDataService implements GenericDataUseCase {
  private readonly logger = new Logger(GenericDataService.name);

  constructor(
    @Inject(ENTITY_DEF_REPOSITORY) private readonly defs: EntityDefRepository,
    @Inject(REGISTER_ENTITY_USE_CASE) private readonly register: RegisterEntityUseCase,
    @Inject(DYNAMIC_ENTITY_STORE) private readonly store: DynamicEntityStore,
    @Inject(MANAGE_PLATFORM_USE_CASE) private readonly platform: ManagePlatformUseCase,
  ) {}

  async getPage(
    entityName: string,
    raw: Record<string, string>,
  ): Promise<GridPage<Record<string, unknown>> | null> {
    const found = await this.resolve(entityName);
    if (!found) return null;
    const { def, columns } = found;

    const options = deriveGridOptions(def, columns, DEFAULT_PAGE_SIZE);
    const query: GridQuery = {
      // 날짜류 필터 값은 비교 추출기와 같은 축(epoch)으로 정규화한다.
      filters: normalizeFilterValues(columns, parseGridFilters(raw, options.filterable)),
      sort: raw.sort || undefined,
      dir: raw.dir === 'asc' || raw.dir === 'desc' ? (raw.dir as SortDir) : undefined,
      page: parsePositiveInt(raw.page),
      size: parsePositiveInt(raw.size),
    };
    const rows = await this.guarded(def, () => this.store.findAll(def.name));
    const page = applyGridQuery(rows, query, options);
    return { items: page.items.map(stripHiddenColumns), total: page.total };
  }

  async getOne(entityName: string, id: string): Promise<Record<string, unknown> | null> {
    const found = await this.resolve(entityName);
    if (!found) return null;
    const row = await this.guarded(found.def, () => this.store.findById(found.def.name, id));
    return row ? stripHiddenColumns(row) : null;
  }

  async update(
    entityName: string,
    id: string,
    raw: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
    const found = await this.resolve(entityName);
    if (!found) return null;
    const values = sanitizeWriteValues(found.columns, raw);
    await this.write(found.def, { created: [], updated: [{ id, values }], deleted: [] });
    const row = await this.store.findById(found.def.name, id);
    return row ? stripHiddenColumns(row) : null;
  }

  async remove(entityName: string, id: string): Promise<boolean> {
    const found = await this.resolve(entityName);
    if (!found) return false;
    await this.write(found.def, { created: [], updated: [], deleted: [id] });
    return true;
  }

  async saveBulk(entityName: string, body: GenericBulkBody): Promise<boolean> {
    const found = await this.resolve(entityName);
    if (!found) return false;
    const { def, columns } = found;

    // 수정 행은 행값에서 id_field 를 뽑아 식별한다 — 없으면 어느 행인지 알 수 없어 안내(§7.6).
    const updated = (body.updated ?? []).map((row, index) => {
      const id = row[def.idField];
      if (id === undefined || id === null || id === '') {
        throw new BadRequestException(
          `updated[${index}] 에 ${def.idField}(행 식별값)가 없어요. 수정할 행의 ${def.idField} 를 포함해 다시 저장해 주세요.`,
        );
      }
      return { id: id as string | number, values: sanitizeWriteValues(columns, row) };
    });
    const changes: DynamicBulkChanges = {
      created: (body.created ?? []).map((row) => sanitizeWriteValues(columns, row)),
      updated,
      deleted: body.deleted ?? [],
    };
    await this.write(def, changes);
    this.logger.log(
      `제네릭 bulk 반영 (entity=${def.name}, +${changes.created.length} ~${changes.updated.length} -${changes.deleted.length})`,
    );
    return true;
  }

  /** 이름으로 정의+컬럼을 찾고 미등록이면 등록까지 보장한다 — 미정의(=404)면 null. */
  private async resolve(
    entityName: string,
  ): Promise<{ def: EntityDef; columns: EntityColumnDef[] } | null> {
    const def = await this.register.ensureRegistered(entityName);
    if (!def) return null;
    const columns = await this.defs.findColumns(def.id);
    return { def, columns };
  }

  /** 쓰기 공통 경로 — 단일 트랜잭션 반영 후 캐시 플래그 엔티티면 platform 캐시 전체 무효화. */
  private async write(def: EntityDef, changes: DynamicBulkChanges): Promise<void> {
    await this.guarded(def, () => this.store.applyBulk(def.name, changes));
    // terminology 류는 값이 화면 메타 캐시에 baked-in — 저장 즉시 라벨이 반영되게 전체 무효화.
    if (def.clearPlatformCacheOnSave) await this.platform.clearCaches();
  }

  /** DB 거부를 행동 안내(4xx)로 바꿔 던진다 — 테이블 미존재(apply 전)·제약 위반·형식 불일치(§7.6). */
  private async guarded<T>(def: EntityDef, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === PG_UNDEFINED_TABLE || code === PG_UNDEFINED_COLUMN) {
        throw new BadRequestException(
          `엔티티 '${def.name}' 의 테이블이 아직 없거나 정의와 달라요. ` +
            `[엔티티 생성/적용]으로 스키마를 먼저 적용해 주세요.`,
        );
      }
      // 그 밖의 PG 거부(NOT NULL 누락·중복·길이 초과 등)는 raw 500 대신 사용자 안내로(공유 헬퍼).
      const userMessage = pgUserMessage(error);
      if (userMessage) throw new BadRequestException(userMessage);
      throw error;
    }
  }
}
