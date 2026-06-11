import { randomUUID } from 'crypto';
import { ButtonAction, ButtonPosition, ButtonStyle } from '../../../domain/model/menu-button';
import { MenuDetail, MenuDetailButton, MenuDetailColumn } from '../../../domain/model/menu-detail';
import {
  NewMenuDetail,
  NewMenuDetailButton,
  NewMenuDetailColumn,
} from '../../../domain/port/out/menu-repository';
import { assignNewColumnFields, columnFields } from './menu.mapper';
import { MenuDetailOrmEntity } from './menu-detail.orm-entity';
import { MenuDetailColumnOrmEntity } from './menu-detail-column.orm-entity';
import { MenuDetailButtonOrmEntity } from './menu-detail-button.orm-entity';

/**
 * master-detail 메타 도메인↔ORM 변환 매퍼 — menu_details/menu_detail_columns/menu_detail_buttons 의
 * 복원(toX)과 신규 입력→영속 행 변환(fromNewX).
 *
 * 무엇: 상세 섹션·자식 컬럼·자식 버튼 행을 순수 도메인 타입으로 복원하고, 빌더 상세 탭의 신규 입력을
 *       uuid·기본값을 채운 ORM 엔티티로 만든다. 자식 컬럼 필드는 menu_columns 와 동형이라
 *       columnFields/assignNewColumnFields 를 공유한다.
 * 운영: 화면 메타 조립(details[])이 복원 결과를, 리포지토리 쓰기가 fromNewX 를 소비한다.
 *       domainId 는 영속 전용이라 복원에 안 나타난다.
 */
export const MenuDetailMapper = {
  toDetail(orm: MenuDetailOrmEntity): MenuDetail {
    return {
      id: orm.id,
      menuId: orm.menuId,
      name: orm.name,
      viewSection: orm.viewSection,
      entityId: orm.entityId,
      dataProp: orm.dataProp,
      association: orm.association,
      searchUrl: orm.searchUrl,
      saveUrl: orm.saveUrl,
      masterField: orm.masterField,
      customView: orm.customView,
    };
  },

  toDetailColumn(orm: MenuDetailColumnOrmEntity): MenuDetailColumn {
    return { id: orm.id, menuDetailId: orm.menuDetailId, ...columnFields(orm) };
  },

  toDetailButton(orm: MenuDetailButtonOrmEntity): MenuDetailButton {
    return {
      id: orm.id,
      menuDetailId: orm.menuDetailId,
      name: orm.name,
      term: orm.term,
      // 표시 문구는 DB 에 없다 — 용어 맵으로 화면 조립 때 채운다. 미해석 원본 행은 빈 문자열.
      text: '',
      rank: orm.rank,
      icon: orm.icon,
      action: orm.action as ButtonAction,
      position: orm.position as ButtonPosition,
      style: orm.style as ButtonStyle,
      logic: orm.logic,
      auth: orm.auth,
    };
  },

  fromNewDetail(input: NewMenuDetail, domainId: number, principalId: string | null): MenuDetailOrmEntity {
    const orm = new MenuDetailOrmEntity();
    orm.id = randomUUID();
    orm.domainId = domainId;
    // 감사 컬럼 — 현재 요청의 principal(인증 미도입·익명이면 null)을 기록한다.
    orm.creatorId = principalId;
    orm.updaterId = principalId;
    orm.menuId = input.menuId;
    orm.name = input.name;
    orm.viewSection = input.viewSection ?? null;
    orm.entityId = input.entityId ?? null;
    orm.dataProp = input.dataProp ?? null;
    orm.association = input.association ?? null;
    orm.searchUrl = input.searchUrl ?? null;
    orm.saveUrl = input.saveUrl ?? null;
    orm.masterField = input.masterField ?? null;
    orm.customView = input.customView ?? null;
    return orm;
  },

  fromNewDetailColumn(
    input: NewMenuDetailColumn,
    domainId: number,
    principalId: string | null,
  ): MenuDetailColumnOrmEntity {
    const orm = new MenuDetailColumnOrmEntity();
    orm.menuDetailId = input.menuDetailId;
    assignNewColumnFields(orm, input, domainId, principalId);
    return orm;
  },

  fromNewDetailButton(
    input: NewMenuDetailButton,
    domainId: number,
    principalId: string | null,
  ): MenuDetailButtonOrmEntity {
    const orm = new MenuDetailButtonOrmEntity();
    orm.id = randomUUID();
    orm.domainId = domainId;
    // 감사 컬럼 — 현재 요청의 principal(인증 미도입·익명이면 null)을 기록한다.
    orm.creatorId = principalId;
    orm.updaterId = principalId;
    orm.menuDetailId = input.menuDetailId;
    orm.name = input.name;
    orm.term = input.term ?? null;
    orm.rank = input.rank ?? 0;
    orm.icon = input.icon ?? null;
    orm.action = input.action;
    orm.position = input.position;
    orm.style = input.style ?? 'default';
    orm.logic = input.logic ?? null;
    orm.auth = input.auth ?? null;
    return orm;
  },
};
