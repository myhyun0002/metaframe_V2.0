import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SessionData, Store } from 'express-session';
import Redis from 'ioredis';

// 세션 키 접두 — 테넌트에 의존하지 않는다(sid 가 전역 유일). 테넌트 해석은 세션을 읽어야 가능한데
// 세션 미들웨어는 그 해석 전에 돌므로(닭-달걀), 세션 키는 요청 테넌트와 무관해야 일관된다. 테넌트
// 바인딩은 세션 페이로드의 domainId 가 담당하고, 키는 sid 만으로 충분하다.
const SESSION_KEY_PREFIX = 'auth:sess:';

/**
 * express-session Store 의 Redis(ioredis) 구현 — 서버 세션의 저장소(세션 수명은 Redis TTL 이 소유).
 *
 * 무엇: get/set/destroy/touch 4메서드짜리 express-session 스토어 서브클래스. 키는 `auth:sess:{sid}`
 *       (테넌트 무관·sid 전역 유일)이고 TTL = 세션 idle 만료와 동치다.
 * 역할: connect-redis(v9 = node-redis 전용)를 들이는 대신 기존 ioredis 위에 소형으로 자체 구현한 —
 *       이 repo 의 유일한 세션 영속 지점. 쿠키 서명·수명주기는 express-session(검증 표준)이 맡는다.
 * 운영: rolling idle — 요청마다 touch 가 TTL 을 연장한다. 부팅 시 ping 으로 연결을 확인하고, 기존
 *       세션 키는 지우지 않는다(재시작해도 로그인이 유지된다). 세션 페이로드는 식별자뿐이라 평문 JSON.
 */
export class RedisSessionStore extends Store implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisSessionStore.name);
  private readonly redis: Redis;

  constructor(
    private readonly url: string,
    private readonly ttlSeconds: number,
  ) {
    super();
    // 연결 실패가 무한 큐로 쌓이지 않게 요청당 재시도를 제한한다.
    this.redis = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: true });
    this.redis.on('error', (err) => this.logger.error(`Redis 오류: ${err.message}`));
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.redis.connect();
      await this.redis.ping();
      this.logger.log(`Redis 연결 확인 (${this.url})`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Redis 에 연결하지 못했습니다(${this.url}). 로컬 네이티브 Redis 를 띄우세요: ` +
          `'brew services start redis' 또는 'redis-server'. 원인: ${message}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }

  // 세션 키 — auth:sess:{sid}. 테넌트 무관(sid 가 전역 유일·세션 mw 가 테넌트 해석 전에 돈다).
  private key(sid: string): string {
    return `${SESSION_KEY_PREFIX}${sid}`;
  }

  get(sid: string, callback: (err?: unknown, session?: SessionData | null) => void): void {
    this.redis
      .get(this.key(sid))
      .then((raw) => callback(null, raw ? (JSON.parse(raw) as SessionData) : null))
      .catch((err) => callback(err));
  }

  set(sid: string, session: SessionData, callback?: (err?: unknown) => void): void {
    this.redis
      .set(this.key(sid), JSON.stringify(session), 'EX', this.ttlSeconds)
      .then(() => callback?.())
      .catch((err) => callback?.(err));
  }

  destroy(sid: string, callback?: (err?: unknown) => void): void {
    this.redis
      .del(this.key(sid))
      .then(() => callback?.())
      .catch((err) => callback?.(err));
  }

  // rolling idle 연장 — 요청마다 TTL 만 다시 건다(페이로드 재기록 없음).
  touch(sid: string, _session: SessionData, callback?: (err?: unknown) => void): void {
    this.redis
      .expire(this.key(sid), this.ttlSeconds)
      .then(() => callback?.())
      .catch((err) => callback?.(err));
  }
}
