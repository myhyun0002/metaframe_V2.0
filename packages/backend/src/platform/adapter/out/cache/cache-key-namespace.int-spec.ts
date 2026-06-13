import Redis from 'ioredis';
import { CacheKeyNamespace } from '../../../../shared/cache/cache-key-namespace';
import { TenantContext } from '../../../../shared/tenant/tenant-context';
import { RedisMenuCache } from './redis-menu-cache';
import { RedisTerminologyCache } from './redis-terminology-cache';
import { MenuNode } from '../../../domain/model/menu';
import { TermMap } from '../../../domain/model/terminology';

/**
 * 캐시 키 네임스페이스 통합 테스트 — 실제 Redis 대상.
 * 검증: 같은 domainId 라도 REDIS_KEY_PREFIX 가 다른 두 컨텍스트는 서로의 메뉴/용어 캐시를 덮어쓰지 않고,
 *       무효화도 자기 네임스페이스 키만 지운다(남의 서비스 키 보존). prefix 미설정 시 키는 기존 형식 그대로.
 * Redis 가 떠 있어야 한다(brew services start redis).
 */
describe('캐시 키 네임스페이스 격리 (Redis)', () => {
  const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
  // 두 서비스가 같은 Redis·같은 domainId(1)로 떠도 prefix 로 캐시가 갈라지는지 본다.
  const domainId = 1;
  const tenant: TenantContext = { domainId: () => domainId };
  const PREFIX_A = 'nstestA:';
  const PREFIX_B = 'nstestB:';

  // 키를 직접 들여다보는 검사용 클라이언트(어댑터와 별개).
  let inspector: Redis;

  beforeAll(() => {
    inspector = new Redis(REDIS_URL, { maxRetriesPerRequest: 2 });
  });

  afterAll(async () => {
    // 테스트가 남긴 네임스페이스 키를 전부 청소한다.
    for (const prefix of [PREFIX_A, PREFIX_B, '']) {
      const keys = await inspector.keys(`${prefix}platform:*`);
      if (keys.length > 0) await inspector.del(...keys);
    }
    await inspector.quit();
  });

  it('메뉴 트리 — 같은 domainId·다른 prefix 두 캐시가 서로를 덮어쓰지 않는다', async () => {
    const cacheA = new RedisMenuCache(REDIS_URL, tenant, new CacheKeyNamespace(PREFIX_A));
    const cacheB = new RedisMenuCache(REDIS_URL, tenant, new CacheKeyNamespace(PREFIX_B));
    await cacheA.onModuleInit();
    await cacheB.onModuleInit();
    try {
      const treeA: MenuNode[] = [{ id: 'a', label: '서비스A 메뉴', children: [] } as unknown as MenuNode];
      const treeB: MenuNode[] = [{ id: 'b', label: '서비스B 메뉴', children: [] } as unknown as MenuNode];

      await cacheA.setTree(treeA);
      await cacheB.setTree(treeB);

      // 같은 domainId 인데도 각자 자기 데이터를 읽는다(상호 덮어쓰기 없음).
      expect(await cacheA.getTree()).toEqual(treeA);
      expect(await cacheB.getTree()).toEqual(treeB);

      // 실제 Redis 에 네임스페이스로 갈린 두 키가 공존한다.
      expect(await inspector.exists(`${PREFIX_A}platform:${domainId}:menus:tree`)).toBe(1);
      expect(await inspector.exists(`${PREFIX_B}platform:${domainId}:menus:tree`)).toBe(1);

      // 무효화는 자기 네임스페이스만 지운다 — 남의 서비스 캐시는 보존된다.
      await cacheA.invalidate();
      expect(await cacheA.getTree()).toBeNull();
      expect(await cacheB.getTree()).toEqual(treeB);
    } finally {
      await cacheA.onModuleDestroy();
      await cacheB.onModuleDestroy();
    }
  });

  it('용어 맵 — 같은 domainId·다른 prefix 두 캐시가 서로를 덮어쓰지 않는다', async () => {
    const cacheA = new RedisTerminologyCache(REDIS_URL, tenant, new CacheKeyNamespace(PREFIX_A));
    const cacheB = new RedisTerminologyCache(REDIS_URL, tenant, new CacheKeyNamespace(PREFIX_B));
    await cacheA.onModuleInit();
    await cacheB.onModuleInit();
    try {
      const mapA: TermMap = { name: '서비스A 이름' };
      const mapB: TermMap = { name: '서비스B 이름' };

      await cacheA.setMap('ko', mapA);
      await cacheB.setMap('ko', mapB);

      expect(await cacheA.getMap('ko')).toEqual(mapA);
      expect(await cacheB.getMap('ko')).toEqual(mapB);

      // 무효화 격리 — A 를 비워도 B 는 남는다.
      await cacheA.invalidate();
      expect(await cacheA.getMap('ko')).toBeNull();
      expect(await cacheB.getMap('ko')).toEqual(mapB);
    } finally {
      await cacheA.onModuleDestroy();
      await cacheB.onModuleDestroy();
    }
  });

  it('prefix 미설정 — 키는 기존 형식(platform:{domainId}:...) 그대로다(비파괴)', async () => {
    const legacy = new RedisMenuCache(REDIS_URL, tenant, new CacheKeyNamespace(''));
    await legacy.onModuleInit();
    try {
      await legacy.setTree([{ id: 'x', label: '레거시', children: [] } as unknown as MenuNode]);
      // prefix 가 없으면 옛 키 형식 그대로 — 기존 소비자/캐시와 호환.
      expect(await inspector.exists(`platform:${domainId}:menus:tree`)).toBe(1);
    } finally {
      await legacy.onModuleDestroy();
    }
  });
});
