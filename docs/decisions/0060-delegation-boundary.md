# 0060 — 위임 경계: admin 은 가진 권한만 위임 [L1]

> 상태: 채택 · **구현 완료(2026-06-12 — S3)** · **개정: admin 위임 면제(2026-06-12·§① ④ ⑤)** · 날짜: 2026-06-12 · 스펙: [2026-06-12-b2b-multitenant](../specs/2026-06-12-b2b-multitenant.md)
> 관련: [0059 is_super/is_admin](0059-super-admin-scope-safety.md)·[0053 RBAC 4계층](0053-rbac-four-layers.md)·[0061 계정/권한 HTTP](0061-account-role-permission-http.md)·[0064 플래그 단락·@토큰](0064-account-flag-full-authority-and-menu-tokens.md)

## 1. 맥락

admin(도메인 운영자)이 자기 도메인의 역할/권한을 관리하되, **권한 상승(자기보다 강한 권한을 남에게 부여)을 막아야** 한다. B2B 위임 운영의 핵심 안전장치다. S2 가 is_admin 플래그·테넌트 스코프를 깔았으니, 그 위에 "가진 것만 위임" 경계를 얹는다.

## 2. 결정

### ① 위임 규칙 = 부여 권한 ⊆ 부여자 권한 (플래그 면제는 §④)

- 순수 함수 `permissionsBeyondGrants(grants, keys, flags?): string[]` — 부여하려는 권한 키들 중 부여자가 직접 갖지 못한 것(초과분)을 가려낸다(빈 배열=전부 위임 가능). `flags` 를 주면 super/admin 은 그 도메인 전 권한이라 초과분이 없다(전부 위임·`hasPermission` 단락 재사용). `flags` 미전달이면 단락 없이 보유 권한만으로 판정(파리티). `hasPermission` 단일 출처 재사용. 단위 테스트로 고정.
- 적용 두 지점: ② **역할에 권한 부여**(`grantPermissionToRole`) — 그 권한 키 ∈ 부여자 권한. ③ **사용자에 역할 부여**(`assignRole`) — 그 역할의 권한 전부 ⊆ 부여자 권한.

### ② ManageDomainAccountsUseCase = ManageAuthAccounts 재사용 + 경계 검사

`ManageDomainAccountsService`(admin 영역 in-port). 흐름: 현재 요청 principal 의 grants 로드(Authorization) → 대상 역할이 자기 도메인에 있는지(404) → 위임 경계(403) → 통과하면 `ManageAuthAccounts` 의 멱등 쓰기(캐시 무효화 포함)에 위임. **검사만 더하고 쓰기·캐시는 재사용**(중복 0). acting principal 은 `CurrentPrincipal` 에서 읽는다(creator/updater 동형).

### ③ 타 도메인 = 404 (비노출)

대상 역할 조회(`findRoleById`)·역할 권한 조회(`permissionKeysOfRole`)가 전부 현재 테넌트로 스코프된다. admin 의 활성 도메인 = 자기 홈(super 아님)이므로, 타 도메인 역할은 조회되지 않아 **404**(존재·소속 비노출, §7.6). 권한 상승을 "타 도메인 역할 빌려쓰기"로 우회하는 길도 막힌다.

### ④ super·admin 은 위임 검사 면제 (일반 위임자 경계는 유지) — 2026-06-12 개정

- **super** 는 도메인을 셋업한다(역할/권한 시드·admin 지정). **admin** 은 자기 도메인 한정 최고 권한자다(0064 의 접근 단락과 짝 — 접근뿐 아니라 위임도 자기 도메인 전 권한). 둘 다 위임 경계에서 면제한다 — `permissionsBeyondGrants` 에 `principal`(flags) 을 넘기면 super/admin 은 초과분이 없어 자기가 못 가진 권한·초과 역할도 부여할 수 있다. admin 의 자기 도메인 내 전 권한 위임은 super(cross-domain 면제)와 동형으로 안전하다 — **escalation 0**(admin 의 권한이 자기 도메인을 넘지 못함)·**격리 불변**(0064 — 데이터 격리는 테넌트 컨텍스트가 따로 강제, 플래그로 안 풀림).
- **★일반(비플래그) 위임자 경계는 그대로다(0060 핵심 유지)** — flags 없이 호출하면 보유 권한만으로 판정해 못 가진 권한은 못 준다. 면제는 super/admin 플래그에만 적용되고 일반 위임자엔 새지 않는다(use case 레벨 it 로 증명). /admin HTTP 는 `@RequireAdmin` 게이트라 비플래그는 진입조차 못 하지만, 위임 경계 코드는 미래의 비플래그 위임 경로를 위한 안전망으로 남는다.
- **활성 도메인 스코프는 그대로** — super·admin 의 시드/부여도 활성 테넌트 한 곳에만 들어간다(우회 0·0059). super 의 도메인 셋업은 super 가 활성 도메인을 전환한 상태에서 한다.

## 3. 기각

- **DB FK/제약으로 위임 강제**: 권한 상승은 값 차원(권한 집합 비교)이라 제약으로 표현 못 한다 — 응용 레벨 검사가 맞다.
- **부여자 권한을 세션에 굽기**: grants 캐시(read-through·무효화)가 이미 최신이라 세션에 굽지 않는다(0052 원칙 — 권한 변경 즉시 반영). acting grants 는 매 작업에 캐시에서 읽는다.
- **admin 도 가진 권한만 화면에 노출**(UI 선차단): 서버 강제가 1차(이 ADR). UI 선택지 제한(못 가진 권한 비표시)은 S6 web 의 보강이지 보안 경계가 아니다 — 서버가 최종.

## 4. 계약 영향

- `ManageDomainAccountsUseCase` 포트·`ManageDomainAccountsService` 신규(auth 모듈 internal — S4 컨트롤러가 주입). `permissionsBeyondGrants` 순수 추가. `AuthAccountStore` +`findRoleById`·`permissionKeysOfRole`(out-port 확장·기존 구현만 영향).
- 전부 auth 모듈 내부 — 공개 HTTP·시드·메타·web 0 변경. **L2 통보 불필요**(HTTP 노출은 S4).

## 5. 실측

- **초기(S3·2026-06-12)**: it 스파이크(use case 레벨·admin principal ALS 바인딩으로 미들웨어 모사): admin 가진 권한 부여 허용·못 가진 권한 403·가진 범위 역할 부여 허용·초과 역할 403·타 도메인 역할 404. 단위 3.
- **개정(2026-06-12·admin 위임 면제)**: 플래그(super/admin) 면제로 동작 변경 — use case 레벨 it 갱신: admin(플래그)은 못 가진 권한·초과 역할도 부여 가능(200)·**일반(비플래그) 위임자는 여전히 못 가진 권한·초과 역할 403**(면제 비누출 증명)·타 도메인은 admin·일반 모두 404(격리 불변). HTTP(S4b) it 도 admin 면제로 갱신(가진/못 가진 권한 둘 다 200·초과 역할 200·회수 라운드트립). 단위 `permissionsBeyondGrants` +1(super·admin 빈 초과분·일반/미전달 불변). 비-위임 게이트는 전부 파리티 불변.
