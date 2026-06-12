import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { TenantContext } from '../../../../shared/tenant/tenant-context';
import { AuthSnapshot } from '../../../domain/model/grants';
import { GrantsCache } from '../../../domain/port/out/grants-cache';

// 이 어댑터가 소유하는 키 가족 전체 — 부팅 때 지운다(재시작 전 권한 변경 잔재 방지·read-through 라 즉시 재충전).
const ALL_GRANTS_PATTERN = 'auth:*:grants:*';
// 정의 권한 키 집합 캐시(테넌트별 1키) — 부팅 정리 패턴. CRUD 가드의 opt-in 판정에 쓰인다.
const ALL_DEFINED_KEYS_PATTERN = 'auth:*:permkeys';
// 안전망 TTL(초) — 무효화가 누락돼도 하루면 자연 만료된다(권한 변경은 저빈도).
const TTL_SECONDS = 60 * 60 * 24;

/**
 * GrantsCache 포트의 Redis(ioredis) 구현 — 사용자별 권한 스냅샷(principal+grants)을 평문 JSON 으로 캐시한다.
 *
 * 역할: 요청마다 도는 grants 로드의 read-through 저장소 쪽. 키는 테넌트 스코프
 *       (auth:{domainId}:grants:{userId})이고, 역할/권한 쓰기가 invalidateAll 로 전부 비운다.
 * 운영: 로컬 네이티브 Redis(REDIS_URL) 전제 — 메뉴 캐시와 같은 인스턴스를 쓴다. 부팅 시 ping 으로
 *       연결을 확인해 미가동이면 무엇을 띄워야 하는지 안내하며 즉시 실패한다(조용한 캐시 실패 방지).
 */
export class RedisGrantsCache implements GrantsCache, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisGrantsCache.name);
  private readonly redis: Redis;

  constructor(
    private readonly url: string,
    private readonly tenant: TenantContext,
  ) {
    // 연결 실패가 무한 큐로 쌓이지 않게 요청당 재시도를 제한한다.
    this.redis = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: true });
    // 연결 오류를 로그로 남긴다(키·값 등 민감정보는 찍지 않는다).
    this.redis.on('error', (err) => this.logger.error(`Redis 오류: ${err.message}`));
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.redis.connect();
      await this.redis.ping();
      this.logger.log(`Redis 연결 확인 (${this.url})`);
      // 재시작 전에 쌓인 스냅샷·정의 키 집합을 지운다 — 프로세스가 내려간 사이의 권한 변경이 남지 않게.
      const stalePatterns = [ALL_GRANTS_PATTERN, ALL_DEFINED_KEYS_PATTERN];
      for (const pattern of stalePatterns) {
        const staleKeys = await this.redis.keys(pattern);
        if (staleKeys.length > 0) await this.redis.del(...staleKeys);
      }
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

  // 테넌트 스코프 스냅샷 키 — auth:{domainId}:grants:{userId}.
  private key(userId: string): string {
    return `auth:${this.tenant.domainId()}:grants:${userId}`;
  }

  // 테넌트 스코프 정의 권한 키 집합 키 — auth:{domainId}:permkeys(테넌트당 1키).
  private definedKeysKey(): string {
    return `auth:${this.tenant.domainId()}:permkeys`;
  }

  async get(userId: string): Promise<AuthSnapshot | null> {
    const raw = await this.redis.get(this.key(userId));
    return raw ? (JSON.parse(raw) as AuthSnapshot) : null;
  }

  async set(userId: string, snapshot: AuthSnapshot): Promise<void> {
    await this.redis.set(this.key(userId), JSON.stringify(snapshot), 'EX', TTL_SECONDS);
  }

  async invalidateAll(): Promise<void> {
    // 현재 테넌트의 모든 사용자 스냅샷 + 정의 키 집합을 지운다 — 권한 정의/부여가 바뀌면 둘 다 무효.
    const keys = await this.redis.keys(`auth:${this.tenant.domainId()}:grants:*`);
    keys.push(this.definedKeysKey());
    await this.redis.del(...keys);
  }

  async getDefinedKeys(): Promise<string[] | null> {
    const raw = await this.redis.get(this.definedKeysKey());
    return raw ? (JSON.parse(raw) as string[]) : null;
  }

  async setDefinedKeys(keys: string[]): Promise<void> {
    await this.redis.set(this.definedKeysKey(), JSON.stringify(keys), 'EX', TTL_SECONDS);
  }
}
