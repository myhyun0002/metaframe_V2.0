/** 캐시 키 네임스페이스 prefix 를 정하는 환경변수 — 한 Redis 인스턴스를 공유하는 서비스 간 키 충돌 방지. */
const KEY_PREFIX_ENV = 'REDIS_KEY_PREFIX';

/**
 * Redis 캐시 키 네임스페이스 — 같은 Redis 인스턴스를 공유하는 여러 소비 서비스의 캐시 키를 갈라놓는 단일 지점.
 *
 * 무엇: prefix 문자열 하나를 들고, 모든 캐시 키와 무효화/부팅정리 KEYS 패턴 앞에 그 prefix 를 붙이는 헬퍼.
 *       캐시 어댑터는 'platform:...' 키를 직접 조립하지 않고 이걸 거쳐 prefix 가 일관되게 붙게 한다 —
 *       prefix 적용 로직을 어댑터마다 흩지 않고 여기 한 곳에 모은다.
 * 운영: 컴포지션 루트가 REDIS_KEY_PREFIX 환경변수를 읽어 주입한다. 미설정이면 prefix=빈 문자열 →
 *       키는 기존 형식 그대로(비파괴). 단일 서비스/미설정 환경은 아무 영향이 없다. prefix 가 있으면
 *       set/get 키도, 무효화 KEYS 패턴도, 부팅 정리 패턴도 모두 그 네임스페이스 안으로 한정된다
 *       (자기 네임스페이스 키만 건드림 — 같은 Redis 를 쓰는 다른 서비스 키를 못 읽고 못 지움).
 *       prefix 를 바꾸면 옛 네임스페이스 캐시는 버려지고 새 키가 read-through 로 1회 미스 후 다시 채워진다.
 */
export class CacheKeyNamespace {
  constructor(private readonly prefix: string) {}

  /** 키 또는 KEYS 패턴 앞에 네임스페이스 prefix 를 붙인다. prefix 가 비면 입력 그대로 반환한다. */
  scoped(keyOrPattern: string): string {
    return this.prefix + keyOrPattern;
  }
}

/** 환경변수(REDIS_KEY_PREFIX, 미설정=빈 문자열)에서 네임스페이스를 만든다 — 컴포지션 루트에서 1회 호출한다. */
export function cacheKeyNamespaceFromEnv(): CacheKeyNamespace {
  return new CacheKeyNamespace(process.env[KEY_PREFIX_ENV] ?? '');
}
