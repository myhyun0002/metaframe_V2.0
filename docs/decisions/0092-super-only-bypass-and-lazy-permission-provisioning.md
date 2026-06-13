# 0092 — 권한 우회 super 전용화 + 4키 lazy 보장 (admin 의미 재정의)

> 상태: 채택(설계·코드 0) · 날짜: 2026-06-14 · 스펙: [2026-06-14 권한 시스템 일반화](../specs/2026-06-14-permission-generalization-can-and-delegation.md)
> **개정(supersede 부분)**: [0064 플래그 단락·@토큰](0064-account-flag-full-authority-and-menu-tokens.md)의 admin 전 권한 단락·[0060 위임 경계](0060-delegation-boundary.md)의 admin 위임 면제 → **super 전용으로 좁힘**
> 관련: [0065 권한 키·CRUD 가드](0065-crud-permission-keys-and-guard.md)·[0073 메뉴 단위 권한](0073-menu-scoped-permission-model.md)·[0091 @super 토큰](0091-super-account-domain-assignment-and-button-flag-authority.md)
> **계약 변경(§8.3): admin 권한 의미 동작 변경. L2 통보 대상(미발송 인증 묶음 합류).**

## 맥락

0064 는 `hasFullAuthority(flags) = isSuper || isAdmin` 로 admin·super **둘 다** 전 권한 단락(우회)하게 했고, 0060 개정은 admin 을 위임 면제로 두었다. 그러나 제품 요구는 **admin = 우회 없는 "플래그 달린 일반 사용자"** 다 — admin 은 보유 grant 로만 동작하고, 관리 화면 진입·`@admin` 가시성·`can('admin')` 식별만 플래그로 얻는다. 우회를 super 독점으로 좁혀야 한다(escalation 0 의 토대 — 0094 위임 경계가 이 위에 선다).

동시에, 시스템 화면(terms·codes·menus·계정/역할 관리)은 권한 키가 0이라 **부여 자체가 안 된다**(동적 엔티티만 `provisionForEntity` 로 4키 발급). "어느 화면이든 4키 보장"이 안 돼 terms read 버그가 났다.

## 결정

### 1. 권한 우회 = super 전용 (`grants.ts` 순수)

`hasFullAuthority` 를 두 개념으로 분리한다:
- `bypassesPermission(flags) = flags?.isSuper === true` — 권한 체크 단락. `hasPermission`·`hasRole`·`permissionsBeyondGrants` 가 쓴다.
- `isAdminOrSuper(flags) = flags?.isAdmin || flags?.isSuper` — `@admin` **토큰**(명시 가시성) 해석 전용. 우회 아님.

| 함수 | 변경 |
|------|------|
| `hasPermission(g,key,flags)` | `@super`→super·`@admin`→`isAdminOrSuper`·**`isSuper`→true(admin 빠짐)**·null/''→true·`key in perms` |
| `hasRole` (authorityItemAllows) | 일반 역할: `roles.includes(item) \|\| **isSuper**`. `@super`/`@admin` 토큰 의미 불변 |
| `permissionsBeyondGrants` | **super 만 면제** — admin 은 보유분 초과 키가 초과분으로 잡힘 |

- 바뀌는 건 **암묵 전 권한 단락**뿐. `@super`/`@admin` **토큰** 해석(메뉴 authority·버튼 auth·0091)은 불변.
- `@RequireAdmin`/`@RequireSuper`(라우트 진입 게이트·`is_admin`/`is_super` 플래그)는 권한 키 체크가 아니라 계정 레벨 게이트라 불변 — admin 은 관리 화면에 여전히 진입한다.

### 2. 4키 보장 = base 항상 환원 + 부여 시 lazy `ensurePermission`

- 모든 SCREEN 메뉴는 `menuPermissionBase = entityOfMenu ?? menu.name` 로 base 가 늘 환원된다(이미 구현). 데이터=entity·시스템/커스텀=menu.name·그룹=null.
- 권한 부여 경로(`grantPermissionToRole` → `accounts.grantPermissionToRole`)가 role_permission 링크 **전에** `ensurePermission(key, crudPermissionName(...))`(멱등)을 호출한다. 시스템 화면 `{menu.name}:{action}` 키가 사전 시드 없이 첫 부여 시 생성·링크된다. → **terms read 버그 해소**(부여 가능해짐).
- 위임 경계(0094)는 부여자 보유 키로 판정하므로 카탈로그에 키가 없어도 무관(lazy ensure 이전에 경계를 본다).

### 3. 범용 권한 선언 = 명시 opt-in (`provisionForBase`)

- `CrudPermissionProvisioner` 에 `provisionForBase(base)`(4키 `ensurePermission`) 추가. 시드가 시스템 화면 키를 카탈로그에 **미리** 올리고 싶을 때 명시 호출(자동/blanket 아님).
- 기본은 lazy(§2). 개발자는 시드 명시 호출 또는 코드 `ensurePermission`+`grantPermissionToRole` 로 임의 키 선언·부여.

## 기각

- **blanket 자동 시드(모든 메뉴 4키 선시드)**: 0073 §5 그대로 — 강제 안 되는 키 死메타 양산 + read=authority 가시성 파리티 파괴. lazy + base 환원이 死메타 0 으로 같은 보장을 준다.
- **admin 우회 유지(부분만 게이팅)**: "admin 이 데이터는 다 보는데 위임만 못 한다"는 비대칭·모순(0064 의미와 충돌). 전 계층 일관 제거가 정합(사용자 확정).
- **권한 키 재키잉/시스템 키 통일**: 마이그레이션 + L2 파괴. 비파괴 우선(§8.3).

## 영향 / 소비측 이전 (L2)

- **admin 권한 의미 동작 변경**: 이전엔 admin 플래그가 전 권한을 단락했으나, 이제 admin 은 **보유 grant 로만** 동작한다. 소비측은 admin 계정에 실제 역할/권한을 부여해야 종전 동작을 얻는다(관리 화면 진입·`@admin` 가시성은 플래그로 유지).
- 미발송 인증 묶음(0052~0094)에 합류 → 라이브 L2 파괴 0(아직 소비 전). 묶음 통보 시 admin 의미 변경을 핵심 항목으로 명시.
- 부여 lazy `ensurePermission`·`provisionForBase`·`bypassesPermission`/`isAdminOrSuper` 분리는 순수 추가/내부.

## 검증

순수: `grants.spec`(우회 super only·admin 키 없이 통과 안 함·토큰 의미 불변). it: 시스템 화면 키 lazy 생성·부여·terms read 부여 가능·admin 보유분만(escalation 0 은 0094)·super 단락 불변·기존 파리티 갱신. 死메타 0: 부여→실 HTTP 반영으로 실측.
