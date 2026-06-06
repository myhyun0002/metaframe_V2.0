import { MenuNode } from '../../../domain/model/menu';

export const LIST_MENUS_USE_CASE = Symbol('LIST_MENUS_USE_CASE');

/**
 * 네비 메뉴 트리 조회 입력 포트 — 셸(사이드바·⌘K·브레드크럼)이 렌더할 중첩 메뉴 트리를 돌려준다.
 * 캐시 read-through(미스면 저장소에서 조립). 기본은 보이는 메뉴만, rank 순으로 정렬돼 나온다.
 * includeHidden=true 면 숨김(visible=false) 메뉴까지 포함한 전체 트리를 돌려준다(메뉴 관리 빌더 전용·캐시 미사용).
 */
export interface ListMenusUseCase {
  execute(includeHidden?: boolean): Promise<MenuNode[]>;
}
