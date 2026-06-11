# 0060 — 위임 경계: admin 은 가진 권한만 위임 [L1]

> 상태: 채택 · **구현 완료(2026-06-12 — S3)** · 날짜: 2026-06-12 · 스펙: [2026-06-12-b2b-multitenant](../specs/2026-06-12-b2b-multitenant.md)
> 관련: [0059 is_super/is_admin](0059-super-admin-scope-safety.md)·[0053 RBAC 4계층](0053-rbac-four-layers.md)·[0061 계정/권한 HTTP](0061-account-role-permission-http.md)

## 1. 맥락

admin(도메인 운영자)이 자기 도메인의 역할/권한을 관리하되, **권한 상승(자기보다 강한 권한을 남에게 부여)을 막아야** 한다. B2B 위임 운영의 핵심 안전장치다. S2 가 is_admin 플래그·테넌트 스코프를 깔았으니, 그 위에 "가진 것만 위임" 경계를 얹는다.

## 2. 결정

### ① 위임 규칙 = 부여 권한 ⊆ 부여자 권한

- 순수 함수 `permissionsBeyondGrants(grants, keys): string[]` — 부여하려는 권한 키들 중 부여자가 직접 갖지 못한 것(초과분)을 가려낸다(빈 배열=전부 위임 가능). `hasPermission` 단일 출처 재사용. 단위 테스트로 고정.
- 적용 두 지점: ② **역할에 권한 부여**(`grantPermissionToRole`) — 그 권한 키 ∈ 부여자 권한. ③ **사용자에 역할 부여**(`assignRole`) — 그 역할의 권한 전부 ⊆ 부여자 권한.

### ② ManageDomainAccountsUseCase = ManageAuthAccounts 재사용 + 경계 검사

`ManageDomainAccountsService`(admin 영역 in-port). 흐름: 현재 요청 principal 의 grants 로드(Authorization) → 대상 역할이 자기 도메인에 있는지(404) → 위임 경계(403) → 통과하면 `ManageAuthAccounts` 의 멱등 쓰기(캐시 무효화 포함)에 위임. **검사만 더하고 쓰기·캐시는 재사용**(중복 0). acting principal 은 `CurrentPrincipal` 에서 읽는다(creator/updater 동형).

### ③ 타 도메인 = 404 (비노출)

대상 역할 조회(`findRoleById`)·역할 권한 조회(`permissionKeysOfRole`)가 전부 현재 테넌트로 스코프된다. admin 의 활성 도메인 = 자기 홈(super 아님)이므로, 타 도메인 역할은 조회되지 않아 **404**(존재·소속 비노출, §7.6). 권한 상승을 "타 도메인 역할 빌려쓰기"로 우회하는 길도 막힌다.

### ④ super 는 위임 검사 면제

super 는 도메인을 셋업한다(역할/권한 시드·admin 지정 — S3 범위). 따라서 위임 경계에서 면제(`principal.isSuper` 면 권한 부분집합 검사 건너뜀). 단 **활성 도메인 스코프는 그대로** — super 의 시드도 활성 테넌트 한 곳에만 들어간다(우회 0·0059). super 의 도메인 셋업은 super 가 활성 도메인을 전환한 상태에서 한다.

## 3. 기각

- **DB FK/제약으로 위임 강제**: 권한 상승은 값 차원(권한 집합 비교)이라 제약으로 표현 못 한다 — 응용 레벨 검사가 맞다.
- **부여자 권한을 세션에 굽기**: grants 캐시(read-through·무효화)가 이미 최신이라 세션에 굽지 않는다(0052 원칙 — 권한 변경 즉시 반영). acting grants 는 매 작업에 캐시에서 읽는다.
- **admin 도 가진 권한만 화면에 노출**(UI 선차단): 서버 강제가 1차(이 ADR). UI 선택지 제한(못 가진 권한 비표시)은 S6 web 의 보강이지 보안 경계가 아니다 — 서버가 최종.

## 4. 계약 영향

- `ManageDomainAccountsUseCase` 포트·`ManageDomainAccountsService` 신규(auth 모듈 internal — S4 컨트롤러가 주입). `permissionsBeyondGrants` 순수 추가. `AuthAccountStore` +`findRoleById`·`permissionKeysOfRole`(out-port 확장·기존 구현만 영향).
- 전부 auth 모듈 내부 — 공개 HTTP·시드·메타·web 0 변경. **L2 통보 불필요**(HTTP 노출은 S4).

## 5. 실측

- it 스파이크(use case 레벨·admin principal ALS 바인딩으로 미들웨어 모사): admin 가진 권한(p1) 부여 허용·못 가진 권한(p2) 403·가진 범위 역할 부여 허용·초과 역할(p1+p2) 403·타 도메인 역할 404. 단위 3(permissionsBeyondGrants). **test:it 178 파리티 불변(→188=178+S1 2+S2 3+S3 5)**.
