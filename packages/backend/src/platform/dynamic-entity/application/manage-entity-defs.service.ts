import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import {
  CRUD_PERMISSION_PROVISIONER,
  CrudPermissionProvisioner,
} from '../../../shared/auth/crud-permission-provisioner';
import { pgUserMessage } from '../../../shared/persistence/pg-user-message';
import { GridPage } from '../../../shared/query/grid-query';
import { gridRawToSpec } from '../../../shared/query/grid-to-spec';
import { ENTITY_DEF_GRID_SPEC, EntityDef } from '../domain/model/entity-def';
import {
  ENTITY_DEF_REPOSITORY,
  EntityColumnChanges,
  EntityDefChanges,
  EntityDefRepository,
} from '../domain/port/out/entity-def-repository';
import {
  EntityColumnRef,
  EntityDefDetail,
  ManageEntityDefsUseCase,
  SetColumnRefResult,
} from './port/in/manage-entity-defs.use-case';

/**
 * 엔티티 메타 관리 유스케이스 — 관리 화면(/settings/entities)의 읽기 grid 와 bulk 쓰기를 처리한다.
 *
 * 역할: 목록은 전체를 읽어 메모리에서 필터·정렬·페이징(공통코드 동형·어드민 규모), 쓰기는 저장소의
 *       단일 트랜잭션 bulk 에 위임한다. 메타 변경은 DB 에만 반영된다 — 실제 테이블·런타임 등록 반영은
 *       [엔티티 생성/적용](DDL 게이트)이 재등록으로 가져간다(저장≠적용 분리).
 * 운영: 관리 화면에서만 호출되는 저빈도 경로. 캐시 없음(엔티티 메타는 요청마다 DB 읽기).
 */
@Injectable()
export class ManageEntityDefsService implements ManageEntityDefsUseCase {
  private readonly logger = new Logger(ManageEntityDefsService.name);

  constructor(
    @Inject(ENTITY_DEF_REPOSITORY) private readonly defs: EntityDefRepository,
    @Inject(CRUD_PERMISSION_PROVISIONER) private readonly crudPermissions: CrudPermissionProvisioner,
  ) {}

  listPage(raw: Record<string, string>): Promise<GridPage<EntityDef>> {
    return this.defs.findDefsPage(gridRawToSpec(raw, ENTITY_DEF_GRID_SPEC));
  }

  async getDetail(id: string): Promise<EntityDefDetail | null> {
    const def = await this.defs.findById(id);
    if (!def) return null;
    const columns = await this.defs.findColumns(id);
    return { ...def, columns };
  }

  async saveEntities(changes: EntityDefChanges): Promise<void> {
    await this.guarded(() => this.defs.applyEntityChanges(changes));
    // 새로 만든 엔티티마다 CRUD 권한 4종을 멱등 시드한다 — 인증 미도입이면 no-op(레지스트리 미등록).
    // 시드되면 그 엔티티의 /data 동작이 CRUD 가드의 opt-in 게이트에 들어온다.
    for (const created of changes.created) {
      await this.crudPermissions.provisionForEntity(created.name);
    }
  }

  async saveColumns(entityId: string, changes: EntityColumnChanges): Promise<boolean> {
    const def = await this.defs.findById(entityId);
    if (!def) return false;
    await this.guarded(() => this.defs.applyColumnChanges(entityId, changes));
    return true;
  }

  // 이름으로 엔티티·컬럼을 찾아 그 컬럼의 참조 메타만 부분 갱신한다(다른 컬럼 속성 불변).
  // 엔티티/컬럼이 없으면 조용히 멈춘다 — 시스템 화면(엔티티 없는 menu 컬럼)이나 미동기화 컬럼은 정상 흐름.
  async setColumnRef(
    entityName: string,
    columnName: string,
    ref: EntityColumnRef,
  ): Promise<SetColumnRefResult> {
    const def = await this.defs.findByName(entityName);
    if (!def) return 'no-entity';
    const columns = await this.defs.findColumns(def.id);
    const target = columns.find((column) => column.name === columnName);
    if (!target) return 'no-column';
    await this.guarded(() =>
      this.defs.applyColumnChanges(def.id, {
        created: [],
        updated: [{ id: target.id, patch: { ...ref } }],
        deleted: [],
      }),
    );
    return 'ok';
  }

  /** DB 거부(중복 이름 등)를 raw 500 대신 사용자 안내(4xx)로 바꿔 던진다(§7.6 — 공유 헬퍼). */
  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      const userMessage = pgUserMessage(error);
      if (userMessage) throw new BadRequestException(userMessage);
      throw error;
    }
  }
}
