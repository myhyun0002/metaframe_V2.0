# 2026-06-14 — 권한 시스템 일반화: 모든 화면 CRUD 보장 + can() 범용 게이팅 + 위임 경계 전 경로

> 상태: 설계(코드 0) · 구현 전 사용자 확인 체크포인트 통과(설계 §0)
> ADR: [0092 권한 우회 super 전용화 + 4키 lazy 보장](../decisions/0092-super-only-bypass-and-lazy-permission-provisioning.md) · [0093 can() 범용 게이팅 API](../decisions/0093-can-gating-api.md) · [0094 위임 경계 전 경로 일반화](../decisions/0094-delegation-boundary-all-paths.md)
> 기반: [0065 권한 키·CRUD 가드](../decisions/0065-crud-permission-keys-and-guard.md)·[0066 매트릭스 UI](../decisions/0066-permission-matrix-ui.md)·[0073 메뉴 단위 권한](../decisions/0073-menu-scoped-permission-model.md)·[0064 플래그 단락·@토큰](../decisions/0064-account-flag-full-authority-and-menu-tokens.md)·[0060 위임 경계](../decisions/0060-delegation-boundary.md)·[0091 @super 토큰](../decisions/0091-super-account-domain-assignment-and-button-flag-authority.md)

## 0. 목적

권한 체계를 세 방향으로 일반화한다:

1. **모든 화면에 read/create/update/delete 4 권한 키가 보장**된다 — 어느 경로(동적 엔티티·시스템 메타·커스텀)로 들어온 화면이든 4키를 **부여할 수 있다**. 지금은 동적 엔티티 생성(`provisionForEntity`)에만 키가 발급돼 시스템 화면(terms·codes·menus·계정/역할 관리)은 키 0이라 부여 자체가 안 된다(terms read 버그의 뿌리).
2. **프론트 범용 게이팅 API `can()`** — 커스텀(코드) 화면이 `if (can('delete'))` 로 현재 계정 권한을 boolean 으로 묻고 가시성·활성·임의 로직을 자유 분기한다. 화면 컨텍스트에서 `'delete'` 만 적으면 `{화면 base}:delete` 자동 결합. 레벨 플래그 `can('admin')`·`can('super')` 도 질의 가능.
3. **위임 경계를 역할 관리 전 경로에 정합 적용** — 비-super 는 자기 보유분만 보이고 그것만 남에게 부여(역할 권한 토글·역할→계정 배정 둘 다). super 는 전체.

게이팅 사용은 **opt-in**(커스텀 화면이 can() 을 쓸지 선택, 안 쓰면 게이팅 없음). 범용 권한 부여(개발자가 코드/시드로 키 선언·부여)도 가능하다.

## 0.1 게이팅 주체 (확정 — 사용자 결정)

| 주체 | 권한 우회 | 식별 | 데이터 격리 |
|------|----------|------|------------|
| **super** | ✅ 모든 게이팅 우회(`can()` 항상 true) | `can('super')`·`@super` 토큰 | ❌ 우회 불가(불변) |
| **admin** | ❌ 우회 없음 — 보유 grant 로만 동작 | `can('admin')`·`@admin` 토큰·`@RequireAdmin` 진입 | ❌ 우회 불가 |
| **일반** | ❌ 우회 없음 | — | ❌ 우회 불가 |

- admin 은 **"플래그 달린 일반 사용자"** 다 — 관리 화면 진입(`@RequireAdmin`)·`@admin` 가시성 토큰·`can('admin')` 식별은 유지하되, **권한 체크는 우회하지 않는다**. 보고·위임은 자기 보유분 한정.
- **★데이터 격리(domain scope·row scope)는 어느 플래그로도 풀리지 않는다** — super 포함. can() 은 권한 체크(무엇을 할 수 있나)일 뿐 격리 우회가 아니다.

## 1. 범위

### 포함
- `grants.ts` 권한 우회 의미 재정의(admin 우회 제거 → super 전용).
- 권한 부여 경로 lazy `ensurePermission`(시스템 화면 4키 부여 가능 → terms read 버그 해소).
- `can()` API — 순수 코어 + `PermissionProvider` + `ScreenPermissionScope` + `useCan()` 훅(L1 `@metaframe/web` 신규 공개 표면).
- 위임 경계 전 경로 정합: 역할 권한 토글·역할→계정 배정 모두 경계 대상(비-super). 표시(목록 숨김/비활성)·부여(서버 강제) 양쪽.
- 범용 권한 선언 헬퍼 `provisionForBase`(시드가 명시 호출 시 시스템 화면 4키 선시드).
- 데모 시나리오 시드(admin=두 화면 역할·일반 viewer) + escalation 0 증명 it.

### 제외
- blanket 자동 시드(모든 메뉴 4키 선시드) — 0073 §5 死메타·read 파리티 파괴로 기각, 유지.
- 권한 키 문자열 포맷 변경(`{base}:{action}` 유지).
- 신규 권한 저장소·신규 판정 경로(기존 `permissions`·grants·`hasPermission` 재사용).
- 역할 권한 모달 UI 의 L1 승격(현재 데모 조립 유지 — 재사용 조각[헬퍼·Provider·훅]만 L1).

## 2. 모듈/도메인 모델

### 2.1 권한 우회 의미 재정의 (`auth/domain/model/grants.ts` — 순수)

`hasFullAuthority(flags) = isSuper || isAdmin` 를 **super 전용**으로 좁힌다. 두 개념을 분리한다:

- `bypassesPermission(flags) = flags?.isSuper === true` — 권한 체크 단락(전 권한 우회). `hasPermission`·`hasRole`·`permissionsBeyondGrants` 가 이걸 쓴다.
- `isAdminOrSuper(flags) = flags?.isAdmin === true || flags?.isSuper === true` — `@admin` **토큰**(명시 가시성) 해석 전용. 우회가 아니다.

| 함수 | 현재(0064) | 변경 후 |
|------|-----------|---------|
| `hasPermission(g,key,flags)` | `@super`→super·`@admin`→admin\|super·`isSuper\|\|isAdmin`→true·null→true·`key in perms` | `@super`→super·`@admin`→**isAdminOrSuper**·**isSuper→true**(admin 빠짐)·null→true·`key in perms` |
| `hasRole(g,roles,flags)` (authorityItemAllows) | 일반 역할: `roles.includes \|\| isSuper\|\|isAdmin` | 일반 역할: `roles.includes \|\| **isSuper**`(admin 빠짐). `@super`/`@admin` 토큰 의미 불변 |
| `permissionsBeyondGrants(g,keys,flags)` | super/admin 면제(초과분 0) | **super 만 면제**. admin 은 보유분 초과 키가 초과분으로 잡힘 |

- `@super`/`@admin` **토큰** 해석은 불변(명시 가시성). 바뀌는 건 **암묵 전 권한 단락**뿐 — admin 이 키 없이 통과하던 길만 막힌다.
- `@RequireAdmin`/`@RequireSuper`(라우트 진입 게이트·`is_admin`/`is_super` 플래그)는 권한 키 체크가 아니라 **계정 레벨 게이트**라 불변 — admin 은 관리 화면에 여전히 진입한다.

### 2.2 4키 보장 = base 항상 환원 + grant 시 lazy ensure

- **base 환원**: 모든 SCREEN 메뉴는 `menuPermissionBase = entityOfMenu ?? menu.name` 로 base 가 늘 환원된다(이미 구현·`menu-entity.ts`·auth `menu-permission.ts`). 데이터=entity·시스템/커스텀=menu.name·그룹(MENU)=null.
- **lazy ensure**: 권한 부여 경로(`ManageDomainAccounts.grantPermissionToRole` → `accounts.grantPermissionToRole`)가 role_permission 링크 전에 `ensurePermission(key, name)`(멱등)을 호출한다. 그래서 시스템 화면 `{menu.name}:{action}` 키가 사전 시드 없이도 첫 부여 시 생성·링크된다. **terms read 버그 = 이 변경으로 해소**(부여 가능해짐).
  - 이름은 `crudPermissionName` 단일 출처 재사용(`{base} 읽기/생성/수정/삭제`).
  - 위임 경계는 부여자 보유 키(grants)로 판정하므로 카탈로그에 키가 없어도 무관(경계는 lazy ensure 이전에 본다).
- **자동 시드 불변**: 데이터 엔티티 4키 auto-seed(`saveEntities` created 훅·0065)는 그대로. blanket 시드 0.

### 2.3 범용 권한 선언 (#4 — opt-in 명시)

- `CrudPermissionProvisioner` 를 일반화: 기존 `provisionForEntity(entity)` 외에 `provisionForBase(base)`(4키 `ensurePermission`)를 노출. 시드가 시스템 화면 키를 **카탈로그에 미리** 올리고 싶을 때 **명시 호출**한다(자동/blanket 아님 → 0073 유지).
- 기본 경로는 lazy(§2.2). 개발자는 (a) 시드에서 `provisionForBase` 명시 호출, (b) 코드에서 `ensurePermission`+`grantPermissionToRole` 로 임의 키 선언·부여 — 둘 다 가능.

## 3. can() 범용 게이팅 API (L1 `@metaframe/web`)

### 3.1 순수 코어 (`lib/auth/can.ts` — .mjs 테스트)

```
interface PermissionCtx {
  isSuper: boolean;
  isAdmin: boolean;
  permissionKeys: Set<string>;   // me.permissions
  base: string | null;           // 현재 화면 base (menuPermissionBase) — 없으면 CRUD 결합 불가
}

canFor(ctx, token): boolean
  - token === 'super'                 → ctx.isSuper
  - token === 'admin'                 → ctx.isSuper || ctx.isAdmin
  - ctx.isSuper                       → true              // super 전 권한 우회
  - token ∈ {read,create,update,delete}:
      base 없으면 false(死메타 방지·개발 경고)
      → ctx.permissionKeys.has(`${base}:${token}`)
  - token 에 ':' 포함(리터럴 키)        → ctx.permissionKeys.has(token)  // 범용 키 질의(#4)
  - 그 외                              → false
```

- base 자동 결합: CRUD 토큰만 결합. `'admin'`/`'super'` 는 플래그. `':' 포함`은 리터럴(결합 안 함).
- super 우회는 플래그 질의(`super`/`admin`) **다음**에 둔다 — `can('admin')` 은 super 도 true(admin\|super), `can('super')` 는 admin 이면 false(정확 식별).

### 3.2 React 배선

- `PermissionProvider`(셸 루트): `me`(principal 플래그 + permissions[] + roles)를 받아 컨텍스트로 제공. 미인증/미도입이면 빈 권한(모두 false, super 우회 없음).
- `ScreenPermissionScope`(화면 엔진이 주입): 현재 메뉴의 `menuPermissionBase` 를 base 로 중첩 제공. 커스텀 화면 컨텐츠를 감싼다.
- `useCan(): (token: string) => boolean` — 두 컨텍스트를 합쳐 `canFor` 호출. 화면 안에서 `const can = useCan(); if (can('delete')) {...}`.
- **opt-in**: 화면이 `useCan` 을 import 해 분기할 때만 게이팅. 안 쓰면 영향 0.

### 3.3 ★서버 최종 강제 (can() 은 가시성용)

can() 은 **클라 가시성/UX** 전용이다. 서버가 최종 강제한다 — 신규 가드 0, 기존 강제 재사용:
- `/data/:entity` → `CrudPermissionGuard`(0065·opt-in·정의 키만).
- 커스텀 액션 → `POST /actions/:key` + ActionRegistry `requiredPermission`(0048).
- 운영 라우트 → **`@RequirePermission(base, action)`(엔드포인트별 권한 키·always-enforce·super 우회·0095)** + super 영역은 `@RequireSuper` 유지. `menus.authority` 는 사이드바 가시성 전용으로 축소. `@RequireAdmin` 은 0095 에서 폐기(`is_admin` 플래그는 화면 접근 결정에서 빠지고 `can('admin')` 식별·`@admin` 토큰으로만 남는다).
- 버튼 가시성 → `ScreenMetaAuthorityInterceptor`(0073 보강·서버 제거).

커스텀 화면이 자체 백엔드 핸들러를 둘 땐 위 강제 지점(액션 `requiredPermission` 또는 라우트 데코레이터)을 선언한다. can() 만으론 불충분.

## 4. 위임 경계 전 경로 일반화 (★핵심)

### 4.1 부여(서버) — 이미 경계, admin 우회 제거로 자동 적용

현황 확인 결과 **두 경로 모두 이미 경계를 거친다**(`manage-domain-accounts.service.ts`):
- `grantPermissionToRole`(역할 권한 토글): `hasPermission(grants, key, principal)` 게이트(284~293).
- `assignRole`(역할→계정 배정): `permissionsBeyondGrants(grants, permissionKeysOfRole(roleId), principal)` 게이트(296~309).

지금 admin escalation 이 뚫리는 유일 원인 = **플래그 단락**(admin=전 권한). **§2.1 admin 우회 제거가 두 경로를 자동으로 admin 에게도 물게** 한다 — 백엔드 배선 추가 0. 비-super admin 이 보유분 초과 권한을 가진 역할을 계정에 부여하면 그 역할 묶음 통째 escalation → **거부**.

### 4.2 표시(클라) — 비-super 는 보유분만

- **역할 권한 모달 화면 격자**: 비-super 는 보유한 `{base}:{action}` 칸만 부여 가능(없는 칸 비활성/숨김), 보유 칸 0 인 화면 행은 숨김("admin 시야엔 그게 전부처럼"). super 는 전체. 판정은 me.permissions(보유 키) + 플래그로 순수 헬퍼.
  - 순수 헬퍼 `grantableScreens(screens, ctx)`·`grantableActions(base, ctx)`(`lib/auth/can.ts` 동거 — `hasPermission` 의미 클라 미러). 서버가 최종 재강제(§4.1).
- **역할→계정 배정 목록**: 비-super 는 **부여 가능한 역할만** 보인다(보유분 초과 권한 포함 역할 숨김/비활성). 판정은 역할별 권한 키 ⊆ 부여자 보유 키.
  - 단일 출처 유지를 위해 **서버가 역할 목록에 `grantable` boolean 을 additive 로 동반**한다(`permissionsBeyondGrants` 로 acting 부여자 기준 계산·super→전부 true). 클라는 플래그만 읽어 숨김/비활성 — 경계 규칙은 서버 단일 출처(§3.5), 표시·강제 동일 함수.

### 4.3 경계 일관성

- 화면 격자 칸(키 단위)·역할 배정(역할 묶음 단위) 둘 다 같은 도메인 규칙(`hasPermission`/`permissionsBeyondGrants`)에 뿌리. 표시는 그 규칙을 비춰 숨기고, 서버는 늘 재강제(방어 심층).
- super 만 면제, admin 포함 비-super 는 보유분 한정 — 전 경로 정합.

## 5. 데이터 / 계약 (§8.3 공개 API 영향)

| 표면 | 변경 | 파괴? |
|------|------|-------|
| `grants.ts` 권한 판정(admin 우회 제거) | 동작 변경 — admin 이 키 없이 통과하던 길 차단 | **동작 변경**이나 미발송 인증 묶음(0052~0091) 합류 → 라이브 L2 파괴 0 |
| 권한 부여 lazy `ensurePermission` | 부여 시 키 자동 생성 | 비파괴(더 허용적) |
| `can()` API·`PermissionProvider`·`ScreenPermissionScope`·`useCan` | `@metaframe/web` 신규 공개 표면 | 순수 추가(additive) |
| `grantableScreens`/`grantableActions`/`canFor` | `@metaframe/web` 신규 순수 export | 순수 추가 |
| 역할 목록 `grantable` 필드 | additive boolean | 비파괴(옵셔널 동반) |
| `provisionForBase` | provisioner 포트 메서드 추가 | 순수 추가 |
| 권한 키 포맷·permissions 스키마·시드 헬퍼 형상·`/data` HTTP | 불변 | — |

- **ADR 0064/0060 개정**: admin 전 권한 단락·admin 위임 면제를 **super 전용으로 좁힘**. 0092 에서 명시 supersede.
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0094)에 합류 — 도메인 중립·발송은 사용자 지시 후. admin 의미 변경(우회 제거)은 묶음의 핵심 항목으로 명시(소비측이 admin 에 실제 grant 를 부여하도록 안내).

## 6. 성공 기준 (테스트)

### 순수 (`npm test` / web `.mjs`)
- `grants.spec`: `bypassesPermission`=super only·`hasPermission`/`hasRole`/`permissionsBeyondGrants` 에서 admin 이 키 없이 통과 안 함·`@super`/`@admin` 토큰 의미 불변.
- `can.test.mjs`: CRUD 토큰 base 결합·`admin`/`super` 플래그 질의·리터럴 키·base 없으면 false·super 우회·non-super 보유 키만 true.
- `grantableScreens`/`grantableActions`: 보유 칸만 grantable·보유 0 화면 숨김·super 전체.

### 통합 (`npm run test:it`)
- **terms read 흡수**: 시스템 화면 `{menu.name}:read`/CUD 부여 → 키 lazy 생성·role_permission 링크·이후 가드/필터 반영(부여 가능해짐).
- **admin 우회 제거 파리티**: 기존 it 가 admin 의 암묵 통과를 가정한 곳을 admin 에 실제 grant 부여로 갱신(동작-변경 churn). super 단락 불변.
- **★위임 경계 escalation 0 매트릭스(s1/s3)**:
  - admin(비-super)이 보유분 초과 키를 `grantPermissionToRole` → **403**(보유분 한정).
  - admin 이 보유분 초과 권한을 가진 역할을 `assignRole` 로 계정에 부여 시도 → **403**(역할 묶음 escalation 차단).
  - admin 이 보유분 범위 내 키/역할 부여 → 200(정상 위임).
  - super 는 둘 다 200(면제).
  - 표시: 역할 목록 `grantable` = 비-super 강한 역할 false·super 전부 true.

### 데모 시각 (§5.2 — 사용자)
- admin 에게 두 화면(예: 역할 관리·계정 관리) CRUD 만 부여한 역할 → admin 로그인 시 역할 관리 모달에 그 두 화면만 보이고 그것만 부여 가능(나머지 숨김). super 로그인은 전체.
- 일반 viewer 로그인 → 부여된 화면만·can() 분기 효과 시각 확인. fresh seed 필요(I-46).
- **★admin 깡통 0**: admin 우회 제거로 grant 없는 admin 은 빈 화면이 된다(死메타 주의). 데모의 **모든 admin 계정**(dadmin·acme-admin·globex-admin 등)이 s4 시드에서 **자기 도메인 운영 역할(필요한 화면 CRUD)을 부여**받아, admin 로그인이 깡통이 아님을 시각 확인한다.

## 7. 리스크

- **it churn(중)**: admin 우회 제거로 admin 의 암묵 통과를 가정한 기존 it(auth-rbac·crud-permission·delegation-boundary·admin-accounts) 다수 갱신 — admin 에 실제 grant 부여로 의도 재고정. 예상된 동작-변경.
- **base 충돌 가능성(저)**: 시스템 화면 base=menu.name 이 데이터 entity 명과 우연히 겹치면 키 공유. (domain_id, name) unique 라 도메인 내 화면명 충돌은 없고, entity 명과 menu.name 동시 일치는 메타 설계상 회피. 死메타 점검 대상.
- **can('read') vs 가시성**: can('read') 는 `{base}:read` 키 질의이고 메뉴 가시성(authority)과 별개다. 커스텀 화면이 read 게이팅을 원하면 `{base}:read` 를 부여해야 한다(데이터 화면은 read 토글이 동반 부여). 문서로 명확화 — 死메타 아님(opt-in 의미 분리).
- **화면 검증 한계(§5.2)**: 위임 경계·can() 효과는 데모 시각 검증이 사용자 몫.

## 8. 다음 단계 (슬라이스 — 게이트 단위)

- **s1** 백엔드 의미 재정의: `grants.ts` 우회 super 전용화 + grant lazy ensure + `provisionForBase` + it(terms read 흡수·admin 보유분만·escalation 0[grant·assignRole]·파리티 갱신). → `/next`
- **s2** can() L1 표면: `canFor` 코어 + `PermissionProvider` + `ScreenPermissionScope`(화면 엔진 주입) + `useCan` + .mjs.
- **s3** 위임 경계 표시: `grantableScreens`/`grantableActions` + 역할 목록 `grantable` 필드 + 모달/배정 목록 소비(비-super 한정) + 데모 시나리오 시드 + it(표시 매트릭스).
- **s4** 데모 시드/리셋: **모든 admin 계정(dadmin·acme-admin·globex-admin 등)에 자기 도메인 운영 역할(필요 화면 CRUD) 부여 — admin 깡통 0(우회 제거 死메타 주의)**·위임 시나리오용 부분권한 역할·viewer 일반·fresh seed·시각 검증(사용자·admin 깡통 0 포함).
- **s5** 운영 화면 권한 게이팅(0095): `@RequirePermission(base, action)` 데코레이터 + `AuthorizationGuard` 강제(`crudPermissionKey`+`hasPermission` 재사용·always-enforce·super 우회) + `AdminController` 메서드별·`MenuAuthorityController` 클래스 레벨 키 매핑 + `@RequireAdmin`/`REQUIRE_ADMIN_KEY`/assertAccountFlag admin 분기 제거 + 데모 두 운영 화면 authority `@admin`→`null`(가시성/접근 분리) + it(운영 권한 부여→200·제거→403·super 우회·escalation 0·위임 경계 불변). `@RequireSuper` 불변. → `/next`
