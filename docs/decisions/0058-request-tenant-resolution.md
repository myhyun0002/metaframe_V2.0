# 0058 — 요청별 멀티테넌트 실해석 (RequestTenantContext) [L1]

> 상태: 채택 · **구현 완료(2026-06-12 — S1)** · 날짜: 2026-06-12 · 스펙: [2026-06-12-b2b-multitenant](../specs/2026-06-12-b2b-multitenant.md)
> 관련: [0033 멀티테넌트 골격](0033-multi-tenancy-skeleton.md)(TenantContext 어댑터 교체 — 여기서 발동)·[0052 인증 세션](0052-auth-session-account.md)(세션 domainId)·[0059 is_super/is_admin](0059-super-admin-scope-safety.md)

## 1. 맥락

`TenantContext` 포트는 0033 에서 도입됐고 구현은 부팅 1회 고정(`StaticTenantContext`)이었다. `domain_id` 는 전 테이블·세션·캐시 키에 이미 있으나 해석이 정적이라 실제 멀티테넌트가 아니다. 0033·StaticTenantContext 주석이 예고한 대로 "요청별 실해석이 필요해지면 어댑터 교체"의 시점이다.

## 2. 결정

### ① RequestTenantContext — ALS 요청 바인딩 (CurrentPrincipalContext 동형)

`shared/tenant/request-tenant-context.ts`: `TenantContext` 구현·`AsyncLocalStorage<number>`. `domainId() = storage.getStore() ?? fallback.domainId()`·`run(domainId, fn) = storage.run(...)`. 호출측(리포지토리·캐시) 코드는 그대로 `domainId()` 를 동기 호출한다 — 스코프만 ALS 바인딩을 따라온다.

### ② 배선 — PlatformModule 이 RequestTenantContext(Static 폴백)를 제공 (★"AuthModule override" 기각)

**실측(NestJS 모듈 스코프)**: "AuthModule 이 TENANT_CONTEXT 를 override 한다"는 성립하지 않는다. AuthModule 이 imports 한 PlatformModule 의 내부 리포지토리는 *자기 모듈*의 provider(Static)를 주입받지, AuthModule 이 재선언한 provider 를 역으로 보지 않는다. 따라서 platform 데이터가 요청 테넌트로 스코프되지 않아 목표를 못 이룬다.

→ **PlatformModule 이 `{ provide: TENANT_CONTEXT, useFactory: (s)=>new RequestTenantContext(s), inject:[StaticTenantContext] }`** 를 제공한다. `StaticTenantContext` 는 별도 provider 로 잔존(부팅 기본 도메인 보장·해석 = 폴백). 이러면 platform 리포지토리·캐시·동적 엔티티 저장소(전부 PlatformModule 의 TENANT_CONTEXT 공유)가 요청 인지 컨텍스트를 본다.

- 인증 미들웨어(opt-in)가 요청마다 `run` 으로 ALS 를 감는다.
- **미바인딩 = 폴백(정적 기본 도메인)** = 익명·공개 라우트·인증 미도입 호스트 전부 현행과 동일(파리티). "AuthModule override" 의 *의도*(켜면 요청 해석·끄면 정적)는 그대로 실현되되, 메커니즘은 provider 교체가 아니라 ALS 바인딩이다.

### ③ principal-binding 미들웨어 — 2단 바인딩 (홈 로딩 → 활성 실행)

`findUserById`·`loadGrants`·grants 캐시가 전부 `tenant.domainId()` 로 테넌트 스코프돼 있다(실측). 그래서:
- ① 사용자 홈 테넌트(`session.domainId`)로 `run` 하며 `snapshotOf` 로드 — 계정·grants 가 홈 도메인에 있으므로 홈에서 읽는다. `principal.domainId` 도 홈으로 채워진다.
- ② 요청 나머지를 **활성 테넌트**로 `run` 하고 principal·행 scope 를 싣는다. 일반 사용자는 홈=활성(차이 0). super 의 활성 분기는 0059(S2).
- 기존 `session.domainId !== tenant.domainId()` 불일치 거부는 **제거**한다 — 이제 테넌트가 세션에서 *파생*되므로 비교할 별도 "앱 도메인"이 없다. 세션의 domainId 가 곧 권위이고, 세션은 자기 도메인만 접근한다(격리는 그대로).

### ④ 세션 스토어 네임스페이스 — 폴백 기본 도메인 (정상)

세션 미들웨어는 principal-binding *앞*에 돌아 테넌트가 아직 안 감겨 있다 → 세션 store 키(`auth:{domainId}:sess:{sid}`)는 폴백 기본 도메인으로 잡힌다. sid 가 전역 유일(random)이라 get/set 라운드트립이 일관되어 기능·격리 문제 없다(테넌트별 세션 격리는 키 네임스페이스가 아니라 세션 내용의 `domainId` + S2 활성 처리로 한다). 현행과 동일하므로 파리티.

## 3. 기각

- **AuthModule 이 TENANT_CONTEXT override**(받아쓰기 원안): NestJS 모듈 스코프상 platform 리포지토리에 역전파 0 — 목표 미달(②). PlatformModule 제공으로 대체하되 의도·불변은 동일.
- **요청 시점(서브도메인/헤더) 로그인 테넌트 결정**: 멀티-realm 직접 로그인은 어댑터 교체 미래과제(스펙 §3). 이 아크는 기존 단일 realm 로그인을 두고 요청 해석·super 전환만 얹어 cross-domain 인증 경로를 새로 열지 않는다(격리 누수 0).

## 4. 계약 영향

- `RequestTenantContext` 는 internal(PlatformModule 이 제공·index.ts 미노출). `TenantContext` 포트·`TENANT_CONTEXT` 토큰 불변.
- 미들웨어·PlatformModule 배선 변경은 전부 모듈 내부 — 공개 표면·HTTP·시드·메타 0 변경. **L2 통보 불필요(순수 내부 진화·파리티)**.

## 5. 실측

- it 스파이크: `run(A)`·`run(B)` 가 같은 use case 를 각 테넌트로 격리(저장소 직행·캐시 미사용)·미바인딩=폴백 A. test:it 178 → 180(파리티 178 불변 + 스파이크 2). 단위 5(ALS run/폴백/중첩/await 유지).
