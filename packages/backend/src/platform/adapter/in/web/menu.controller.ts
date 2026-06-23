import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { MenuNode } from '../../../domain/model/menu';
import { ScreenMeta } from '../../../domain/model/screen-meta';
import { Menu } from '../../../domain/model/menu';
import { MenuColumn } from '../../../domain/model/menu-column';
import { MenuButton } from '../../../domain/model/menu-button';
import { MenuDetail, MenuDetailButton, MenuDetailColumn } from '../../../domain/model/menu-detail';
import {
  MenuButtonPatch,
  MenuColumnPatch,
  MenuDetailButtonPatch,
  MenuDetailColumnPatch,
  MenuDetailPatch,
  MenuPatch,
  NewMenu,
  NewMenuButton,
  NewMenuColumn,
  NewMenuDetail,
  NewMenuDetailButton,
  NewMenuDetailColumn,
} from '../../../domain/port/out/menu-repository';
import {
  LIST_MENUS_USE_CASE,
  ListMenusUseCase,
} from '../../../application/port/in/list-menus.use-case';
import {
  GET_SCREEN_META_USE_CASE,
  GetScreenMetaUseCase,
} from '../../../application/port/in/get-screen-meta.use-case';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../../../application/port/in/manage-platform.use-case';

/**
 * 플랫폼 메타를 노출/관리하는 REST 컨트롤러(인바운드 웹 어댑터).
 *
 * 역할: HTTP 요청을 in-port 호출로 위임만 한다(비즈니스 로직 없음).
 *  - 읽기: 셸이 쓰는 메뉴 트리(GET /menus), 화면 엔진이 쓰는 화면 메타(GET /menus/screen?path=).
 *  - 쓰기: 관리 UI(빌더)의 메뉴·컬럼·버튼 CRUD.
 * 운영: 읽기는 캐시를 타고, 쓰기는 저장소 반영 후 캐시를 무효화한다(유스케이스가 보장). 없는 화면/대상은
 *       친절한 404 로 안내한다(빈 화면·침묵 금지).
 */
@Controller('menus')
export class MenuController {
  constructor(
    @Inject(LIST_MENUS_USE_CASE)
    private readonly listMenus: ListMenusUseCase,
    @Inject(GET_SCREEN_META_USE_CASE)
    private readonly getScreenMeta: GetScreenMetaUseCase,
    @Inject(MANAGE_PLATFORM_USE_CASE)
    private readonly manage: ManagePlatformUseCase,
  ) {}

  // 셸(사이드바·⌘K·브레드크럼)이 렌더할 중첩 메뉴 트리. all=1 이면 숨김(visible=false) 메뉴까지 포함한
  // 전체 트리를 준다(메뉴 관리 빌더 전용 — 숨김 메뉴도 편집해야 하므로). 그 외엔 보이는 메뉴만.
  // device=<표면코드> 면 그 표면 전용(+전 표면) 메뉴만 거른 트리를 준다(모바일 셸). 미전달=전체(웹 비파괴).
  @Get()
  tree(@Query('all') all?: string, @Query('device') device?: string): Promise<MenuNode[]> {
    return this.listMenus.execute(all === '1', device || undefined);
  }

  // 제네릭 화면 엔진이 path 로 화면 1장의 렌더 메타를 받는다. lookup 팝업은 대상 엔티티 화면을 그대로
  // 재사용하므로 path 대신 resource(=resource_url)로도 조회한다(택일·둘 다 없으면 400).
  @Get('screen')
  async screen(@Query('path') path?: string, @Query('resource') resource?: string): Promise<ScreenMeta> {
    if (!path && !resource) {
      throw new BadRequestException('path 또는 resource 쿼리가 필요해요. 예: /menus/screen?path=/brands');
    }
    const meta = path
      ? await this.getScreenMeta.execute(path)
      : await this.getScreenMeta.executeByResource(resource!);
    if (!meta) {
      const what = path ? `'${path}' 화면` : `resource '${resource}'`;
      throw new NotFoundException(`${what} 메타가 없어요. 메뉴를 먼저 등록하면 보여요.`);
    }
    return meta;
  }

  // --- 메뉴 CRUD ---
  @Post()
  createMenu(@Body() body: NewMenu): Promise<Menu> {
    return this.manage.createMenu(body);
  }

  @Patch(':id')
  async updateMenu(@Param('id') id: string, @Body() patch: MenuPatch): Promise<Menu> {
    const menu = await this.manage.updateMenu(id, patch);
    if (!menu) {
      throw new NotFoundException(`메뉴(id=${id})를 찾을 수 없어요.`);
    }
    return menu;
  }

  @Delete(':id')
  deleteMenu(@Param('id') id: string): Promise<void> {
    return this.manage.deleteMenu(id);
  }

  // --- 컬럼 CRUD (menuId 는 경로에서 받는다) ---
  @Post(':id/columns')
  createColumn(
    @Param('id') menuId: string,
    @Body() body: Omit<NewMenuColumn, 'menuId'>,
  ): Promise<MenuColumn> {
    return this.manage.createColumn({ ...body, menuId });
  }

  @Patch('columns/:columnId')
  async updateColumn(
    @Param('columnId') columnId: string,
    @Body() patch: MenuColumnPatch,
  ): Promise<MenuColumn> {
    const column = await this.manage.updateColumn(columnId, patch);
    if (!column) {
      throw new NotFoundException(`컬럼(id=${columnId})를 찾을 수 없어요.`);
    }
    return column;
  }

  @Delete('columns/:columnId')
  deleteColumn(@Param('columnId') columnId: string): Promise<void> {
    return this.manage.deleteColumn(columnId);
  }

  // --- 버튼 CRUD ---
  @Post(':id/buttons')
  createButton(
    @Param('id') menuId: string,
    @Body() body: Omit<NewMenuButton, 'menuId'>,
  ): Promise<MenuButton> {
    return this.manage.createButton({ ...body, menuId });
  }

  @Patch('buttons/:buttonId')
  async updateButton(
    @Param('buttonId') buttonId: string,
    @Body() patch: MenuButtonPatch,
  ): Promise<MenuButton> {
    const button = await this.manage.updateButton(buttonId, patch);
    if (!button) {
      throw new NotFoundException(`버튼(id=${buttonId})를 찾을 수 없어요.`);
    }
    return button;
  }

  @Delete('buttons/:buttonId')
  deleteButton(@Param('buttonId') buttonId: string): Promise<void> {
    return this.manage.deleteButton(buttonId);
  }

  // --- master-detail 상세 섹션 CRUD (menuId 는 경로에서 받는다) ---
  @Post(':id/details')
  createDetail(
    @Param('id') menuId: string,
    @Body() body: Omit<NewMenuDetail, 'menuId'>,
  ): Promise<MenuDetail> {
    return this.manage.createDetail({ ...body, menuId });
  }

  @Patch('details/:detailId')
  async updateDetail(
    @Param('detailId') detailId: string,
    @Body() patch: MenuDetailPatch,
  ): Promise<MenuDetail> {
    const detail = await this.manage.updateDetail(detailId, patch);
    if (!detail) {
      throw new NotFoundException(`상세 섹션(id=${detailId})을 찾을 수 없어요.`);
    }
    return detail;
  }

  // 섹션 삭제는 자식 컬럼·버튼도 함께 지운다(유스케이스→리포지토리가 보장).
  @Delete('details/:detailId')
  deleteDetail(@Param('detailId') detailId: string): Promise<void> {
    return this.manage.deleteDetail(detailId);
  }

  // --- 상세 자식 컬럼 CRUD ---
  @Post('details/:detailId/columns')
  createDetailColumn(
    @Param('detailId') menuDetailId: string,
    @Body() body: Omit<NewMenuDetailColumn, 'menuDetailId'>,
  ): Promise<MenuDetailColumn> {
    return this.manage.createDetailColumn({ ...body, menuDetailId });
  }

  @Patch('detail-columns/:columnId')
  async updateDetailColumn(
    @Param('columnId') columnId: string,
    @Body() patch: MenuDetailColumnPatch,
  ): Promise<MenuDetailColumn> {
    const column = await this.manage.updateDetailColumn(columnId, patch);
    if (!column) {
      throw new NotFoundException(`상세 컬럼(id=${columnId})를 찾을 수 없어요.`);
    }
    return column;
  }

  @Delete('detail-columns/:columnId')
  deleteDetailColumn(@Param('columnId') columnId: string): Promise<void> {
    return this.manage.deleteDetailColumn(columnId);
  }

  // --- 상세 자식 버튼 CRUD ---
  @Post('details/:detailId/buttons')
  createDetailButton(
    @Param('detailId') menuDetailId: string,
    @Body() body: Omit<NewMenuDetailButton, 'menuDetailId'>,
  ): Promise<MenuDetailButton> {
    return this.manage.createDetailButton({ ...body, menuDetailId });
  }

  @Patch('detail-buttons/:buttonId')
  async updateDetailButton(
    @Param('buttonId') buttonId: string,
    @Body() patch: MenuDetailButtonPatch,
  ): Promise<MenuDetailButton> {
    const button = await this.manage.updateDetailButton(buttonId, patch);
    if (!button) {
      throw new NotFoundException(`상세 버튼(id=${buttonId})를 찾을 수 없어요.`);
    }
    return button;
  }

  @Delete('detail-buttons/:buttonId')
  deleteDetailButton(@Param('buttonId') buttonId: string): Promise<void> {
    return this.manage.deleteDetailButton(buttonId);
  }
}
