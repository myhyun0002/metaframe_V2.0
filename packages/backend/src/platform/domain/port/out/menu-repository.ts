import { Menu, MenuType } from '../../model/menu';
import { ColType, GridAlign, GridEditor, MenuColumn, RefType, SearchEditor } from '../../model/menu-column';
import {
  ButtonAction,
  ButtonPermissionAction,
  ButtonPosition,
  ButtonStyle,
  MenuButton,
} from '../../model/menu-button';
import { MenuDetail, MenuDetailButton, MenuDetailColumn } from '../../model/menu-detail';

export const MENU_REPOSITORY = Symbol('MENU_REPOSITORY');

/** 메뉴 신규 생성 입력 — 핵심 필드는 필수, 기본값 있는 필드는 생략 가능(DB 기본값 적용). */
export interface NewMenu {
  name: string;
  path: string;
  menuType: MenuType;
  description?: string | null;
  // 표면 분류 — 생략 시 null(전 표면 노출·현행). 값 지정 시 해당 표면 전용.
  category?: string | null;
  parentId?: string | null;
  rank?: number;
  icon?: string | null;
  template?: string | null;
  resourceUrl?: string | null;
  gridSaveUrl?: string | null;
  idField?: string;
  pageSize?: number;
  fixedColumns?: number | null;
  detailLayout?: string | null;
  splitRatio?: number | null;
  authority?: string[] | null;
  visible?: boolean;
}

/** 메뉴 부분 수정 입력 — 보낸 필드만 갱신한다. */
export type MenuPatch = Partial<NewMenu>;

/** 컬럼 신규 생성 입력. */
export interface NewMenuColumn {
  menuId: string;
  name: string;
  term?: string | null;
  description?: string | null;
  colType?: ColType;
  rank?: number;
  virtualField?: boolean;
  ignoreOnSave?: boolean;
  gridRank?: number | null;
  gridWidth?: number | null;
  gridAlign?: GridAlign | null;
  gridFormat?: string | null;
  gridEditor?: GridEditor | null;
  searchRank?: number | null;
  searchEditor?: SearchEditor | null;
  searchOper?: string | null;
  searchInitVal?: string | null;
  sortRank?: number | null;
  reverseSort?: boolean;
  formEditor?: string | null;
  formValidator?: string | null;
  defVal?: string | null;
  refType?: RefType | null;
  refName?: string | null;
  refUrl?: string | null;
  refEntity?: string | null;
  refValueField?: string | null;
  refDisplayField?: string | null;
  refFieldMap?: string | null;
}

export type MenuColumnPatch = Partial<Omit<NewMenuColumn, 'menuId'>>;

/** 버튼 신규 생성 입력. */
export interface NewMenuButton {
  menuId: string;
  name: string;
  term?: string | null;
  action: ButtonAction;
  position: ButtonPosition;
  style?: ButtonStyle;
  rank?: number;
  icon?: string | null;
  auth?: string | null;
  permissionAction?: ButtonPermissionAction | null;
}

export type MenuButtonPatch = Partial<Omit<NewMenuButton, 'menuId'>>;

/** 상세(자식) 섹션 신규 생성 입력 — 핵심 키만 필수, 나머지는 생략 시 null. */
export interface NewMenuDetail {
  menuId: string;
  name: string;
  viewSection?: string | null;
  entityId?: string | null;
  dataProp?: string | null;
  association?: string | null;
  searchUrl?: string | null;
  saveUrl?: string | null;
  masterField?: string | null;
  customView?: string | null;
}

export type MenuDetailPatch = Partial<Omit<NewMenuDetail, 'menuId'>>;

/** 자식 그리드 컬럼 신규 생성 입력 — menu_columns 와 동형(소속만 menuDetailId). */
export type NewMenuDetailColumn = Omit<NewMenuColumn, 'menuId'> & { menuDetailId: string };

export type MenuDetailColumnPatch = Partial<Omit<NewMenuDetailColumn, 'menuDetailId'>>;

/** 자식 그리드 버튼 신규 생성 입력 — 마스터 버튼과 동형(동작·4분면 위치·순서·auth) + 참조 동형 logic. */
export interface NewMenuDetailButton {
  menuDetailId: string;
  name: string;
  term?: string | null;
  action: ButtonAction;
  position: ButtonPosition;
  style?: ButtonStyle;
  rank?: number;
  icon?: string | null;
  logic?: string | null;
  auth?: string | null;
}

export type MenuDetailButtonPatch = Partial<Omit<NewMenuDetailButton, 'menuDetailId'>>;

/**
 * 플랫폼 메타 저장소 출력 포트 — menus/menu_columns/menu_buttons 와 master-detail 3테이블
 * (menu_details/menu_detail_columns/menu_detail_buttons)을 한 모듈 경계 안에서 다룬다.
 *
 * 역할: 메뉴 트리·화면 메타를 읽고, 빌더(관리 UI)가 CRUD 로 쓰게 한다. 구현(어댑터)이 DB 기술을 안다.
 * 운영: 읽기는 캐시 미스 때 호출되고, 쓰기는 관리 UI 에서만 호출된다(쓰기마다 호출측이 캐시를 무효화).
 *       세 테이블은 같은 platform 모듈 소유라 내부적으로 묶이며, 다른 모듈은 ID(문자열 URL)로만 참조한다.
 */
export interface MenuRepository {
  findAllMenus(): Promise<Menu[]>;
  findMenuById(id: string): Promise<Menu | null>;
  findMenuByPath(path: string): Promise<Menu | null>;
  // resource_url(예 /data/:entity)로 화면 메뉴를 찾는다 — lookup 팝업이 refUrl/refEntity 로 대상 화면을
  // 찾을 때 쓴다. 같은 resource 를 여러 메뉴가 가리키면 첫 매칭을 돌려준다(없으면 null).
  findMenuByResourceUrl(resourceUrl: string): Promise<Menu | null>;
  findColumnsByMenuId(menuId: string): Promise<MenuColumn[]>;
  findButtonsByMenuId(menuId: string): Promise<MenuButton[]>;

  // master-detail 상세 섹션 읽기 — 자식 컬럼·버튼은 섹션 id 묶음으로 한 번에 받는다(N+1 방지).
  findDetailsByMenuId(menuId: string): Promise<MenuDetail[]>;
  findDetailColumns(detailIds: string[]): Promise<MenuDetailColumn[]>;
  findDetailButtons(detailIds: string[]): Promise<MenuDetailButton[]>;

  insertMenu(input: NewMenu): Promise<Menu>;
  updateMenu(id: string, patch: MenuPatch): Promise<Menu | null>;
  deleteMenu(id: string): Promise<void>;

  insertColumn(input: NewMenuColumn): Promise<MenuColumn>;
  updateColumn(id: string, patch: MenuColumnPatch): Promise<MenuColumn | null>;
  deleteColumn(id: string): Promise<void>;

  insertButton(input: NewMenuButton): Promise<MenuButton>;
  updateButton(id: string, patch: MenuButtonPatch): Promise<MenuButton | null>;
  deleteButton(id: string): Promise<void>;

  // master-detail 상세 섹션 쓰기 — 섹션 삭제는 자식 컬럼·버튼을 동반 삭제한다(고아 행 방지).
  insertDetail(input: NewMenuDetail): Promise<MenuDetail>;
  updateDetail(id: string, patch: MenuDetailPatch): Promise<MenuDetail | null>;
  deleteDetail(id: string): Promise<void>;

  insertDetailColumn(input: NewMenuDetailColumn): Promise<MenuDetailColumn>;
  updateDetailColumn(id: string, patch: MenuDetailColumnPatch): Promise<MenuDetailColumn | null>;
  deleteDetailColumn(id: string): Promise<void>;

  insertDetailButton(input: NewMenuDetailButton): Promise<MenuDetailButton>;
  updateDetailButton(id: string, patch: MenuDetailButtonPatch): Promise<MenuDetailButton | null>;
  deleteDetailButton(id: string): Promise<void>;
}
