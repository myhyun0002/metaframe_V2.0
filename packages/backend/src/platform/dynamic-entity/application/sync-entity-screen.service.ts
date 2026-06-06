import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  GET_SCREEN_META_USE_CASE,
  GetScreenMetaUseCase,
} from '../../application/port/in/get-screen-meta.use-case';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../../application/port/in/manage-platform.use-case';
import {
  composeSyncScreen,
  SYNC_PARENT_PATH,
  SyncColumnSpec,
} from '../domain/model/screen-sync';
import {
  DYNAMIC_ENTITY_STORE,
  DynamicEntityStore,
} from '../domain/port/out/dynamic-entity-store';
import {
  ENTITY_DEF_REPOSITORY,
  EntityDefRepository,
} from '../domain/port/out/entity-def-repository';
import {
  REGISTER_ENTITY_USE_CASE,
  RegisterEntityUseCase,
} from './port/in/register-entity.use-case';
import {
  SyncEntityScreenUseCase,
  SyncScreenResult,
} from './port/in/sync-entity-screen.use-case';

/**
 * 화면 동기화 유스케이스 — 엔티티 메타에서 관리 화면(menus/menu_columns/menu_buttons 행)을 만든다.
 *
 * 역할: 동기화 산출 순수 함수(composeSyncScreen)의 계획을 platform 쓰기 유스케이스로 옮겨 적는다.
 *       빌더 편집 우선 — 화면이 없으면 통째로 생성(메뉴+컬럼+기본 CRUD 버튼+라벨 용어), 있으면 새 컬럼
 *       행만 추가한다(기존 행·버튼·라벨은 안 덮음 — 재동기화 멱등).
 * 운영: [동기화] 버튼(POST /entities/:id/sync)이 부른다. 쓰기마다 platform 캐시가 무효화되므로
 *       사이드바·화면이 다음 읽기에 바로 나타난다(재기동 불필요).
 */
@Injectable()
export class SyncEntityScreenService implements SyncEntityScreenUseCase {
  private readonly logger = new Logger(SyncEntityScreenService.name);

  constructor(
    @Inject(REGISTER_ENTITY_USE_CASE) private readonly register: RegisterEntityUseCase,
    @Inject(ENTITY_DEF_REPOSITORY) private readonly defs: EntityDefRepository,
    @Inject(DYNAMIC_ENTITY_STORE) private readonly store: DynamicEntityStore,
    @Inject(GET_SCREEN_META_USE_CASE) private readonly screens: GetScreenMetaUseCase,
    @Inject(MANAGE_PLATFORM_USE_CASE) private readonly platform: ManagePlatformUseCase,
  ) {}

  async sync(entityId: string): Promise<SyncScreenResult | null> {
    // 재등록으로 메타 최신화·검증을 거치고, 실제 매핑된 컬럼(편입=존재 컬럼만)을 확보한다.
    const def = await this.register.registerById(entityId);
    if (!def) return null;
    const columns = await this.defs.findColumns(def.id);
    const mapped = this.store.registered(def.name)?.mappedColumnNames ?? [];
    const plan = composeSyncScreen(def, columns, mapped);

    const existing = await this.screens.execute(plan.menu.path);
    if (!existing) {
      // 설정 그룹이 있으면 그 아래로(없으면 루트) — 위치는 기본값일 뿐, 생성 후 빌더에서 자유 이동.
      const parent = await this.screens.execute(SYNC_PARENT_PATH);
      const { label: menuLabel, ...menuRow } = plan.menu;
      const menu = await this.platform.createMenu({
        ...menuRow,
        parentId: parent?.menu.id ?? null,
      });
      await this.platform.setTerminology('menu', plan.menu.name, menuLabel);
      for (const column of plan.columns) await this.createColumn(menu.id, column);
      for (const button of plan.buttons) {
        const { label, ...row } = button;
        await this.platform.setTerminology('button', button.name, label);
        await this.platform.createButton({ ...row, menuId: menu.id });
      }
      this.logger.log(
        `화면 동기화 — 신규 생성 (entity=${def.name}, path=${plan.menu.path}, 컬럼 ${plan.columns.length})`,
      );
      return {
        createdMenu: true,
        createdColumns: plan.columns.length,
        createdButtons: plan.buttons.length,
        path: plan.menu.path,
      };
    }

    // 빌더 편집 우선 — 이미 있는 화면은 새 컬럼 행만 추가한다(기존 컬럼·버튼·라벨 불변).
    const have = new Set(existing.columns.map((column) => column.name));
    const fresh = plan.columns.filter((column) => !have.has(column.name));
    for (const column of fresh) await this.createColumn(existing.menu.id, column);
    this.logger.log(
      `화면 동기화 — 기존 화면에 새 컬럼만 추가 (entity=${def.name}, path=${plan.menu.path}, +${fresh.length})`,
    );
    return {
      createdMenu: false,
      createdColumns: fresh.length,
      createdButtons: 0,
      path: plan.menu.path,
    };
  }

  /** 컬럼 행 1개 생성 + 헤더 라벨을 용어(유효 키의 뒷부분)로 upsert 한다(시드 컨벤션 동형). */
  private async createColumn(menuId: string, spec: SyncColumnSpec): Promise<void> {
    const { label, ...row } = spec;
    await this.platform.setTerminology('label', spec.term.replace(/^label\./, ''), label);
    await this.platform.createColumn({ ...row, menuId });
  }
}
