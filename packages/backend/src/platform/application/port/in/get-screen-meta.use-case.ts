import { ScreenMeta } from '../../../domain/model/screen-meta';

export const GET_SCREEN_META_USE_CASE = Symbol('GET_SCREEN_META_USE_CASE');

/**
 * 화면 메타 조회 입력 포트 — 제네릭 화면 엔진이 path 로 화면 1장의 렌더 메타(메뉴+컬럼+버튼)를 받는다.
 * 캐시 read-through. 해당 path 의 화면이 없으면 null 을 돌려준다(엔진이 친절한 실패 화면을 띄움).
 */
export interface GetScreenMetaUseCase {
  execute(path: string): Promise<ScreenMeta | null>;
}
