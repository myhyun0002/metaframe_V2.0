import { CommonCodeDetail } from '../../model/common-code';

export const COMMON_CODE_CACHE = Symbol('COMMON_CODE_CACHE');

/**
 * 공통코드 그룹 캐시 출력 포트 — 그룹명별 코드값 목록을 read-through 로 둔다(구현은 Redis 어댑터).
 *
 * 역할: 한 그룹의 코드값 목록(rank 순)을 그룹명 키로 통째 캐시한다. 코드 맵 공급자가 캐시 미스 때
 *       저장소에서 읽어 채운다. 없는 그룹은 빈 목록으로 캐시된다(쓰기가 무효화하므로 갇히지 않는다).
 * 운영: 공통코드가 바뀌면(시드·관리 화면 쓰기) 통째 무효화한다. 코드값은 화면 메타에도 baked-in 되므로,
 *       호출측은 이 캐시와 함께 메뉴 메타 캐시도 무효화해야 한다.
 */
export interface CommonCodeCache {
  getGroup(group: string): Promise<CommonCodeDetail[] | null>;
  setGroup(group: string, details: CommonCodeDetail[]): Promise<void>;
  invalidate(): Promise<void>;
}
