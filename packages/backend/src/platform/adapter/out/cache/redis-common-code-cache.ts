import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { CommonCodeDetail } from '../../../domain/model/common-code';
import { CommonCodeCache } from '../../../domain/port/out/common-code-cache';
import { TenantContext } from '../../../../shared/tenant/tenant-context';
import { CacheKeyNamespace } from '../../../../shared/cache/cache-key-namespace';

// 이 어댑터가 소유하는 키 가족 전체(차원 표기와 무관하게 codes 키 전부 매칭) — 부팅 때 지운다(멱등).
// 코드값은 read-through 라 첫 조회가 곧바로 다시 채운다(콜드 스타트 비용 무시 가능).
const ALL_CODES_PATTERN = 'platform:*codes:*';
// 안전망 TTL(초) — 무효화가 누락돼도 하루면 자연 만료된다(공통코드는 자주 안 바뀜).
const TTL_SECONDS = 60 * 60 * 24;

/**
 * CommonCodeCache 포트의 Redis(ioredis) 구현 — 그룹명별 코드값 목록을 평문 JSON 으로 캐시한다.
 *
 * 역할: 코드값 read-through 캐시의 저장소 쪽. 그룹 단위로 get/set 하고, 공통코드가 바뀌면 현재 테넌트의
 *       모든 그룹 키를 무효화한다. 키는 네임스페이스+테넌트 스코프({prefix}platform:{domainId}:codes:{group}) —
 *       네임스페이스(REDIS_KEY_PREFIX)가 다르면 같은 Redis 를 공유하는 다른 서비스와도 캐시가 갈라진다.
 * 운영: RedisMenuCache 와 같은 로컬 네이티브 Redis 전제. 부팅 시 ping 으로 연결을 확인해 미가동이면
 *       무엇을 띄울지 안내하며 즉시 실패한다. 코드값은 비밀이 아니므로 평문 캐시한다.
 */
export class RedisCommonCodeCache implements CommonCodeCache, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisCommonCodeCache.name);
  private readonly redis: Redis;

  constructor(
    private readonly url: string,
    private readonly tenant: TenantContext,
    private readonly ns: CacheKeyNamespace,
  ) {
    this.redis = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: true });
    this.redis.on('error', (err) => this.logger.error(`Redis 오류: ${err.message}`));
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.redis.connect();
      await this.redis.ping();
      this.logger.log(`Redis 연결 확인 (${this.url})`);
      // 내 네임스페이스의 키 가족 전체를 지운다 — 키 체계가 바뀌어도 옛 키가 오염원으로 남지 않는다.
      // 패턴에 네임스페이스 prefix 를 붙여 같은 Redis 의 다른 서비스 키는 건드리지 않는다.
      const staleKeys = await this.redis.keys(this.ns.scoped(ALL_CODES_PATTERN));
      if (staleKeys.length > 0) await this.redis.del(...staleKeys);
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

  // 네임스페이스+테넌트 스코프 코드 키 prefix — {prefix}platform:{domainId}:codes:{group}.
  private codesPrefix(): string {
    return this.ns.scoped(`platform:${this.tenant.domainId()}:codes:`);
  }

  async getGroup(group: string): Promise<CommonCodeDetail[] | null> {
    const raw = await this.redis.get(this.codesPrefix() + group);
    return raw ? (JSON.parse(raw) as CommonCodeDetail[]) : null;
  }

  async setGroup(group: string, details: CommonCodeDetail[]): Promise<void> {
    await this.redis.set(this.codesPrefix() + group, JSON.stringify(details), 'EX', TTL_SECONDS);
  }

  async invalidate(): Promise<void> {
    // 현재 테넌트의 모든 그룹 키를 지운다 — 그룹 수가 적어 keys 스캔으로 충분하다.
    const keys = await this.redis.keys(this.codesPrefix() + '*');
    if (keys.length > 0) await this.redis.del(...keys);
  }
}
