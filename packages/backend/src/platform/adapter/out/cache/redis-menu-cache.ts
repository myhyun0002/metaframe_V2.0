import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { MenuNode } from '../../../domain/model/menu';
import { ScreenMeta } from '../../../domain/model/screen-meta';
import { MenuCache } from '../../../domain/port/out/menu-cache';
import { TenantContext } from '../../../../shared/tenant/tenant-context';
import { CacheKeyNamespace } from '../../../../shared/cache/cache-key-namespace';

// 이 어댑터가 소유하는 키 가족 전체(무차원 구키·구 uuid 차원·현 정수 차원 모두 매칭) — 부팅 때 지운다(멱등).
// 메타는 read-through 라 첫 조회가 곧바로 다시 채운다(콜드 스타트 비용 무시 가능).
const ALL_TREE_PATTERN = 'platform:*menus:tree';
const ALL_SCREEN_PATTERN = 'platform:*screen:*';
// 안전망 TTL(초) — 무효화가 어떤 이유로 누락돼도 하루면 자연 만료된다(메타는 자주 안 바뀜).
const TTL_SECONDS = 60 * 60 * 24;

/**
 * MenuCache 포트의 Redis(ioredis) 구현 — 조립된 메뉴 트리·화면 메타를 평문 JSON 으로 캐시한다.
 *
 * 역할: read-through 캐시의 저장소 쪽. 트리/화면을 get/set 하고, 쓰기 시 트리+모든 화면 키를 무효화한다.
 *       키는 네임스페이스+테넌트 스코프({prefix}platform:{domainId}:...) — 테넌트가 다르면 캐시가 갈라지고,
 *       네임스페이스(REDIS_KEY_PREFIX)가 다르면 같은 Redis 를 공유하는 다른 서비스와도 갈라진다.
 * 운영: 로컬 네이티브 Redis(REDIS_URL, 기본 redis://localhost:6379) 전제. 부팅 시 ping 으로 연결을
 *       확인해 미가동이면 무엇을 띄워야 하는지 안내하며 즉시 실패한다(조용한 캐시 실패 방지).
 *       메타는 비밀이 아니므로 평문 캐시한다. 안전망 TTL 을 둬 무효화 누락 시에도 결국 갱신된다.
 */
export class RedisMenuCache implements MenuCache, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisMenuCache.name);
  private readonly redis: Redis;

  constructor(
    private readonly url: string,
    private readonly tenant: TenantContext,
    private readonly ns: CacheKeyNamespace,
  ) {
    // 연결 실패가 무한 큐로 쌓이지 않게 요청당 재시도를 제한한다.
    this.redis = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: true });
    // 연결 오류를 로그로 남긴다(키·값 등 민감정보는 찍지 않는다).
    this.redis.on('error', (err) => this.logger.error(`Redis 오류: ${err.message}`));
  }

  async onModuleInit(): Promise<void> {
    try {
      // lazyConnect 라 첫 연결을 명시적으로 연 뒤 ping 으로 살아 있는지 확인한다.
      await this.redis.connect();
      await this.redis.ping();
      this.logger.log(`Redis 연결 확인 (${this.url})`);
      // 내 네임스페이스의 키 가족 전체를 지운다 — 키 체계가 바뀌어도(무차원→uuid 차원→정수 차원) 옛 키가
      // 오염원으로 남지 않는다. 패턴에 네임스페이스 prefix 를 붙여 같은 Redis 의 다른 서비스 키는 건드리지 않는다.
      const staleKeys = [
        ...(await this.redis.keys(this.ns.scoped(ALL_TREE_PATTERN))),
        ...(await this.redis.keys(this.ns.scoped(ALL_SCREEN_PATTERN))),
      ];
      if (staleKeys.length > 0) await this.redis.del(...staleKeys);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // 캐시는 필수 인프라다 — 미가동이면 무엇을 어떻게 띄울지 안내하며 부팅을 막는다.
      throw new Error(
        `Redis 에 연결하지 못했습니다(${this.url}). 로컬 네이티브 Redis 를 띄우세요: ` +
          `'brew services start redis' 또는 'redis-server'. 원인: ${message}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }

  // 네임스페이스+테넌트 스코프 트리 키 — {prefix}platform:{domainId}:menus:tree.
  private treeKey(): string {
    return this.ns.scoped(`platform:${this.tenant.domainId()}:menus:tree`);
  }

  // 네임스페이스+테넌트 스코프 화면 키 prefix — {prefix}platform:{domainId}:screen:{path}.
  private screenPrefix(): string {
    return this.ns.scoped(`platform:${this.tenant.domainId()}:screen:`);
  }

  async getTree(): Promise<MenuNode[] | null> {
    const raw = await this.redis.get(this.treeKey());
    return raw ? (JSON.parse(raw) as MenuNode[]) : null;
  }

  async setTree(tree: MenuNode[]): Promise<void> {
    await this.redis.set(this.treeKey(), JSON.stringify(tree), 'EX', TTL_SECONDS);
  }

  async getScreen(path: string): Promise<ScreenMeta | null> {
    const raw = await this.redis.get(this.screenPrefix() + path);
    return raw ? (JSON.parse(raw) as ScreenMeta) : null;
  }

  async setScreen(path: string, meta: ScreenMeta): Promise<void> {
    await this.redis.set(this.screenPrefix() + path, JSON.stringify(meta), 'EX', TTL_SECONDS);
  }

  async invalidate(): Promise<void> {
    // 현재 테넌트의 트리 키와 모든 화면 키를 지운다 — 화면 키는 수가 적어(화면당 1개) keys 스캔으로 충분하다.
    const screenKeys = await this.redis.keys(this.screenPrefix() + '*');
    await this.redis.del(this.treeKey(), ...screenKeys);
  }
}
