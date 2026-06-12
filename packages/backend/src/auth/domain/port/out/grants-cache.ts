import { AuthSnapshot } from '../../model/grants';

export const GRANTS_CACHE = Symbol('GRANTS_CACHE');

/**
 * 권한 스냅샷 캐시 출력 포트 — 요청마다 도는 grants 로드를 DB 대신 캐시로 받는 계약.
 *
 * 역할: read-through 캐시의 저장소 쪽. 권한 서비스가 미스면 DB 에서 조립해 set 하고, 역할/권한이
 *       바뀌는 쓰기는 전체를 무효화해 다음 요청부터 즉시 반영시킨다(세션에 굽지 않는 이유).
 * 운영: 구현은 Redis(테넌트 스코프 키)다. 안전망 TTL 이 있어 무효화가 누락돼도 결국 갱신된다.
 */
export interface GrantsCache {
  get(userId: string): Promise<AuthSnapshot | null>;
  set(userId: string, snapshot: AuthSnapshot): Promise<void>;
  /** 현재 테넌트의 모든 사용자 스냅샷 + 정의 권한 키 집합을 비운다 — 역할/권한 변경은 전체 무효화. */
  invalidateAll(): Promise<void>;
  /** 현재 테넌트에 정의된 권한 키 집합(캐시) — 미스면 null(CRUD 가드의 opt-in 판정용 read-through). */
  getDefinedKeys(): Promise<string[] | null>;
  /** 현재 테넌트의 정의 권한 키 집합을 캐시에 채운다. */
  setDefinedKeys(keys: string[]): Promise<void>;
}
