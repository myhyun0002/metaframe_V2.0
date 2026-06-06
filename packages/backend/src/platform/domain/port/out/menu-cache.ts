import { MenuNode } from '../../model/menu';
import { ScreenMeta } from '../../model/screen-meta';

export const MENU_CACHE = Symbol('MENU_CACHE');

/**
 * 메뉴 메타 캐시 출력 포트 — 읽기 부하를 줄이는 read-through 캐시 계약(구현은 Redis 어댑터).
 *
 * 역할: 조립이 끝난 네비 트리/화면 메타를 캐시에 두고, 쓰기(CRUD)마다 통째로 무효화한다.
 * 운영: Postgres 가 단일 원천, 이 캐시는 파생 사본일 뿐 — 미스나 무효화 후엔 저장소에서 다시 조립한다.
 *       메뉴 메타는 비밀이 아니므로 평문 JSON 으로 캐시한다(§3.3 의 크레덴셜 대상 아님).
 */
export interface MenuCache {
  getTree(): Promise<MenuNode[] | null>;
  setTree(tree: MenuNode[]): Promise<void>;
  getScreen(path: string): Promise<ScreenMeta | null>;
  setScreen(path: string, meta: ScreenMeta): Promise<void>;
  /** 트리·모든 화면 메타 캐시를 비운다(어떤 메타든 바뀌면 호출). */
  invalidate(): Promise<void>;
}
