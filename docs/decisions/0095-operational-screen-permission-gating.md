# 0095 — 운영 화면 권한 게이팅 (@RequireAdmin 폐기 · @RequirePermission 엔드포인트별 키)

> 상태: 구현 완료(2026-06-14) · 날짜: 2026-06-14 · 스펙: [2026-06-14 권한 시스템 일반화](../specs/2026-06-14-permission-generalization-can-and-delegation.md) §3.3
> 기반: [0064 플래그 단락·@토큰](0064-account-flag-full-authority-and-menu-tokens.md)·[0065 권한 키·CRUD 가드](0065-crud-permission-keys-and-guard.md)·[0073 메뉴 단위 권한](0073-menu-scoped-permission-model.md)·[0092 우회 super 전용화](0092-super-only-bypass-and-lazy-permission-provisioning.md)
> **계약 변경(§8.3): `@RequirePermission` 은 L1 내부 서버 메커니즘 — exports 맵·시드 헬퍼·web 표면·메타 타입·HTTP 형상 불변. 인증 묶음(0052~) 합류, 추가 L2 통보 항목 없음.**

## 맥락

운영 화면(계정 관리·역할 관리) 컨트롤러는 `@RequireAdmin`(클래스 전체) 로 막혀 있었다 — `is_admin` 플래그가 곧 화면 접근 결정이었다. 0092 가 admin 우회를 제거해 admin 을 "플래그 달린 일반 사용자"로 좁히면서, 화면 접근 결정도 **플래그가 아니라 권한 키**여야 일관된다. 일반 계정도 운영 화면 권한(`{base}:{action}`)을 받으면 진입하고, 그 안에서 보유분만 부여(위임 경계)하는 것이 목표다.

현황 확인(코드):
- `@RequireAdmin` 사용처는 컨트롤러 2개뿐 — `AdminController`(`/admin`)·`MenuAuthorityController`(`/admin/menus`). `@RequireSuper`(`SuperController`)는 별개.
- `AuthorizationGuard.assertAccountFlag` 가 `REQUIRE_ADMIN_KEY` 를 `principal.isAdmin` 으로 검사(super 무관).
- 운영 화면 base: 두 화면은 `/admin/...` resource_url 이라 `menuPermissionBase = menu.name` = `accounts`·`roles`(시드 `name:'accounts'`/`'roles'`).
- `isSuper`·`isAdmin` 은 독립 플래그 — 순수 super(isAdmin=false)는 현재 `@RequireAdmin` 에 막혀 `/admin` 진입 불가.
- grid resource_url(`/admin/accounts/grid`·`/admin/roles/grid`)은 화면 authority `['@admin']`(역할 게이트)도 동시 적용 — 이중 게이트.

## 결정

### 1. `@RequirePermission(base, action)` 도입 — 분기 0·재사용만

라우트 메타 마킹 데코레이터를 추가한다(`account-flags.decorator.ts` 동거):

```
REQUIRE_PERMISSION_KEY = 'mf:requirePermission'
RequirePermission(base, action) → SetMetadata(KEY, { base, action })
```

`AuthorizationGuard` 가 `getAllAndOverride([handler, class])` 로 읽어 `crudPermissionKey(base, action)`(키 포맷 단일 출처 재사용) 키를 만들고 `hasPermission(grants, key, principal)` 로 판정한다. **새 가드 0·새 판정 경로 0** — 기존 `grants.ts`/`crud-permission.ts` 재사용(§3.5).

- **super 단락** = `hasPermission` 내장(우회 불변·부트스트랩 시작점). 순수 super 가 `/admin` 진입 가능해지는 것은 의도된 귀결 — super 가 도메인 첫 운영 권한을 부여하는 시작점.
- **admin 단락 없음** = 보유 grant 로만(0092 정합).
- **always-enforce(opt-in 아님)** — 운영 라우트는 고정 집합이라 키가 없으면 비-super 는 403(기본값=잠금). `/data` 의 opt-in(정의 키만)은 미시드 레거시 엔티티 파리티용이라 성격이 달라 그대로 둔다.

### 2. 엔드포인트 → 키 매핑 (per-endpoint)

`AdminController` 는 base 혼재라 **메서드별**, `MenuAuthorityController` 는 균일이라 **클래스 레벨** 데코레이터.

| 엔드포인트 | 키 |
|---|---|
| `GET /admin/accounts`·`accounts/grid`·`accounts/:id/domain`·`accounts/:id/roles` | `accounts:read` |
| `POST /admin/accounts` | `accounts:create` |
| `PATCH /admin/accounts/:id` · `POST :id/password`·`:id/unlock`·`:id/roles` · `DELETE :id/roles/:roleId` | `accounts:update` |
| `GET /admin/roles`·`roles/grid`·`roles/:id/accounts`·`roles/:id/permissions` | `roles:read` |
| `POST /admin/roles` | `roles:create` |
| `POST /admin/roles/:id/permissions` · `DELETE roles/:id/permissions/:key` | `roles:update` |
| `GET /admin/permissions`(카탈로그 read) | `roles:read` |
| `POST /admin/permissions`(카탈로그 생성) | `roles:update` |
| `MenuAuthorityController POST/DELETE :id/authority` | `roles:update`(클래스 레벨) |

근거:
- **`permissions` 카탈로그·`menu authority` 토글 → base `roles`**: 전부 역할 권한 모달 안에서만 쓰여, roles 화면 권한을 받은 사람이 모달을 온전히 쓸 수 있어야 한다. 별도 `permissions` base 를 두면 그 base 를 부여할 화면이 없어 모달이 깨진다.
- **`assignRole` → `accounts:update`**: 계정 화면의 "역할 설정" 동작. **위임 경계(`permissionsBeyondGrants`)는 유스케이스 안에 그대로** — 키 게이트와 별개 계층(0094 불변).

### 3. `@RequireAdmin` 폐기 · `is_admin` 의미 축소

- `RequireAdmin` 데코레이터·`REQUIRE_ADMIN_KEY`·`assertAccountFlag` 의 admin 분기 **제거**(super 분기 유지).
- `@admin` 토큰(`ADMIN_AUTHORITY`·버튼/메뉴 가시성)·`is_admin` 플래그(`can('admin')` 식별·도메인 운영자 표식)는 **유지** — admin = 플래그 달린 일반 사용자의 귀결.
- `@RequireSuper`(super 영역=도메인 관리·레벨 변경·도메인 배정) **불변**.

### 4. 화면 authority 가시성·접근 분리

운영 화면 데이터 접근 결정 = **엔드포인트 권한 키**(이 결정). `menus.authority` 는 **사이드바 가시성 전용**으로 의미를 좁힌다. grid resource_url 의 이중 게이트(authority `@admin`)가 권한 받은 일반 계정을 막지 않도록, 데모 시드에서 두 운영 화면 `authority: ['@admin']` → **`null`**(가시성 열고, 접근은 엔드포인트 권한이 결정). 이는 demo(apps/demo) 시드 변경이며, 권한 게이트가 데이터 접근의 단일 결정점이 되게 한다. 가시성 누수(권한 없는데 메뉴 보임)는 "can('read') ≠ 메뉴 가시성" 분리(스펙 §7 risk)대로 별개 — permission 기반 메뉴 필터는 후속.

## 기각

- **컨트롤러 분리(AccountAdminController/RoleAdminController)로 클래스 레벨 단일 base**: 구조 churn(§3.9 — 리팩토링·기능 변경 분리). 메서드별 데코레이터가 "엔드포인트별 게이팅" 요구에 정확히 맞고 명시적.
- **opt-in(정의 키만 강제)**: 미시드 시 운영 라우트가 인증만으로 열려 보안 위험. 운영 라우트는 고정 집합이라 always-enforce 가 옳고 super 가 부트스트랩.
- **`@RequireAdmin` 유지 + 권한 키 병행(이중)**: 플래그가 여전히 접근을 결정해 "일반 계정 진입" 목표 위반. 플래그를 접근 결정에서 완전히 뺀다.
- **authority 도 permission 토큰화(`@perm:accounts:read`)**: 가시성/접근 두 축을 한 메타에 섞음. 접근은 엔드포인트 키, 가시성은 authority(역할)로 분리 유지가 단순.

## 영향 / 소비측 이전 (L2)

- `@RequirePermission` 은 L1 내부 서버 메커니즘 — 공개 계약 표면(exports 맵·시드 헬퍼 5종·web 컴포넌트·필드타입 레지스트리·메타 타입·HTTP 형상) **불변**.
- 운영 화면 접근이 `is_admin` 플래그 → 권한 키로 바뀌므로, 소비측은 운영 권한(`{accounts|roles}:{action}`)을 역할에 부여해야 운영자가 진입한다(admin 도 동일 — 0092/0094 의 admin 실권한 부여와 같은 흐름). 미발송 인증 묶음(0052~) 합류.
- 운영 화면을 권한 받은 일반 계정에 열려면 그 화면 `menus.authority` 를 `@admin` 에서 풀어 둔다(가시성 정책은 소비측 선택).

## 검증

死메타 0 it:
- 운영 화면 권한(`roles:read` 등) 부여 → 진입 200·제거 → 403.
- super 우회 → 200(키 없이도).
- admin(비-super) 보유분 초과 키 `grantPermissionToRole`/`assignRole` → 403(0094 escalation 0 불변).
- 위임 경계(`permissionsBeyondGrants`)·super 우회 불변 회귀.

데모 시각(§5.2): 일반 계정에 `roles` CRUD 부여 → 역할 관리 진입·모달 동작. 권한 빼면 403. super 전체.
