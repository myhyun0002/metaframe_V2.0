import { Inject, Injectable, Logger } from '@nestjs/common';
import { Menu } from '../domain/model/menu';
import { MenuColumn } from '../domain/model/menu-column';
import { MenuButton } from '../domain/model/menu-button';
import { MenuDetail, MenuDetailButton, MenuDetailColumn } from '../domain/model/menu-detail';
import { DEFAULT_LOCALE, TermCategory } from '../domain/model/terminology';
import { COMMON_CODE_CACHE, CommonCodeCache } from '../domain/port/out/common-code-cache';
import { MENU_CACHE, MenuCache } from '../domain/port/out/menu-cache';
import {
  MENU_REPOSITORY,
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
} from '../domain/port/out/menu-repository';
import { TERMINOLOGY_CACHE, TerminologyCache } from '../domain/port/out/terminology-cache';
import {
  TERMINOLOGY_REPOSITORY,
  TerminologyRepository,
} from '../domain/port/out/terminology-repository';
import { ManagePlatformUseCase } from './port/in/manage-platform.use-case';

/**
 * 플랫폼 메타 관리(쓰기) 유스케이스 — 빌더의 메뉴/컬럼/버튼 CRUD 를 저장소에 위임하고 캐시를 무효화한다.
 *
 * 역할: 모든 쓰기는 Postgres 저장소(단일 원천)에 반영하고, 끝나면 캐시를 통째로 비운다 — 다음 읽기가
 * 최신 메타로 다시 조립되게(쓰기 무효화). 비즈니스 규칙은 없고 "쓰기 → 무효화" 순서만 보장한다.
 * 운영: 관리 화면에서만 호출되는 저빈도 경로. 무효화가 광범위(전체 비움)해도 쓰기가 드물어 비용이 작고,
 *       부분 무효화의 복잡함·누락 위험을 피한다(단순·안전).
 */
@Injectable()
export class ManagePlatformService implements ManagePlatformUseCase {
  private readonly logger = new Logger(ManagePlatformService.name);

  constructor(
    @Inject(MENU_REPOSITORY) private readonly repository: MenuRepository,
    @Inject(MENU_CACHE) private readonly cache: MenuCache,
    @Inject(TERMINOLOGY_REPOSITORY) private readonly terms: TerminologyRepository,
    @Inject(TERMINOLOGY_CACHE) private readonly termCache: TerminologyCache,
    @Inject(COMMON_CODE_CACHE) private readonly codeCache: CommonCodeCache,
  ) {}

  async createMenu(input: NewMenu): Promise<Menu> {
    const menu = await this.repository.insertMenu(input);
    await this.invalidate(`메뉴 생성 path=${menu.path}`);
    return menu;
  }

  async updateMenu(id: string, patch: MenuPatch): Promise<Menu | null> {
    const menu = await this.repository.updateMenu(id, patch);
    await this.invalidate(`메뉴 수정 id=${id}`);
    return menu;
  }

  async deleteMenu(id: string): Promise<void> {
    await this.repository.deleteMenu(id);
    await this.invalidate(`메뉴 삭제 id=${id}`);
  }

  async addMenuAuthorityRole(menuId: string, role: string): Promise<boolean> {
    // 저장소는 테넌트로 스코프된다 — 다른 도메인 메뉴는 여기서 null 이라 false 로 돌려준다(타도메인 404).
    const menu = await this.repository.findMenuById(menuId);
    if (!menu) return false;
    const current = menu.authority ?? [];
    if (current.includes(role)) return true; // 멱등 — 이미 있으면 쓰기·무효화 생략.
    await this.repository.updateMenu(menuId, { authority: [...current, role] });
    await this.invalidate(`메뉴 가시성 부여 id=${menuId} role=${role}`);
    return true;
  }

  async removeMenuAuthorityRole(menuId: string, role: string): Promise<boolean> {
    const menu = await this.repository.findMenuById(menuId);
    if (!menu) return false;
    const current = menu.authority ?? [];
    if (!current.includes(role)) return true; // 멱등 — 없으면 쓰기·무효화 생략.
    await this.repository.updateMenu(menuId, { authority: current.filter((r) => r !== role) });
    await this.invalidate(`메뉴 가시성 회수 id=${menuId} role=${role}`);
    return true;
  }

  async createColumn(input: NewMenuColumn): Promise<MenuColumn> {
    const column = await this.repository.insertColumn(input);
    await this.invalidate(`컬럼 생성 menuId=${input.menuId} name=${input.name}`);
    return column;
  }

  async updateColumn(id: string, patch: MenuColumnPatch): Promise<MenuColumn | null> {
    const column = await this.repository.updateColumn(id, patch);
    await this.invalidate(`컬럼 수정 id=${id}`);
    return column;
  }

  async deleteColumn(id: string): Promise<void> {
    await this.repository.deleteColumn(id);
    await this.invalidate(`컬럼 삭제 id=${id}`);
  }

  async createButton(input: NewMenuButton): Promise<MenuButton> {
    const button = await this.repository.insertButton(input);
    await this.invalidate(`버튼 생성 menuId=${input.menuId} name=${input.name}`);
    return button;
  }

  async updateButton(id: string, patch: MenuButtonPatch): Promise<MenuButton | null> {
    const button = await this.repository.updateButton(id, patch);
    await this.invalidate(`버튼 수정 id=${id}`);
    return button;
  }

  async deleteButton(id: string): Promise<void> {
    await this.repository.deleteButton(id);
    await this.invalidate(`버튼 삭제 id=${id}`);
  }

  async createDetail(input: NewMenuDetail): Promise<MenuDetail> {
    const detail = await this.repository.insertDetail(input);
    await this.invalidate(`상세 섹션 생성 menuId=${input.menuId} name=${input.name}`);
    return detail;
  }

  async updateDetail(id: string, patch: MenuDetailPatch): Promise<MenuDetail | null> {
    const detail = await this.repository.updateDetail(id, patch);
    await this.invalidate(`상세 섹션 수정 id=${id}`);
    return detail;
  }

  async deleteDetail(id: string): Promise<void> {
    await this.repository.deleteDetail(id);
    await this.invalidate(`상세 섹션 삭제 id=${id}`);
  }

  async createDetailColumn(input: NewMenuDetailColumn): Promise<MenuDetailColumn> {
    const column = await this.repository.insertDetailColumn(input);
    await this.invalidate(`상세 컬럼 생성 menuDetailId=${input.menuDetailId} name=${input.name}`);
    return column;
  }

  async updateDetailColumn(
    id: string,
    patch: MenuDetailColumnPatch,
  ): Promise<MenuDetailColumn | null> {
    const column = await this.repository.updateDetailColumn(id, patch);
    await this.invalidate(`상세 컬럼 수정 id=${id}`);
    return column;
  }

  async deleteDetailColumn(id: string): Promise<void> {
    await this.repository.deleteDetailColumn(id);
    await this.invalidate(`상세 컬럼 삭제 id=${id}`);
  }

  async createDetailButton(input: NewMenuDetailButton): Promise<MenuDetailButton> {
    const button = await this.repository.insertDetailButton(input);
    await this.invalidate(`상세 버튼 생성 menuDetailId=${input.menuDetailId} name=${input.name}`);
    return button;
  }

  async updateDetailButton(
    id: string,
    patch: MenuDetailButtonPatch,
  ): Promise<MenuDetailButton | null> {
    const button = await this.repository.updateDetailButton(id, patch);
    await this.invalidate(`상세 버튼 수정 id=${id}`);
    return button;
  }

  async deleteDetailButton(id: string): Promise<void> {
    await this.repository.deleteDetailButton(id);
    await this.invalidate(`상세 버튼 삭제 id=${id}`);
  }

  async setTerminology(
    category: TermCategory,
    name: string,
    value: string,
    locale: string = DEFAULT_LOCALE,
  ): Promise<void> {
    await this.terms.upsert({ category, name, locale, value });
    // 라벨이 메뉴/화면 메타 캐시에 baked-in 되므로, 용어 캐시와 함께 메타 캐시도 비운다(안 그러면 미반영).
    await this.termCache.invalidate();
    await this.invalidate(`용어 설정 ${category}.${name}/${locale}`);
  }

  // DB 직접 변경(앱 밖 쓰기)을 반영시키는 '캐시 초기화' — 현재 테넌트의 메타·용어·공통코드 캐시를
  // 전부 비운다(각 어댑터의 기존 무효화 그대로 재사용). 다음 읽기가 Postgres 에서 다시 조립한다.
  async clearCaches(): Promise<void> {
    await this.cache.invalidate();
    await this.termCache.invalidate();
    await this.codeCache.invalidate();
    this.logger.log('캐시 초기화 → 메뉴/화면·용어·공통코드 캐시 전부 무효화');
  }

  /** 쓰기 직후 메타 캐시를 비워 다음 읽기가 최신 메타로 다시 조립되게 한다. */
  private async invalidate(reason: string): Promise<void> {
    await this.cache.invalidate();
    this.logger.log(`메타 변경 → 캐시 무효화 (${reason})`);
  }
}
