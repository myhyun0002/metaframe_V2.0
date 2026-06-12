import { Menu } from '../../../domain/model/menu';
import { MenuColumn } from '../../../domain/model/menu-column';
import { MenuButton } from '../../../domain/model/menu-button';
import { MenuDetail, MenuDetailButton, MenuDetailColumn } from '../../../domain/model/menu-detail';
import { TermCategory } from '../../../domain/model/terminology';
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

export const MANAGE_PLATFORM_USE_CASE = Symbol('MANAGE_PLATFORM_USE_CASE');

/**
 * 플랫폼 메타 관리(쓰기) 입력 포트 — 관리 UI(빌더)가 메뉴·컬럼·버튼을 생성/수정/삭제하는 단일 진입점.
 *
 * 역할: 세 종류(menu/column/button)의 CRUD 를 한 facade 로 모은다 — 모든 쓰기가 끝나면 캐시를 무효화한다.
 * 운영: 관리 화면에서만 호출되는 저빈도 쓰기 경로. 메뉴/컬럼이 바뀌면 다음 읽기에서 엔진 화면이 즉시 반영된다.
 *       "빌더는 코드, 빌더의 산출물 화면은 config" — 이 포트가 그 config(메타)를 편집한다.
 */
export interface ManagePlatformUseCase {
  createMenu(input: NewMenu): Promise<Menu>;
  updateMenu(id: string, patch: MenuPatch): Promise<Menu | null>;
  deleteMenu(id: string): Promise<void>;

  /**
   * 메뉴 가시성(authority) 목록에 역할명을 더한다 — 역할 권한 모달의 "조회(read)" 토글이 호출한다.
   * authority 가 곧 메뉴/화면 노출 단일 출처라, 역할이 더해지면 그 역할 보유자에게 메뉴가 보인다.
   * 멱등(이미 있으면 변화 없음). 메뉴가 현재 테넌트에 없으면 false(타도메인 메뉴는 보이지 않음).
   */
  addMenuAuthorityRole(menuId: string, role: string): Promise<boolean>;

  /**
   * 메뉴 가시성(authority) 목록에서 역할명을 뺀다 — read 토글 해제. 빠지면 그 역할 보유자는 메뉴를 못 본다.
   * 멱등(없으면 변화 없음). 메뉴가 현재 테넌트에 없으면 false.
   */
  removeMenuAuthorityRole(menuId: string, role: string): Promise<boolean>;

  createColumn(input: NewMenuColumn): Promise<MenuColumn>;
  updateColumn(id: string, patch: MenuColumnPatch): Promise<MenuColumn | null>;
  deleteColumn(id: string): Promise<void>;

  createButton(input: NewMenuButton): Promise<MenuButton>;
  updateButton(id: string, patch: MenuButtonPatch): Promise<MenuButton | null>;
  deleteButton(id: string): Promise<void>;

  // master-detail 상세 섹션·자식 컬럼·자식 버튼 CRUD — 섹션 삭제는 자식을 동반 삭제한다.
  createDetail(input: NewMenuDetail): Promise<MenuDetail>;
  updateDetail(id: string, patch: MenuDetailPatch): Promise<MenuDetail | null>;
  deleteDetail(id: string): Promise<void>;

  createDetailColumn(input: NewMenuDetailColumn): Promise<MenuDetailColumn>;
  updateDetailColumn(id: string, patch: MenuDetailColumnPatch): Promise<MenuDetailColumn | null>;
  deleteDetailColumn(id: string): Promise<void>;

  createDetailButton(input: NewMenuDetailButton): Promise<MenuDetailButton>;
  updateDetailButton(id: string, patch: MenuDetailButtonPatch): Promise<MenuDetailButton | null>;
  deleteDetailButton(id: string): Promise<void>;

  /**
   * 용어(표시 라벨)를 (category,name,locale) 기준 upsert 한다 — 빌더의 "라벨 입력"이 호출한다.
   * 라벨은 메뉴/화면 메타 캐시에도 baked-in 되므로, 쓰기 후 용어 캐시와 메타 캐시를 함께 무효화한다.
   */
  setTerminology(category: TermCategory, name: string, value: string, locale?: string): Promise<void>;

  /**
   * 현재 테넌트의 platform 캐시(메뉴 트리·화면 메타·용어·공통코드)를 전부 무효화한다 — DB 를 직접
   * 고친 변경(DBeaver 등 앱 밖 쓰기)을 다음 읽기에 반영시키는 '캐시 초기화' 버튼이 호출한다.
   */
  clearCaches(): Promise<void>;
}
