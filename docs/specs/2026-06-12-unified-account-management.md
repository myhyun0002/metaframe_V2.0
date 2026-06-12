# 2026-06-12 — 통합 계정 관리 화면

> 코드 0 설계(스펙) · 관련 ADR: [0068 계정 권한레벨·escalation·super 전역 스코프](../decisions/0068-account-level-and-super-account-scope.md)·[0069 통합 계정 관리 화면(domain-admin 폐기)](../decisions/0069-unified-account-management-screen.md)·[0070 역할 권한 모달(메뉴×CRUD)](../decisions/0070-role-permission-modal-menu-crud.md)
> 기반: [0058~0064 B2B 멀티테넌트](2026-06-12-b2b-multitenant.md)·[0065·0066 CRUD 권한 매트릭스](2026-06-12-screen-crud-permissions.md)

## 0. 한 줄

별도였던 도메인 관리(domain-admin·0063)와 super 콘솔(super-console·0062)을 **하나의 "계정 관리" 화면**으로 합치고, 계정의 권한레벨(일반/admin/super)·계정↔역할 매핑·역할별 화면(메뉴)×CRUD 권한을 한 영역에서 운영한다. 빠진 백엔드(권한레벨 설정·super 전역 계정 스코프·escalation 가드·계정 운영)를 채운다.

## 1. 맥락 — 진단(실측)

이 작업은 코드 0에서 출발하지 않는다. B2B 멀티테넌트 아크(0058~0064)·CRUD 권한 매트릭스(0065·0066)가 이미 백엔드·web 으로 구현돼 있다. 운영 화면(L2 참고)의 계정/역할/권한 UX 를 본떠 **범용 통합 계정 관리 화면**으로 재편하는 것이 이 스펙의 목표다.

> **L1 도메인 중립**: 참고한 운영 화면은 L2 다. 차용하는 것은 UX 구조(좌 계정 그리드·우 도메인·권한 모달)뿐이다. L2 의 업무 도메인 개념(이메일·언어 같은 사용자 속성 포함)은 L1 코드·이름·시드·데모·문서에 0. 계정 그리드 컬럼은 L1 `users` 스키마(로그인ID·이름·권한레벨·상태)로만 환원한다. 메뉴 트리는 `menus` 메타에서 오는 범용 격자다.

### 1.1 I-46 진단 — 시드 공백 vs 코드 死메타 (기존 게이트 + 코드 정독으로 분리)

**#1 "계정 화면/버튼 권한이 안 먹는다" → 시드/검증 공백이지 死메타가 아니다.**

- `CrudPermissionGuard`(0065)는 정의된 엔티티의 `/data` 동작을 일반 역할에 **실제로 403** 한다 — `crud-permission.int-spec`(test:it 209 게이트)이 opt-in 파리티·일반역할 403·부분권한·super 단락을 실측. `menu_buttons.auth`·`menu_detail_buttons.auth` 서버 필터도 동작 — `auth-rbac.int-spec`(159 it)이 실측. **둘 다 死메타 아님.**
- 데모는 ① 데이터 그리드 엔티티를 일부러 시드하지 않고(빌더 생성 루프가 스모크 대상) ② 로그인 계정이 전원 플래그(admin/super/dadmin → `hasFullAuthority` 전권한 단락) ③ 일반 역할 사용자가 없다. → **권한이 먹는 장면을 데모에서 볼 시나리오 자체가 없었다.** "안 먹음"의 실체는 데모 시드 공백(검증 불능)이지, 권한 코드의 死메타가 아니다.
- 처방: 데모 시드에 일반 사용자 + 부분 CRUD 권한 역할 + 샘플 데이터 화면을 넣어 권한 효과를 시각 검증 가능케 한다(슬라이스4).

**#2 "super 가 도메인에 진입이 안 된다" → 빈 도메인 + super 전역 스코프 미구현이지, 전환 코드는 동작한다.**

- 활성 도메인 전환(`session.activeDomainId`)·테넌트 격리는 동작 — `super-active-domain.int-spec`(183 게이트)이 super 활성 A→A만/B 격리, 전환 후 B만/A 격리, 일반 전환 403 을 실측. `principal-binding.middleware`(47~50행)가 `isSuper && activeDomainId` 일 때만 활성 전환.
- 그러나 새로 만든 도메인(acme/globex)에는 메뉴·계정 메타가 0 이다(데모는 기본 도메인에만 시드). super 가 전환하면 사이드바·계정 목록이 비어 **"진입해도 빈 깡통"** = "진입 안 됨"으로 보인다.
- super 도 데이터는 활성 도메인 한 곳으로만 스코프된다(격리 단일 경로·우회 0). 따라서 **super 가 전 도메인 계정을 한 번에 보는 경로(cross-domain 목록)는 아직 없다** — 제품요구 #3 의 갭. `ManageDomainAccounts.listAccounts` 는 `store.findAllUsers()`(현재 테넌트 스코프)뿐.
- 처방: (a) super cross-domain 계정 목록 API(도메인 표시·필터·슬라이스1) (b) 데모에 도메인별 운영자/계정 시드(슬라이스4).

### 1.2 빠진 백엔드 (코드 정독으로 확정)

- `ManageDomainAccounts.createAccount` 는 plain 계정만(`loginId/name/password`), `updateAccount` 는 `name/status` 만 — **계정 권한레벨(is_super/is_admin) 설정 경로 부재.** `ensureUser` 입력에는 `isSuper?/isAdmin?` 가 이미 있다(시드/super 의 admin 지정에만 쓰임).
- super 전역(cross-domain) 계정 목록 부재.
- admin 목록에서 super 계정 숨김 부재(`findAllUsers` 가 전부 반환).
- 비밀번호 변경·잠금 해제(`failedLoginCount`/`lockedUntil` 리셋) 운영 경로 부재.

## 2. 확정 설계 (자결정 — 갈림길 전부 확정·근거·기각안)

### 2.1 권한레벨 모델 — 일반/admin/super (계정 플래그의 단일 표현)

`AccountLevel = 'normal' | 'admin' | 'super'` 를 `(isSuper, isAdmin)` 플래그의 **표현 계층**으로 둔다(순수 매핑·도메인):

| level | isSuper | isAdmin |
|---|---|---|
| normal | false | false |
| admin | false | true |
| super | true | (true) |

- `levelOf(account): AccountLevel`·`flagsForLevel(level): {isSuper, isAdmin}` 순수 헬퍼(단일 출처·분기 0). super 는 도메인 운영도 포함하므로 `isAdmin` 도 true 로 둔다(super ⊃ admin — `hasFullAuthority` 가 둘 중 하나라 효과 동일하나 표현 일관).
- **새 컬럼 0** — 기존 `users.is_super/is_admin` 그대로. level 은 와이어·UI 표현일 뿐.

### 2.2 권한레벨 설정 API + ★escalation 경계 (보안 핵심)

- **레벨 변경(플래그 승격/강등)은 super 전용**이다 — `POST /super/accounts/:id/level`(@RequireSuper). admin 은 레벨을 못 바꾼다.
  - 근거: 계정 플래그는 위임 가능한 *permission* 이 아니라 *접근 계층 토큰*(0064 단락)이다. admin 이 다른 계정을 admin/super 로 올릴 수 있으면 자기 권한 이상을 복제·상승시키는 escalation 이 된다. 0060 위임 경계가 permission 에만 적용되므로, 플래그 승격은 **super 독점**이 escalation 0 의 가장 단순·안전한 경로다.
  - **기각**: ⓐ admin 이 normal↔admin 토글 — admin 자기복제로 도메인 내 운영자 무한 증식·강등 분쟁. ⓑ admin 이 super 만 못 만들고 admin 은 가능 — "가진 것만 위임"의 플래그판이나, 플래그는 grants 에 없어 경계 판정이 별도 코드가 되고(복잡) 도메인 운영자 증식 위험은 그대로. **단일 규칙(super 독점)** 이 분기·위험 둘 다 최소.
- super 의 레벨 변경도 **활성 도메인 스코프 안**에서만(`assertAccountInDomain` — 타 도메인 계정 404). super 는 전역 목록에서 도메인을 골라 그 도메인으로 전환한 뒤 운영한다(전환=스코프 선택).
- ★자기 자신 강등 금지(`:id == principal.userId` 면 400) — super 가 실수로 자기 super 를 떼 잠기는 것 방지.
- **계정 생성 시 레벨**: `POST /admin/accounts` 는 normal 고정(admin 이 만드는 건 일반 계정). super 가 admin/super 를 만들려면 생성(normal) 후 레벨 변경 또는 기존 `/super/domain-admin`(도메인 운영자 부트스트랩) 사용.

### 2.3 super 전역 계정 스코프 + admin 목록 super 숨김

- **super 영역** `GET /super/accounts`(@RequireSuper·cross-domain) — 전 도메인 계정 + `domainId`·도메인명 동반. 선택적 `?domainId=` 필터. `AccountView` + `domainId`(super 응답 전용 `SuperAccountView`).
  - 구현: `AuthAccountStore` 에 cross-domain 조회 메서드(`findAllUsersAcrossDomains`) — domains 레지스트리는 cross-domain 이 정당(0061 `DomainRegistry` 동형). 계정 저장소는 테넌트 스코프가 기본이라, cross-domain 읽기는 명시적 별도 메서드로 격리(우발적 누수 차단).
- **admin 영역** `GET /admin/accounts` 는 **super 계정을 숨긴다**(`isSuper === true` 제외) — 도메인 운영자가 플랫폼 운영자를 보거나 건드리지 못하게. `toAccountView` 직전 필터.
  - admin 끼리는 보인다(같은 도메인 운영자). super 만 가린다.

### 2.4 계정 운영 — 비밀번호 변경·잠금 해제

- `POST /admin/accounts/:id/password`(@RequireAdmin·자기 도메인) — 비밀번호 리셋(정책 검사 후 해시·`ensureUser` 가 비번 안 덮으므로 별도 `resetPassword` 경로). super 도 활성 도메인에서 동일.
- 잠금 해제 = `updateAccount` 의 `status='active'` 와 별개로 `failedLoginCount=0`·`lockedUntil=null` 리셋 — `updateAccount` patch 에 `unlock?: true` 추가(저장소 `updateAccountProfile` 확장).
- 활성/비활성 = 기존 `status active|disabled`(0061) 그대로.

### 2.5 화면 통합 — domain-admin 폐기 · super-console 흡수

- 메뉴 1개 **"계정 관리"**(`account-admin`·authority `@admin`)로 통합. domain-admin·super-console 두 데모 라우트를 폐기하고 `(dashboard)/account-admin` 하나로 재편.
- 레이아웃(L2 UX 구조 차용):
  - **좌**: 계정 그리드 — 로그인ID·이름·권한레벨(배지)·상태(활성/잠금). 상단 검색(로그인ID/이름) + 권한레벨 필터(전체/일반/admin/super). 하단 운영 버튼(추가·활성/비활성·잠금해제·비번변경·역할 매핑·삭제는 YAGNI 보류).
  - **우(super)**: 도메인 목록(생성·전환·운영자 지정) — super-console 기능 흡수. admin 에겐 안 보임(현재 도메인 표시만).
  - **선택 계정**: 권한레벨 변경(super)·역할 매핑(부여/회수).
  - **역할 구역**: 역할 목록·생성. 역할 선택 → **권한 모달**(0070·메뉴×CRUD).
- TenantSwitcher(상단바 활성 도메인 전환·super 전용)는 유지(전역 셸 기능).
- 페이지는 `isSuper`/`isAdmin` 로 구역을 게이트(super 구역은 super 만). 메뉴 authority `@admin` 라 admin·super 진입, 일반은 사이드바에서 숨김 + 페이지 자체 403.

### 2.6 역할 권한 모달 — 메뉴 트리 × CRUD (0066 발전)

- 0066 매트릭스는 권한 키(`listPermissions`)에서 엔티티를 역파생했다. 이를 **`menus` 권위**로 바꾼다: 화면(메뉴) 트리를 좌측에, 선택 메뉴의 `resourceUrl → entity` 로 `{entity}:{action}` 4종(읽기/생성/수정/삭제)을 우측 격자로.
  - **메뉴↔리소스 환원 단일 출처**: 메뉴는 `resourceUrl`(`/data/{entity}`)로 엔티티를 가리킨다. `entityOfMenu(menu): string | null` 순수 헬퍼가 `resourceUrl` 에서 엔티티를 뽑는다 — "화면(메뉴) 단위 CRUD ↔ 0065 권한 키"의 단일 환원점. resourceUrl 없는 메뉴(커스텀/그룹)는 CRUD 행에서 제외(읽을 데이터가 없음).
  - 버튼 권한: 선택 메뉴의 `menu_buttons.auth`(있는 것)를 별도 격자로(0066 버튼 격자 발전).
- 모달 = 좌 메뉴 트리·우 격자(읽기/생성/수정/삭제 체크) + 확인/취소. 토글 = `role_permission` 부여/회수(위임 경계 0060 내·super/admin 면제·낙관적+롤백·3상태).
- 데이터 소스: 메뉴 트리(`GET /menus`)·역할 권한(`GET /admin/roles/:id/permissions`·0065)·부여/회수(`POST·DELETE /admin/roles/:id/permissions`·0061). 권한 키가 미정의면 첫 부여 시 `ensurePermission`(자동 시드와 동형·또는 CRUD provisioner 재사용).

## 3. 모듈/도메인 모델

- **순수(도메인/web lib)**: `AccountLevel`·`levelOf`·`flagsForLevel`(계정 레벨 매핑)·`entityOfMenu`(메뉴→엔티티 환원). 부수효과 0·단위 테스트.
- **백엔드 application**: `ManageDomainAccounts` 확장(super 숨김 필터·비번 리셋·잠금 해제)·super 영역 use case 확장(전역 목록·레벨 변경·escalation 가드). `AuthAccountStore` out-port 확장(cross-domain 조회·레벨 변경·비번 리셋·잠금 리셋).
- **백엔드 adapter**: `SuperController` +`GET /super/accounts`·`POST /super/accounts/:id/level`. `AdminController` +`POST /admin/accounts/:id/password`·`updateAccount` unlock. 저장소 메서드 추가.
- **web**: `tenant-admin-client` +함수(전역 목록·레벨 변경·비번 리셋·잠금)·통합 화면(`account-admin`)·권한 모달 컴포넌트·`account-level.ts`/`menu-entity.ts` 순수 모듈.

## 4. 메타/계약 영향 (§8.3)

- **전부 비파괴 additive**: 신규 HTTP(`/super/accounts`·`/super/accounts/:id/level`·`/admin/accounts/:id/password`)·`AuthAccountStore` 메서드 추가·`tenant-admin-client` 함수 추가·`SuperAccountView`(domainId 동반) 신규 타입. 기존 `/admin/accounts`·`/super/*`·`AccountView`·`/data` 형상 불변.
- **admin 목록 super 숨김은 응답 *축소*** — admin 이 보던 목록에서 super 계정이 빠진다. 의도된 보안 강화(escalation 차단)지만 동작 변경이라 it 기대값 갱신(파리티 명시). admin 이 super 를 보던 적이 없어야 정상이므로 라이브 영향 최소.
- **화면 폐기**: domain-admin·super-console 데모 라우트 → account-admin. 데모 라우트는 계약 표면 아님(apps/demo). 데모 시드 메뉴 변경(domain-admin/super-console → account-admin)도 계약 아님.
- **users 스키마 변경 0**(컬럼 추가 없음). 시드 헬퍼 형상 불변.
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0070)에 합류 — 도메인 중립·발송은 사용자 지시 후. admin 목록 super 숨김만 동작 변경(축소)이므로 이전 메모에 명시.

## 5. 기능 × 테스트 매트릭스

| 기능 | 단위 | it |
|---|---|---|
| `levelOf`/`flagsForLevel` 매핑 | ✅(순수) | — |
| `entityOfMenu` 환원(resourceUrl→entity·없으면 null) | ✅(순수) | — |
| 권한레벨 변경=super 전용 | — | ✅ admin 403·super 200·자기강등 400 |
| ★escalation 0: admin 이 레벨 못 올림 | — | ✅ admin POST level → 403 |
| super 전역 계정 목록(도메인 동반·필터) | — | ✅ cross-domain 행+domainId |
| admin 목록 super 숨김 | — | ✅ admin 목록에 super 계정 없음·admin 끼리 보임 |
| 비번 리셋(정책 검사·재로그인) | — | ✅ |
| 잠금 해제(failedLoginCount/lockedUntil 리셋) | — | ✅ 잠긴 계정 해제 후 로그인 |
| 레벨 변경 타 도메인 404 | — | ✅(스코프 격리) |
| 역할 권한 모달 메뉴→엔티티→키 부여/회수 | — | ✅(0060 위임 경계 재사용) |

## 6. 슬라이스 (게이트로 판정되는 최대 단위)

- **s1 백엔드(계정 운영 + 보안 가드)**: 순수 헬퍼(`AccountLevel`)·super 전역 목록·레벨 변경(super 전용·escalation·자기강등 금지·타도메인 404)·admin 목록 super 숨김·비번 리셋·잠금 해제 + 저장소 확장. 게이트 + 보안 it(escalation 0·스코프 격리·super 숨김·파리티).
- **s2 web(통합 계정 관리 화면)**: domain-admin·super-console 폐기 → `account-admin` 통합 화면(좌 계정 그리드+검색/필터·우 도메인(super)·권한레벨 선택·역할 매핑·운영 버튼). `account-level.ts` 순수. 코드 게이트·데모 시각 검증 사용자.
- **s3 web(역할 권한 모달)**: 메뉴 트리×CRUD + 버튼 모달(`menu-entity.ts` 순수·menus 권위·0066 발전). 코드 게이트·데모 시각 검증.
- **s4 데모 시드/리셋 정합(I-46)**: 일반 사용자·부분권한 역할·도메인별 운영자·샘플 데이터 화면 시드·account-admin 메뉴(domain-admin/super-console 폐기). WRITE-BACK 마무리.

각 슬라이스는 완료 게이트(build·test·test:it 파리티·depcruise·dist·demo:check·web .mjs)로 끊고 커밋·push.
