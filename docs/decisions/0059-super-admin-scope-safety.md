# 0059 — is_super/is_admin + 활성 도메인 전환(scope 안전 — 우회 아님) [L1]

> 상태: 채택 · **구현 완료(2026-06-12 — S2)** · 날짜: 2026-06-12 · 스펙: [2026-06-12-b2b-multitenant](../specs/2026-06-12-b2b-multitenant.md)
> 관련: [0058 요청 테넌트 실해석](0058-request-tenant-resolution.md)·[0053 RBAC 4계층](0053-rbac-four-layers.md)·[0060 위임 경계](0060-delegation-boundary.md)

## 1. 맥락

B2B 운영은 2단 위계가 필요하다: **super**(플랫폼 운영자 — 도메인을 만들고 운영자를 지정), **admin**(도메인 운영자 — 자기 도메인의 계정/역할/권한 관리). 0058 이 요청별 테넌트 실해석을 깔았으니, 그 위에 두 플래그와 super 의 도메인 전환을 얹는다. 핵심 불변(보안): **테넌트 격리는 단일 경로(TenantContext)로만 — super 도 우회하지 않는다.**

## 2. 결정

### ① users + is_super·is_admin (boolean·기본 false)

- `users` 에 두 boolean 컬럼(기본 false). `UserAccount`·`AuthPrincipal` 에 `isSuper`/`isAdmin` 을 싣고, principal 조립 두 지점(LocalPasswordStrategy·AuthorizationService.snapshotOf)이 user 행에서 채운다. grants 스냅샷에 포함돼 grants 캐시 무효화로 변경 즉시 반영된다.
- `NewUserAccount`·`EnsureUserInput` 에 optional `isSuper`/`isAdmin`(미지정=false) — 시드·관리 화면이 super/admin 을 만든다.

### ② is_super 의 효과 = 두 가지뿐 (RBAC 우회 아님·scope 우회 아님)

- **도메인 전환**: 세션 `activeDomainId` 변경(`POST /super/active-domain`). 로그인 시 기본값 = 자기 홈 도메인.
- **super 영역 라우트 접근**: `@RequireSuper` 마킹 라우트(도메인 CRUD·전환 등 — S4).
- ★그 외에는 **일반 사용자와 동일**하다. super 가 활성 B면 데이터는 **B 로만 스코프**된다(TenantContext = 활성 도메인). super 는 두 도메인을 동시에 보지 못한다. **RBAC 역할/권한 판정도 우회하지 않는다** — super 의 특권은 super 영역 엔드포인트(is_super 게이트)와 전환이지, 임의 도메인의 업무 화면 무단 접근이 아니다. super 의 도메인 셋업(역할 시드·admin 지정)은 super 영역 엔드포인트(S4·is_super 게이트)가 활성 테넌트에 수행한다 — 업무 화면 RBAC 통과가 필요 없다.

### ③ 미들웨어 — 활성 테넌트 분기 (2단 바인딩의 ② 단계)

principal 로드는 홈 테넌트(0058 §③), 요청 실행은 **활성 테넌트**: `activeDomainId = (principal.isSuper && session.activeDomainId != null) ? session.activeDomainId : homeDomainId`. 일반 사용자는 `isSuper=false` 라 항상 홈(전환 불가). super 만 활성이 갈린다. 데이터 쿼리·캐시·동적 저장소가 전부 이 활성 테넌트로 스코프된다(단일 경로).

### ④ 계정 플래그 게이트 = `@RequireSuper`/`@RequireAdmin` (분기 0)

`@Public` 동형 메타 데코레이터 2종 + AuthorizationGuard 가 `Reflector` 로 읽어 `principal.isSuper`/`isAdmin` 검사(아니면 403 §7.6). 라우트별 if 분기 없이 마킹만으로 영역을 가른다. `SuperController`(`/super`) 가 클래스 레벨 `@RequireSuper` 로 전체 막힘.

### ⑤ POST/GET /super/active-domain

- POST: 본문 domainId 입력 위생(정수·≥1)만 검사하고 세션 activeDomainId 설정(다음 요청부터 스코프). **도메인 존재 검증·목록은 S4(도메인 관리)** 로 — 미존재 도메인 전환은 빈 데이터일 뿐 격리 누수가 아니다(super 는 전 도메인 권한).
- GET: 현재 활성 도메인(`tenant.domainId()` 해석값) 반환 — web 활성 도메인 선택기(S5)의 현재값.

## 3. 기각

- **super = RBAC/scope 전면 우회(uberadmin)**: 격리 단일 경로 원칙 위반. super 가 모든 도메인을 한 컨텍스트에서 보면 cross-tenant 누수 위험. → super 도 활성 테넌트 한 곳으로만 스코프. 우회 0.
- **super 가 업무 화면 RBAC 를 통과(활성 도메인 전권)**: 이 아크에선 불필요(super UI=도메인 관리 S5·업무 화면 아님). super 셋업 작업은 is_super 게이트 super 영역이 한다. RBAC 우회를 도입하지 않아 권한 판정 코드(0053)는 불변.
- **활성 도메인을 요청 헤더/서브도메인에서 해석**: 멀티-realm 직접 로그인과 묶인 어댑터 교체 미래과제(0058 §3·스펙 §3).

## 4. 계약 영향

- **`AuthPrincipal` +`isSuper`/`isAdmin`(필수 2필드)** = L2 가 구현하는 `AuthStrategy.authenticate` 반환 형상에 영향(SSO 전략이 두 플래그를 매핑해야 한다). **단 인증 묶음(0052~0054)이 아직 L2 미발송이라 라이브 계약 파괴 0** — 이 변경이 미발송 묶음에 합류한다(발송 시 전체 형상 = 플래그 포함).
- **users +is_super/is_admin 컬럼**(boolean 기본 false): 멱등 시드+synchronize 가 소유(마이그레이션 0·§3.19). 기존 행은 default false. `seedAuthAdmin` 시그니처 불변. `EnsureUserInput`·`NewUserAccount` +optional = 비파괴 추가.
- **`RequireSuper`/`RequireAdmin` 데코레이터** 신규 export = 순수 추가(L2 가 자기 super/admin 영역 라우트에 붙이는 확장점).
- `SuperController`(`/super/active-domain`) 신규 HTTP = 순수 추가.
- **L2 통보**: 인증 묶음(0052~0054 + 0058·0059)에 합류해 1회 발송(사용자 지시 후) — 도메인 중립.

## 5. 실측

- it 스파이크(HTTP): super 활성 A→A 메뉴만/B 격리·B 전환→B 만/A 격리(단일 경로)·일반 사용자 전환 403·super 영역 GET 403. **test:it 178 파리티 불변(→183=178+S1 2+S2 3)**. 死메타0: is_super 플래그가 실제 전환·게이트를 가름을 HTTP 로 실측(설정칸만 아님).
