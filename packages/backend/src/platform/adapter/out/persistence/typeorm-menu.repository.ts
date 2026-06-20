import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { In, Repository } from 'typeorm';
import { Menu } from '../../../domain/model/menu';
import { MenuColumn } from '../../../domain/model/menu-column';
import { MenuButton } from '../../../domain/model/menu-button';
import { MenuDetail, MenuDetailButton, MenuDetailColumn } from '../../../domain/model/menu-detail';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import {
  MenuButtonPatch,
  MenuColumnPatch,
  MenuDetailButtonPatch,
  MenuDetailColumnPatch,
  MenuDetailPatch,
  MenuPatch,
  MenuRepository,
  NewMenu,
  NewMenuButton,
  NewMenuColumn,
  NewMenuDetail,
  NewMenuDetailButton,
  NewMenuDetailColumn,
} from '../../../domain/port/out/menu-repository';
import { TENANT_CONTEXT, TenantContext } from '../../../../shared/tenant/tenant-context';
import { MenuMapper } from './menu.mapper';
import { MenuDetailMapper } from './menu-detail.mapper';
import { MenuOrmEntity } from './menu.orm-entity';
import { MenuColumnOrmEntity } from './menu-column.orm-entity';
import { MenuButtonOrmEntity } from './menu-button.orm-entity';
import { MenuDetailOrmEntity } from './menu-detail.orm-entity';
import { MenuDetailColumnOrmEntity } from './menu-detail-column.orm-entity';
import { MenuDetailButtonOrmEntity } from './menu-detail-button.orm-entity';

/** 객체에서 undefined 값 키를 떼어낸다 — 부분 수정(update)이 안 보낸 컬럼을 건드리지 않게. */
function pruneUndefined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/**
 * 플랫폼 메타 저장소 포트의 TypeORM(Postgres) 구현 — menus/menu_columns/menu_buttons 와
 * master-detail 3테이블(menu_details/menu_detail_columns/menu_detail_buttons) 접근.
 *
 * 역할: 도메인 타입과 ORM 엔티티를 매퍼로 주고받으며 읽기(트리·화면 메타용)와 빌더 CRUD 를 수행한다.
 * 운영: 읽기는 캐시 미스 때만, 쓰기는 관리 UI 에서만 들어온다. update 는 보낸 필드만 바꾸고(부분 수정),
 *       바뀐 행을 다시 읽어 도메인으로 돌려준다(대상이 없으면 null). 모든 읽기/쓰기는 TenantContext 의
 *       domainId 로 스코프된다 — 다른 테넌트의 행은 보이지도, 바뀌지도 않는다.
 */
@Injectable()
export class TypeOrmMenuRepository implements MenuRepository {
  private readonly logger = new Logger(TypeOrmMenuRepository.name);

  constructor(
    @InjectRepository(MenuOrmEntity)
    private readonly menus: Repository<MenuOrmEntity>,
    @InjectRepository(MenuColumnOrmEntity)
    private readonly columns: Repository<MenuColumnOrmEntity>,
    @InjectRepository(MenuButtonOrmEntity)
    private readonly buttons: Repository<MenuButtonOrmEntity>,
    @InjectRepository(MenuDetailOrmEntity)
    private readonly details: Repository<MenuDetailOrmEntity>,
    @InjectRepository(MenuDetailColumnOrmEntity)
    private readonly detailColumns: Repository<MenuDetailColumnOrmEntity>,
    @InjectRepository(MenuDetailButtonOrmEntity)
    private readonly detailButtons: Repository<MenuDetailButtonOrmEntity>,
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

  async findAllMenus(): Promise<Menu[]> {
    const rows = await this.menus.find({ where: { domainId: this.tenant.domainId() } });
    return rows.map((row) => MenuMapper.toMenu(row));
  }

  async findMenuById(id: string): Promise<Menu | null> {
    const row = await this.menus.findOne({ where: { id, domainId: this.tenant.domainId() } });
    return row ? MenuMapper.toMenu(row) : null;
  }

  async findMenuByPath(path: string): Promise<Menu | null> {
    const row = await this.menus.findOne({ where: { path, domainId: this.tenant.domainId() } });
    return row ? MenuMapper.toMenu(row) : null;
  }

  async findMenuByResourceUrl(resourceUrl: string): Promise<Menu | null> {
    const row = await this.menus.findOne({ where: { resourceUrl, domainId: this.tenant.domainId() } });
    return row ? MenuMapper.toMenu(row) : null;
  }

  async findColumnsByMenuId(menuId: string): Promise<MenuColumn[]> {
    const rows = await this.columns.find({ where: { menuId, domainId: this.tenant.domainId() } });
    return rows.map((row) => MenuMapper.toColumn(row));
  }

  async findButtonsByMenuId(menuId: string): Promise<MenuButton[]> {
    const rows = await this.buttons.find({ where: { menuId, domainId: this.tenant.domainId() } });
    return rows.map((row) => MenuMapper.toButton(row));
  }

  async findDetailsByMenuId(menuId: string): Promise<MenuDetail[]> {
    const rows = await this.details.find({ where: { menuId, domainId: this.tenant.domainId() } });
    return rows.map((row) => MenuDetailMapper.toDetail(row));
  }

  async findDetailColumns(detailIds: string[]): Promise<MenuDetailColumn[]> {
    if (detailIds.length === 0) return [];
    const rows = await this.detailColumns.find({
      where: { menuDetailId: In(detailIds), domainId: this.tenant.domainId() },
    });
    return rows.map((row) => MenuDetailMapper.toDetailColumn(row));
  }

  async findDetailButtons(detailIds: string[]): Promise<MenuDetailButton[]> {
    if (detailIds.length === 0) return [];
    const rows = await this.detailButtons.find({
      where: { menuDetailId: In(detailIds), domainId: this.tenant.domainId() },
    });
    return rows.map((row) => MenuDetailMapper.toDetailButton(row));
  }

  async insertMenu(input: NewMenu): Promise<Menu> {
    const saved = await this.menus.save(MenuMapper.fromNewMenu(input, this.tenant.domainId(), this.principalId()));
    this.logger.log(`메뉴 생성 (path=${saved.path})`);
    return MenuMapper.toMenu(saved);
  }

  async updateMenu(id: string, patch: MenuPatch): Promise<Menu | null> {
    await this.menus.update(
      { id, domainId: this.tenant.domainId() },
      this.withUpdater(patch) as QueryDeepPartialEntity<MenuOrmEntity>,
    );
    return this.findMenuById(id);
  }

  async deleteMenu(id: string): Promise<void> {
    await this.menus.delete({ id, domainId: this.tenant.domainId() });
  }

  async insertColumn(input: NewMenuColumn): Promise<MenuColumn> {
    const saved = await this.columns.save(MenuMapper.fromNewColumn(input, this.tenant.domainId(), this.principalId()));
    return MenuMapper.toColumn(saved);
  }

  async updateColumn(id: string, patch: MenuColumnPatch): Promise<MenuColumn | null> {
    await this.columns.update(
      { id, domainId: this.tenant.domainId() },
      this.withUpdater(patch) as QueryDeepPartialEntity<MenuColumnOrmEntity>,
    );
    const row = await this.columns.findOne({ where: { id, domainId: this.tenant.domainId() } });
    return row ? MenuMapper.toColumn(row) : null;
  }

  async deleteColumn(id: string): Promise<void> {
    await this.columns.delete({ id, domainId: this.tenant.domainId() });
  }

  async insertButton(input: NewMenuButton): Promise<MenuButton> {
    const saved = await this.buttons.save(MenuMapper.fromNewButton(input, this.tenant.domainId(), this.principalId()));
    return MenuMapper.toButton(saved);
  }

  async updateButton(id: string, patch: MenuButtonPatch): Promise<MenuButton | null> {
    await this.buttons.update(
      { id, domainId: this.tenant.domainId() },
      this.withUpdater(patch) as QueryDeepPartialEntity<MenuButtonOrmEntity>,
    );
    const row = await this.buttons.findOne({ where: { id, domainId: this.tenant.domainId() } });
    return row ? MenuMapper.toButton(row) : null;
  }

  async deleteButton(id: string): Promise<void> {
    await this.buttons.delete({ id, domainId: this.tenant.domainId() });
  }

  async insertDetail(input: NewMenuDetail): Promise<MenuDetail> {
    const saved = await this.details.save(
      MenuDetailMapper.fromNewDetail(input, this.tenant.domainId(), this.principalId()),
    );
    this.logger.log(`상세 섹션 생성 (menuId=${saved.menuId} name=${saved.name})`);
    return MenuDetailMapper.toDetail(saved);
  }

  async updateDetail(id: string, patch: MenuDetailPatch): Promise<MenuDetail | null> {
    await this.details.update(
      { id, domainId: this.tenant.domainId() },
      this.withUpdater(patch) as QueryDeepPartialEntity<MenuDetailOrmEntity>,
    );
    const row = await this.details.findOne({ where: { id, domainId: this.tenant.domainId() } });
    return row ? MenuDetailMapper.toDetail(row) : null;
  }

  // 섹션 삭제는 자식 컬럼·버튼을 동반 삭제한다(FK 없는 ID 참조라 고아 행을 여기서 막는다).
  async deleteDetail(id: string): Promise<void> {
    const domainId = this.tenant.domainId();
    await this.detailColumns.delete({ menuDetailId: id, domainId });
    await this.detailButtons.delete({ menuDetailId: id, domainId });
    await this.details.delete({ id, domainId });
  }

  async insertDetailColumn(input: NewMenuDetailColumn): Promise<MenuDetailColumn> {
    const saved = await this.detailColumns.save(
      MenuDetailMapper.fromNewDetailColumn(input, this.tenant.domainId(), this.principalId()),
    );
    return MenuDetailMapper.toDetailColumn(saved);
  }

  async updateDetailColumn(
    id: string,
    patch: MenuDetailColumnPatch,
  ): Promise<MenuDetailColumn | null> {
    await this.detailColumns.update(
      { id, domainId: this.tenant.domainId() },
      this.withUpdater(patch) as QueryDeepPartialEntity<MenuDetailColumnOrmEntity>,
    );
    const row = await this.detailColumns.findOne({
      where: { id, domainId: this.tenant.domainId() },
    });
    return row ? MenuDetailMapper.toDetailColumn(row) : null;
  }

  async deleteDetailColumn(id: string): Promise<void> {
    await this.detailColumns.delete({ id, domainId: this.tenant.domainId() });
  }

  async insertDetailButton(input: NewMenuDetailButton): Promise<MenuDetailButton> {
    const saved = await this.detailButtons.save(
      MenuDetailMapper.fromNewDetailButton(input, this.tenant.domainId(), this.principalId()),
    );
    return MenuDetailMapper.toDetailButton(saved);
  }

  async updateDetailButton(
    id: string,
    patch: MenuDetailButtonPatch,
  ): Promise<MenuDetailButton | null> {
    await this.detailButtons.update(
      { id, domainId: this.tenant.domainId() },
      this.withUpdater(patch) as QueryDeepPartialEntity<MenuDetailButtonOrmEntity>,
    );
    const row = await this.detailButtons.findOne({
      where: { id, domainId: this.tenant.domainId() },
    });
    return row ? MenuDetailMapper.toDetailButton(row) : null;
  }

  async deleteDetailButton(id: string): Promise<void> {
    await this.detailButtons.delete({ id, domainId: this.tenant.domainId() });
  }
}
