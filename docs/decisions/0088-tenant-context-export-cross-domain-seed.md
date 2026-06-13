# 0088 — 테넌트 스코프 실행 컨텍스트 공개 (cross-domain 시드)

> 상태: 채택 · 날짜: 2026-06-13 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md)
> 관련: [0083 계정 grid-query(super=전 도메인·admin=자기 도메인)](0083-account-grid-query-endpoints.md)

## 맥락

계정 그리드 백엔드(0083)는 이미 super=전 도메인(`listAllAccounts`)·admin=자기 도메인(super 숨김)으로 스코프를 강제한다 — 코드 보존. 그러나 데모 데이터가 전부 default 도메인이라 "super=전체"가 눈에 안 보인다(검증 공백). 데모 시드가 acme/globex 도메인에 계정을 만들어야 하는데, `ensureUser` 는 도메인 인자를 받지 않고 `TenantContext.domainId()` 로 현재 테넌트를 읽는다(저장소가 도메인 각인).

특정 도메인 스코프에서 계정을 만드는 기존 경로는 `RequestTenantContext.run(domainId, fn)` 뿐이다 — 미들웨어가 요청을 도메인으로 감을 때, 통합테스트가 타 도메인 계정을 만들 때 쓰는 확립된 패턴이다. 그런데 `TENANT_CONTEXT` 토큰이 `@metaframe/backend` 루트에서 export 되지 않아 데모 시드(dist 소비)가 쓸 수 없었다.

## 결정

### 1. `TENANT_CONTEXT`·`TenantContext`·`RequestTenantContext` 를 backend 루트에서 export

호스트의 시드·배치 스크립트가 cross-domain 작업(특정 도메인에 계정 생성 등)을 할 때 `app.get<RequestTenantContext>(TENANT_CONTEXT).run(domainId, fn)` 으로 그 범위를 명시할 수 있게 공개한다. 미들웨어가 요청을 도메인으로 감는 것과 동일한 일반 프리미티브다(요청별 격리는 미들웨어가 그대로 강제 — 이 공개가 약화시키지 않는다).

### 2. 데모 시드 — acme/globex 도메인에 계정 추가

도메인 생성 후 `domains.list()` 로 id 를 풀고, `tenant.run(domainId, () => accounts.ensureUser(...))` 로 acme/globex 에 운영자·일반 계정을 멱등 생성한다(도메인 중립 표본). super 로그인 시 계정 그리드에 전 도메인 계정이, dadmin(default) 로그인 시 default 계정만 보인다. 이 계정들은 직접 로그인 대상이 아니다(단일 realm·멀티-realm 직접 로그인은 미래 과제) — super 의 전역 보기 표본이다.

## 기각

- **`ManageSuperAccounts.ensureUserInDomain` 신설**: 이 한 경우만 푸는 use-case 추가 — `run` 공개가 모든 cross-domain 호스트 작업(시드·마이그레이션·관리 스크립트)을 푸는 일반 확장점이라 더 정합(§8.2). use-case 추가 표면·주입도 더 크다.
- **시드에서 raw SQL 로 계정 insert**: 비번 해시·도메인 각인 로직 우회 — 깨지기 쉽고 도메인 규칙 밖. 거부.

## 계약 영향

- **비파괴 additive**: `TENANT_CONTEXT`(토큰)·`TenantContext`(타입)·`RequestTenantContext`(클래스·`run`/`domainId` 보유) backend 루트 export 신규. 기존 표면 불변.
- 데모 시드의 cross-domain 계정은 데모 자산(계약 아님). fresh seed 필요(I-46).
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0088) 합류 — 도메인 중립·발송 사용자 지시 후.

## 검증

- it(`super-accounts.int-spec`): 계정 그리드가 super 엔 cross-domain(도메인 B 계정 보임·domainId 동반)·admin 엔 자기 도메인만(타 도메인 계정 안 보임=서버 스코프 강제·死메타 0). super 는 admin 포함(super ⊃ admin·0068)이라 `@RequireAdmin` 그리드 통과.
- 게이트: build·test 280·test:it 230·depcruise·dist·demo:check·web .mjs 70 green.
- 데모 시각(§5.2·fresh seed): super 로그인 → 계정 그리드에 acme/globex/default 전부 / dadmin 로그인 → default 만.
