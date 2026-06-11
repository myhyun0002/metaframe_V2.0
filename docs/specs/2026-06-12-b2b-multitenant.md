# 2026-06-12 — B2B 멀티테넌트: 실해석·is_super/is_admin·위임·계정/권한 API·super 콘솔·admin 화면

> 상태: 진행 중(백엔드 S1~S4·web S5 구현 완료 2026-06-12·web S6 남음) · 관련 ADR: 0058(실해석)·0059(is_super/is_admin·scope 안전)·0060(위임 경계)·0061(계정/권한 HTTP)·0062(super 콘솔 web)·0063(domain admin 화면 web)
> 선행: [0033 멀티테넌트 골격](../decisions/0033-multi-tenancy-skeleton.md)·[0052 인증 세션](../decisions/0052-auth-session-account.md)·[0053 RBAC 4계층](../decisions/0053-rbac-four-layers.md)·[0054 web 로그인](../decisions/0054-web-login-and-guards.md)

## 1. 맥락·목표

인증 baseline H(0052~0054)는 단일 테넌트(정적 기본 도메인) 위에서 완성됐다. `domain_id` 컬럼·`TenantContext` 포트·세션의 `domainId` 는 이미 전면에 있으나, **테넌트 해석이 부팅 1회 고정(StaticTenantContext)** 이라 실제 멀티테넌트가 아니다. 이 아크는 그 골격을 **요청별 실해석**으로 살리고, B2B 운영에 필요한 2단 권한 위계(super=플랫폼 운영자·admin=도메인 운영자)를 얹는다.

핵심 불변(보안): **테넌트 격리는 단일 경로(TenantContext)로만 일어난다 — 누구도 이를 우회하지 않는다.** super 의 특권은 "어느 테넌트로 스코프할지 바꾸는 것"이지 "스코프를 벗는 것"이 아니다.

## 2. 확정 설계 (받아쓰기 — 갈림길 전부 확정)

### S1 — 멀티테넌트 실해석 (RequestTenantContext)

- `RequestTenantContext`(`shared/tenant/`): `TenantContext` 구현·`AsyncLocalStorage<number>` 요청 바인딩(CurrentPrincipalContext 동형). `domainId() = ALS store ?? fallback.domainId()`·`run(domainId, fn)`.
- **배선(실측 — NestJS 모듈 스코프)**: "AuthModule 이 TENANT_CONTEXT override" 는 NestJS 에서 성립하지 않는다 — imported PlatformModule 의 내부 리포지토리는 자기 모듈의 provider(Static)를 보지, AuthModule 의 재-provider 를 역으로 보지 않는다. 따라서 **PlatformModule 이 `TENANT_CONTEXT = RequestTenantContext(StaticTenantContext 폴백)` 를 제공**한다. 인증 미들웨어(auth)가 요청마다 ALS 를 감고, 미바인딩(익명·공개 라우트·인증 미도입 호스트)이면 폴백(정적 기본 도메인)으로 떨어진다 = **현행 파리티**. StaticTenantContext 는 폴백 해석기로 잔존(부팅 기본 도메인 보장·해석).
- principal-binding 미들웨어가 세션을 풀어 **두 단계로 바인딩**한다: ① 사용자 홈 테넌트(`session.domainId`)로 `run` 하며 권한 스냅샷 로드(계정·grants 가 홈 도메인 스코프라 홈에서 읽어야 한다) → ② 요청 나머지를 **활성 테넌트**로 `run` 하고 principal·행 scope 를 싣는다. 일반 사용자는 홈=활성, super 만 활성이 갈린다(S2).
- ★구현 전 it 스파이크(통과): `run(A)`·`run(B)` 가 같은 use case·같은 리포지토리를 각 테넌트로 격리(저장소 직행·캐시 미사용)·미바인딩=폴백 A. **test:it 178 파리티 불변(→180=178+스파이크 2)**.

### S2 — is_super/is_admin + scope 안전(우회 아님)

- `users` + `is_super`·`is_admin`(boolean·기본 false). principal 에 두 플래그를 싣는다(grants 스냅샷에 포함·캐시 무효화로 변경 즉시 반영).
- **★super 도 데이터는 활성 domainId 로 스코프된다(우회 0·격리 항상).** is_super 의 효과는 두 가지뿐: ① 도메인 cross-domain 목록/관리(super 전용 API) ② 활성 도메인 전환. **그 외에는 일반 사용자와 동일** — RBAC 역할/권한 판정도 우회하지 않는다(super 의 도메인 셋업은 is_super 게이트 super 영역이 활성 테넌트에 수행·업무 화면 RBAC 통과 불필요·ADR 0059). **테넌트 scope 는 그대로 적용** — super 가 활성 A면 A만, B는 격리.
- 도메인 전환 = 세션 `activeDomainId` 변경(`POST /super/active-domain`·is_super 가드). 로그인 시 `activeDomainId` 기본값 = 자기 홈 도메인.
- super 의 행 scope = `{}`(활성 테넌트 안 전 행 — 'own' 제한 없음).
- ★it 스파이크: super 활성 A면 A만·B 격리·전환 후 B만·일반 사용자는 고정·격리 단일 경로.

### S3 — 위임 경계

- admin 은 자기 `domainId` 의 role/permission 만 관리한다. 사용자에게 부여하는 role 의 permission 집합 ⊆ admin 자신의 권한(못 가진 권한은 못 줌·위반 403 §7.6).
- super = 도메인 생성·admin 지정(`is_admin=true`)·도메인 role/permission 시드.
- ★it 스파이크: admin 자기 없는 권한 부여→거부·가진 것만→허용·타 도메인 대상→404.

### S4 — 계정/역할/권한 HTTP

- **admin 영역**(is_admin 가드·자기 domain): 계정 CRUD·역할 부여/회수·role/permission CRUD(`ManageAuthAccounts` 재사용 + 위임 검사).
- **super 영역**(is_super 가드): 도메인 CRUD·admin 지정·도메인 목록·활성 전환.
- 가드는 AuthorizationGuard 체인 확장(분기 0)·argon2 재사용.

### S5 — super 콘솔 (web)

- 도메인 목록 그리드·생성 폼·admin 지정·셸 상단 활성 도메인 선택기(is_super 만 보임). 기존 그리드/폼·apiFetch CSRF. §7 UI 원칙·3상태.

### S6 — domain admin 화면 (web)

- 자기 도메인 사용자 그리드·계정 생성 폼·역할 부여·role/permission 관리. 위임 경계 UI(자기 권한 내만 선택지). is_admin 만 진입.

### 데모

- super 계정(is_super) 시드·도메인 2개 샘플(멀티테넌트 시연).

## 3. 경계 — 멀티-realm 직접 로그인은 이 아크 밖(어댑터 교체 미래과제)

로그인은 `@Public`(익명) 라우트라 요청 시점에 세션이 없다 → 테넌트는 폴백(기본 도메인)으로 해석된다. 즉 **로그인 realm = 요청 테넌트 = 익명이면 기본 도메인**이다. 따라서 이 아크에서 도메인 B 의 사용자가 *직접* 로그인하려면 로그인 시점 테넌트 결정(서브도메인/헤더)이 필요한데, 그것은 0033·StaticTenantContext 주석이 명시한 **어댑터 교체 미래과제**다.

이 아크가 여는 멀티테넌트 능력은: ① 요청 인지 테넌트(진짜 per-tenant 데이터의 토대) ② super 의 도메인 전환(cross-domain 보기/관리·스코프 유지) ③ admin 의 자기 도메인 운영. **새 cross-domain 인증 경로를 열지 않으므로 격리 누수 0** — 기존 안전한 단일 realm 로그인을 그대로 두고 전환만 얹는다. 도메인별 직접 로그인은 어댑터 교체로 후속.

## 4. 구현 슬라이스·게이트

| 슬라이스 | 내용 | 게이트 |
|---------|------|--------|
| S1 | RequestTenantContext + PlatformModule 배선 + 미들웨어 2단 바인딩 | build·test·test:it(★178 파리티)·depcruise·dist + 실해석 격리 it |
| S2 | is_super/is_admin 컬럼·principal 플래그·activeDomainId·`POST /super/active-domain`·미들웨어 super 분기 | + super 전환 격리 it·死메타0(플래그 실효) |
| S3 | 위임 경계 검사(부여 권한 ⊆ admin 권한) | + 위임 거부/허용/타도메인 it |
| S4 | admin·super HTTP 영역(가드 체인 확장) | + 영역별 가드 it |
| S5 | super 콘솔 web | 코드 게이트·**데모 시각검증 사용자 아침** |
| S6 | domain admin 화면 web | 코드 게이트·**데모 시각검증 사용자 아침** |

화면(S5·S6)은 코드 게이트까지 자율·시각 검증은 사용자(§5.2).
