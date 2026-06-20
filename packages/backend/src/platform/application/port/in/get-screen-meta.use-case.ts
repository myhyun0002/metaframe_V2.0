import { ScreenMeta } from '../../../domain/model/screen-meta';

export const GET_SCREEN_META_USE_CASE = Symbol('GET_SCREEN_META_USE_CASE');

/**
 * 화면 메타 조회 입력 포트 — 제네릭 화면 엔진이 path 로 화면 1장의 렌더 메타(메뉴+컬럼+버튼)를 받는다.
 * 캐시 read-through. 해당 path 의 화면이 없으면 null 을 돌려준다(엔진이 친절한 실패 화면을 띄움).
 */
export interface GetScreenMetaUseCase {
  execute(path: string): Promise<ScreenMeta | null>;
  // resource_url(예 /data/:entity)로 화면 메타를 찾는다 — lookup 팝업이 대상 엔티티 화면을 그대로 재사용할
  // 때 쓴다. 그 resource 를 가진 메뉴를 찾아 같은 조립(execute)을 태운다. 없으면 null.
  executeByResource(resourceUrl: string): Promise<ScreenMeta | null>;
}
