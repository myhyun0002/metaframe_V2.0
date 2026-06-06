import { TermMap } from '../../model/terminology';

export const TERMINOLOGY_CACHE = Symbol('TERMINOLOGY_CACHE');

/**
 * 용어 맵 캐시 출력 포트 — locale 별 라벨 해석 맵을 read-through 로 둔다(구현은 Redis 어댑터).
 *
 * 역할: 한 locale 의 `{category}.{name}`→value 맵을 통째로 캐시한다. 메타 엔드포인트가 캐시 미스 때
 *       이 맵을 받아 라벨을 메모리에서 머지한다(데이터 쿼리와는 무관 — 메타 조립 경로에서만 쓰인다).
 * 운영: 용어가 바뀌면(빌더 쓰기) 통째 무효화한다. 라벨은 메뉴/화면 메타 캐시에도 baked-in 되므로,
 *       호출측은 이 캐시와 함께 메뉴 메타 캐시도 무효화해야 한다.
 */
export interface TerminologyCache {
  getMap(locale: string): Promise<TermMap | null>;
  setMap(locale: string, map: TermMap): Promise<void>;
  invalidate(): Promise<void>;
}
