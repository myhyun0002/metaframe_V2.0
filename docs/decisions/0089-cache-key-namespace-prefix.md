# 0089 — platform 캐시 키 네임스페이스 prefix (공유 Redis 서비스 격리)

> 상태: 채택 · 날짜: 2026-06-13
> 관련: [0088 테넌트 컨텍스트 export](0088-tenant-context-export-cross-domain-seed.md) · 테넌트 스코프 캐시 키 체계

## 맥락

platform 메타 캐시 키가 `platform:{domainId}:...`(menus:tree·screen:{path}·terms:{locale}·codes:{group})로 **domainId 로만** 갈린다 — 서비스 식별자가 없다. 두 소비 서비스(예: 데모와 다른 L2)가 같은 로컬 Redis(`redis://localhost:6379/0`)·같은 domainId(기본 1)로 동시에 뜨면 `platform:1:menus:tree` 키가 충돌해 서로의 메뉴/용어/코드 캐시를 덮어쓴다(DB 는 갈려도 캐시가 겹친다). 실증: 데모 web 이 다른 서비스가 선점한 캐시(다른 서비스 메뉴)를 읽었다. 부팅 정리·무효화의 `KEYS platform:*menus:tree` 도 와일드카드라 남의 서비스 키까지 지운다.

세션 키(`auth:sess:{sid}`)는 sid 가 랜덤이라 충돌하지 않는다 — 범위 밖.

## 결정

### 1. 캐시 키 네임스페이스 prefix 를 환경변수 `REDIS_KEY_PREFIX` 로 도입

- 단일 출처(§3.5·§3.6): prefix 를 한 곳(`shared/cache/cache-key-namespace.ts`)에서 정의·공유한다. `CacheKeyNamespace.scoped(key)` 가 모든 키·패턴 앞에 prefix 를 붙이는 유일 지점이고, `cacheKeyNamespaceFromEnv()` 가 컴포지션 루트(platform.module)에서 환경변수를 1회 읽어 어댑터에 주입한다(어댑터는 환경을 모른다 — REDIS_URL 주입과 같은 패턴).
- 미설정 시 prefix=빈 문자열 → 키는 기존 형식 그대로(`platform:{domainId}:...`) = **비파괴**. 단일 서비스/미설정 환경은 영향 0.
- 설정 시 `{prefix}platform:{domainId}:...` 로 갈린다.

### 2. platform 캐시 어댑터 3종에 일관 적용 — 키 생성과 무효화/부팅정리 KEYS 패턴 둘 다

`redis-menu-cache`(트리+화면)·`redis-terminology-cache`·`redis-common-code-cache` 의 set/get 키, `invalidate()` 의 KEYS 패턴, `onModuleInit()` 부팅 정리 패턴을 전부 `ns.scoped()` 를 거치게 한다. 부팅 정리 패턴까지 네임스페이스로 한정해 **부팅 때도 자기 네임스페이스 키만** 지운다(공유 Redis 의 다른 서비스 부팅 정리 오염 차단).

### 3. 데모 격리

`apps/demo/service/.env` 에 `REDIS_KEY_PREFIX=metaframe-demo:` 설정 → 데모 캐시 키가 `metaframe-demo:platform:1:...` 로 갈려 prefix 미설정 서비스(`platform:1:...`)와 안 겹친다.

## 기각

- **키에 서비스명을 코드로 박기**: L1 은 서비스를 모른다(§8.1). 식별자는 호스트가 환경변수로 준다.
- **Redis 논리 DB(`/N`) 분리만으로 격리**: 같은 인스턴스에서 DB 번호 조율은 호스트마다 합의가 필요하고 KEYS 와일드카드 무효화의 교차 오염은 여전히 같은 DB 내 다른 도메인엔 무력. 키 네임스페이스가 더 일반적·명시적.
- **auth grants 캐시(`auth:{domainId}:grants:{userId}`)까지 이번에 포함**: 같은 domainId-충돌 부류이나 브리프 범위(platform 메타 캐시)를 넘는 별도 작업 — STATUS 이슈 원장에 기록하고 후속 분리(§3.9).

## 계약 영향

- 캐시 키는 L1 **내부 구현**이라 소비측이 직접 의존하지 않는다. `REDIS_KEY_PREFIX` 는 **additive**(미설정 시 기존 동작 그대로) — 비파괴.
- prefix 를 도입/변경하면 옛 네임스페이스 캐시는 버려지고 새 키가 read-through 로 1회 미스 후 재생성된다(데이터 손실 0·메타는 DB 가 원천).
- **L2 통보**: 인증+멀티테넌트+vben 묶음(0052~0088) 합류 — 같은 로컬 Redis 를 공유하는 소비 서비스는 자기 `REDIS_KEY_PREFIX` 설정 권장(도메인 중립 안내).

## 검증

- it(`cache-key-namespace.int-spec`·실 Redis): 같은 domainId·다른 prefix 두 메뉴/용어 캐시가 서로를 덮어쓰지 않음(자기 데이터 read·실 Redis 에 갈린 두 키 공존)·무효화가 자기 네임스페이스만 지움(남의 키 보존)·prefix 미설정 시 키는 기존 형식 그대로(死메타0 = prefix 가 실제로 Redis 키를 가른다).
- 게이트: build·test 280·test:it 233·depcruise·dist·demo:check(next build) green.
- 데모 시각(§5.2·사용자 몫): 데모 재기동 후 `redis-cli KEYS 'metaframe-demo:platform:*'` 로 갈린 키 확인·데모 web 에 metaframe 데모 메뉴가 뜨고 다른 서비스 메뉴가 안 섞이는지.
