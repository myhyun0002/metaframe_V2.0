import { randomUUID } from 'crypto';
import { Menu, MenuType } from '../../../domain/model/menu';
import {
  ColType,
  GridAlign,
  GridEditor,
  MenuColumn,
  RefType,
  SearchEditor,
} from '../../../domain/model/menu-column';
import {
  ButtonAction,
  ButtonPermissionAction,
  ButtonPosition,
  ButtonStyle,
  MenuButton,
} from '../../../domain/model/menu-button';
import { NewMenu, NewMenuButton, NewMenuColumn } from '../../../domain/port/out/menu-repository';
import { MenuOrmEntity } from './menu.orm-entity';
import { MenuColumnOrmEntity } from './menu-column.orm-entity';
import { MenuButtonOrmEntity } from './menu-button.orm-entity';

/**
 * 플랫폼 메타 도메인↔ORM 엔티티 변환 매퍼 — 영속 모델과 순수 도메인을 잇는 경계.
 *
 * 무엇: menus/menu_columns/menu_buttons 행을 도메인 타입으로 복원(toX)하고, 신규 입력을 기본값·uuid 를
 * 채운 ORM 엔티티로 만든다(fromNewX). DB 는 enum 을 varchar 로 보관하므로 복원 시 경계에서만 타입을 좁힌다.
 * 운영: uuid 는 앱이 생성해 넣어 DB uuid 확장 의존을 없앤다. 기본값은 여기서 명시적으로 채워 행을 완전하게
 *       만든다. 테넌트(domainId)는 호출측(리포지토리)이 TenantContext 에서 받아 넘긴다 — 도메인 타입에는
 *       없는 영속 전용 값이라 toX 복원에는 나타나지 않는다(HTTP 로도 안 나간다).
 */
/**
 * 컬럼 메타의 공유 필드 복원 — menu_columns 와 menu_detail_columns 는 소속 참조만 다르고 나머지가 동형이라,
 * 도메인 복원을 한 곳에서 정의한다(소속 id 는 각 매퍼가 채운다). DB 는 enum 을 varchar 로 보관하므로
 * 여기서만 타입을 좁힌다. 헤더 라벨은 DB 에 없다 — 용어 맵으로 화면 조립 때 채운다(미해석 원본 행은 빈 문자열).
 */
export function columnFields(
  orm: Omit<MenuColumnOrmEntity, 'menuId'>,
): Omit<MenuColumn, 'id' | 'menuId'> {
  return {
    name: orm.name,
    term: orm.term,
    description: orm.description,
    label: '',
    colType: orm.colType as ColType,
    rank: orm.rank,
    virtualField: orm.virtualField,
    ignoreOnSave: orm.ignoreOnSave,
    gridRank: orm.gridRank,
    gridWidth: orm.gridWidth,
    gridAlign: orm.gridAlign as GridAlign | null,
    gridFormat: orm.gridFormat,
    gridEditor: orm.gridEditor as GridEditor | null,
    searchRank: orm.searchRank,
    searchEditor: orm.searchEditor as SearchEditor | null,
    searchOper: orm.searchOper,
    searchInitVal: orm.searchInitVal,
    sortRank: orm.sortRank,
    reverseSort: orm.reverseSort,
    formEditor: orm.formEditor,
    formValidator: orm.formValidator,
    defVal: orm.defVal,
    refType: orm.refType as RefType | null,
    refName: orm.refName,
    refUrl: orm.refUrl,
    refEntity: orm.refEntity,
    refValueField: orm.refValueField,
    refDisplayField: orm.refDisplayField,
    refFieldMap: orm.refFieldMap,
  };
}

/**
 * 컬럼 메타 공유 필드의 신규 입력 채움 — menu_columns/menu_detail_columns ORM 이 동형이라 id·테넌트·
 * 기본값 채움을 한 곳에서 정의한다(소속 참조 menuId/menuDetailId 만 각 매퍼가 채운다).
 */
export function assignNewColumnFields(
  orm: Omit<MenuColumnOrmEntity, 'menuId'>,
  input: Omit<NewMenuColumn, 'menuId'>,
  domainId: number,
  principalId: string | null,
): void {
  orm.id = randomUUID();
  orm.domainId = domainId;
  // 감사 컬럼 — 현재 요청의 principal(인증 미도입·익명이면 null)을 기록한다.
  orm.creatorId = principalId;
  orm.updaterId = principalId;
  orm.name = input.name;
  orm.term = input.term ?? null;
  orm.description = input.description ?? null;
  orm.colType = input.colType ?? 'string';
  orm.rank = input.rank ?? 0;
  orm.virtualField = input.virtualField ?? false;
  orm.ignoreOnSave = input.ignoreOnSave ?? false;
  orm.gridRank = input.gridRank ?? null;
  orm.gridWidth = input.gridWidth ?? null;
  orm.gridAlign = input.gridAlign ?? null;
  orm.gridFormat = input.gridFormat ?? null;
  orm.gridEditor = input.gridEditor ?? null;
  orm.searchRank = input.searchRank ?? null;
  orm.searchEditor = input.searchEditor ?? null;
  orm.searchOper = input.searchOper ?? null;
  orm.searchInitVal = input.searchInitVal ?? null;
  orm.sortRank = input.sortRank ?? null;
  orm.reverseSort = input.reverseSort ?? false;
  orm.formEditor = input.formEditor ?? null;
  orm.formValidator = input.formValidator ?? null;
  orm.defVal = input.defVal ?? null;
  orm.refType = input.refType ?? null;
  orm.refName = input.refName ?? null;
  orm.refUrl = input.refUrl ?? null;
  orm.refEntity = input.refEntity ?? null;
  orm.refValueField = input.refValueField ?? null;
  orm.refDisplayField = input.refDisplayField ?? null;
  orm.refFieldMap = input.refFieldMap ?? null;
}

export const MenuMapper = {
  toMenu(orm: MenuOrmEntity): Menu {
    return {
      id: orm.id,
      name: orm.name,
      // 표시 라벨은 DB 에 없다 — 용어 맵으로 트리/화면 조립 때 채운다. 미해석 원본 행은 빈 문자열.
      label: '',
      description: orm.description,
      category: orm.category,
      parentId: orm.parentId,
      rank: orm.rank,
      menuType: orm.menuType as MenuType,
      icon: orm.icon,
      path: orm.path,
      template: orm.template,
      resourceUrl: orm.resourceUrl,
      gridSaveUrl: orm.gridSaveUrl,
      idField: orm.idField,
      pageSize: orm.pageSize,
      fixedColumns: orm.fixedColumns,
      detailLayout: orm.detailLayout,
      splitRatio: orm.splitRatio,
      authority: orm.authority,
      visible: orm.visible,
    };
  },

  fromNewMenu(input: NewMenu, domainId: number, principalId: string | null): MenuOrmEntity {
    const orm = new MenuOrmEntity();
    orm.id = randomUUID();
    orm.domainId = domainId;
    // 감사 컬럼 — 현재 요청의 principal(인증 미도입·익명이면 null)을 기록한다.
    orm.creatorId = principalId;
    orm.updaterId = principalId;
    orm.name = input.name;
    orm.path = input.path;
    orm.menuType = input.menuType;
    orm.description = input.description ?? null;
    orm.category = input.category ?? null;
    orm.parentId = input.parentId ?? null;
    orm.rank = input.rank ?? 0;
    orm.icon = input.icon ?? null;
    orm.template = input.template ?? null;
    orm.resourceUrl = input.resourceUrl ?? null;
    orm.gridSaveUrl = input.gridSaveUrl ?? null;
    orm.idField = input.idField ?? 'id';
    orm.pageSize = input.pageSize ?? 20;
    orm.fixedColumns = input.fixedColumns ?? null;
    orm.detailLayout = input.detailLayout ?? null;
    orm.splitRatio = input.splitRatio ?? null;
    orm.authority = input.authority ?? null;
    orm.visible = input.visible ?? true;
    return orm;
  },

  toColumn(orm: MenuColumnOrmEntity): MenuColumn {
    return { id: orm.id, menuId: orm.menuId, ...columnFields(orm) };
  },

  fromNewColumn(input: NewMenuColumn, domainId: number, principalId: string | null): MenuColumnOrmEntity {
    const orm = new MenuColumnOrmEntity();
    orm.menuId = input.menuId;
    assignNewColumnFields(orm, input, domainId, principalId);
    return orm;
  },

  toButton(orm: MenuButtonOrmEntity): MenuButton {
    return {
      id: orm.id,
      menuId: orm.menuId,
      name: orm.name,
      term: orm.term,
      // 표시 문구는 DB 에 없다 — 용어 맵으로 화면 조립 때 채운다. 미해석 원본 행은 빈 문자열.
      text: '',
      rank: orm.rank,
      icon: orm.icon,
      action: orm.action as ButtonAction,
      position: orm.position as ButtonPosition,
      style: orm.style as ButtonStyle,
      auth: orm.auth,
      permissionAction: (orm.permissionAction as ButtonPermissionAction | null) ?? null,
    };
  },

  fromNewButton(input: NewMenuButton, domainId: number, principalId: string | null): MenuButtonOrmEntity {
    const orm = new MenuButtonOrmEntity();
    orm.id = randomUUID();
    orm.domainId = domainId;
    // 감사 컬럼 — 현재 요청의 principal(인증 미도입·익명이면 null)을 기록한다.
    orm.creatorId = principalId;
    orm.updaterId = principalId;
    orm.menuId = input.menuId;
    orm.name = input.name;
    orm.term = input.term ?? null;
    orm.action = input.action;
    orm.position = input.position;
    orm.style = input.style ?? 'default';
    orm.rank = input.rank ?? 0;
    orm.icon = input.icon ?? null;
    orm.auth = input.auth ?? null;
    orm.permissionAction = input.permissionAction ?? null;
    return orm;
  },
};
