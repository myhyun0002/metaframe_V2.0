# 2026-06-12 — 계정·역할 화면 분리 + 메뉴 단위 권한 모델

> 코드 0 설계(스펙) · 관련 ADR: [0073 메뉴 단위 권한 모델](../decisions/0073-menu-scoped-permission-model.md)·[0074 계정·역할 화면 분리·서버 그리드 재사용](../decisions/0074-account-role-screen-split-and-grid-reuse.md)·[0075 L1 기본 DB명 중립화·데모 DB 통일(I-49)](../decisions/0075-neutral-default-db-name-and-demo-db-unification.md)
> 기반: [통합 계정 관리(0068·0069·0070)](2026-06-12-unified-account-management.md)·[CRUD 권한 매트릭스(0065·0066)](2026-06-12-screen-crud-permissions.md)·[B2B 멀티테넌트(0058~0064)](2026-06-12-b2b-multitenant.md)

## 0. 한 줄

직전 통합 계정 관리(0068~0071)는 게이트는 green 이었으나 **제품 요구(운영 화면 UX)를 못 맞췄다**: ① 계정+도메인+역할+권한을 한 화면에 세로로 다 쑤셔넣음 ② 계정 목록이 맨 `<table>`라 페이징 0 ③ 권한 모달이 `/data` 엔티티만 보여 시스템 화면이 안 나옴. 이 스펙은 화면을 **계정 관리 / 역할 관리 두 메뉴로 분리**하고, 계정·역할·도메인 목록에 **기존 서버 그리드(GridChrome)를 재사용**(검색·정렬·페이징·다중선택)하며, 권한 모델을 `/data` 엔티티에서 **모든 메뉴(menus 권위)로 확장**한다. 부수로 I-49(L1 도메인명 하드코딩·데모 DB 분리)를 정리한다.

## 1. 맥락 — 실측 진단

> **L1 도메인 중립(절대)**: 참고한 운영 화면(L2)에서 차용하는 것은 **레이아웃·상호작용 구조**뿐이다. L2 업무 도메인(입고/출고/재고/QC/센터/사이트 등)은 L1 코드·이름·시드·데모·문서에 **0**. 계정 그리드 컬럼은 L1 `users` 스키마(로그인ID·이름·권한레벨·상태)로만. 메뉴 트리·권한 격자는 `menus` 메타에서 오는 범용 격자다.

### 1.1 현 결함 3가지 (실측 확인)

1. **한 화면 과적**: `apps/demo/web/app/(dashboard)/account-admin/page.tsx`(806줄)에 계정 그리드·운영 패널·도메인 카드·역할 카드·권한 카드·권한 모달이 전부 한 페이지. 운영자가 계정 하나 운영하려면 같은 화면에서 스크롤로 헤맨다.
2. **맨 `<table>`·페이징 0**: 계정 목록은 순수 `<table>`(L314~364) — 클라 정렬·필터만 있고 **페이저 없음**. 계정이 늘면 무한 세로. 도메인·역할 목록도 동일.
3. **권한 모달이 `/data` 엔티티만**: 모달의 CRUD 격자는 `collectScreenMenus → entityOfMenu`(`menu-entity.ts`)로 `resourceUrl=/data/{entity}` 메뉴만 행으로 낸다. 시스템 화면(메뉴 관리·공통코드·엔티티 빌더·계정 관리 자신 등)은 `resourceUrl` 이 없어 **격자에 아예 안 나타난다**. 사용자는 **모든 메뉴 × CRUD** 를 원한다.

### 1.2 권한 모델 실측 (기존 계약)

- **권한 키** `{entity}:{action}` — `crud-permission.ts`(`crudPermissionKey/Keys/Name`·`CRUD_ACTIONS=[read,create,update,delete]`·`crudRequirementsFor`). 단일 출처.
- **메뉴→엔티티 환원** `entityOfMenu(menu)` — `menu-entity.ts`: `resourceUrl` 의 `/^\/data\/([^/?#]+)/` 매치 → entity, 없으면 null.
- **자동 시드** `CrudPermissionProvisioner`(shared 확장 포트)·`AuthCrudPermissionProvisioner` — 엔티티 *생성*(`ManageEntityDefs.saveEntities` created 훅)마다 4종 `ensurePermission`(멱등).
- **CRUD 가드** `CrudPermissionGuard` — `/data/:entity` URL 을 동작으로 환원(GET→read·PUT→update·DELETE→delete·POST bulk→op별)해 `{entity}:{action}` 강제. **★opt-in**: `definedPermissionKeys()`(테넌트 캐시)에 있는 키만 강제·미정의=무가드(파리티)·super/admin 단락(0064).
- **핵심 제약(실측)**: 가드는 HTTP `/data/:entity` 라우트에 걸려 **메뉴 컨텍스트가 없다** — entity 만 안다. 따라서 데이터 CUD 강제는 **entity 키로 묶일 수밖에 없고**, 메뉴 단위 키로 *통일*하면 가드가 깨진다(역매핑·다대일 메뉴→엔티티 모호). → **병행이 유일 정합**(§2.1).

### 1.3 메뉴 메타 실측 (menuKey 후보)

`menus` 테이블(`menu.orm-entity.ts`): `id`(uuid PK)·`name`(★`(domain_id,name)` unique·시드가 name 수렴 upsert·용어키 base)·`path`(`(domain_id,path)` unique·라우트)·`resource_url`(nullable)·`authority`(jsonb 역할/토큰 목록)·`menu_type`('MENU' 그룹|'SCREEN' 화면)·`parent_id`(트리). `MenuNode = Menu + children[]`, `GET /menus` 가 트리 반환(resourceUrl·authority·menuType 포함).

| 후보 | 고유 | 안정(시드/갱신) | 판정 |
|---|---|---|---|
| `id`(UUID) | ✅ 테넌트 내 | ❌ fresh seed 마다 **새 UUID**(§3.19 리셋 시 권한 행 고아) | 기각 |
| `path` | ✅ | △ 리라우팅 시 변경 | 기각 |
| `name` | ✅ `(domain_id,name)` | ✅ 시드 name 수렴 upsert·용어키 base·갱신 불변 | **채택** |

→ **menuKey = `menu.name`**.

## 2. 확정 설계

### 2.1 메뉴 단위 권한 모델 (ADR 0073)

**단일 환원점**(`menu-entity.ts` 의 `entityOfMenu` 를 발전):

```
menuPermissionBase(menu): string | null
  = entityOfMenu(menu)                                  // 데이터 화면 → entity (0065 키와 동일)
    ?? (menu.menuType === 'SCREEN' ? menu.name : null)  // 시스템/커스텀 화면 → menu.name
    // 그룹(menuType 'MENU') → null (읽고 쓸 화면 없음 → 격자 제외)
```

- **데이터 화면**은 base=entity 로 환원돼 기존 `{entity}:{action}` 와 **완전히 동일**(0065/0070 불변·파리티). **병행**(통일/대체 아님): 데이터=entity 키·시스템/커스텀=menu.name 키. 한 함수가 둘을 가르는 단일 환원점.
- **read 는 base 를 쓰지 않는다** — read=가시성=`menus.authority`(§2.2). CUD 만 `{base}:{action}`.
- **충돌 주의(시드 제약)**: 비데이터 SCREEN 메뉴 `name` 이 동적 엔티티명과 같으면 `{x}:{action}` 키가 겹친다(데이터 메뉴는 entity 로 환원되므로 데이터 메뉴↔엔티티는 의도된 공유). 드물지만 시드 시 메뉴명≠엔티티명 네이밍 규약으로 회피(런타임 분기 추가 0).

**강제 범위 (이번 라운드 vs 후속)** — 사용자 확정:

| 동작 | 적용 대상 | 메커니즘 | 이번 라운드 |
|---|---|---|---|
| **read = 가시성/접근** | 모든 SCREEN 메뉴 | `menus.authority` 멤버십(역할명 추가/제거) — **단일 출처**(기존 서버 메뉴 필터 재사용·0053 ①) | ✅ 실강제(부여 즉시 효과) |
| **데이터 read(GET /data)** | 데이터 화면 | read 토글 시 `{entity}:read` 동반 부여/회수(가시 데이터 화면은 읽혀야 함) | ✅ 기존 가드 |
| **데이터 CUD** | 데이터 화면 | `{entity}:create/update/delete` + 기존 `CrudPermissionGuard`(/data) | ✅ 불변(0065) |
| **시스템/커스텀 화면 CUD** | 비데이터 SCREEN | `{menu.name}:create/update/delete` 부여 가능 | ⚠️ **표시·부여만 / 실강제 후속**(I-50·모달에 "강제 예정" 표기) |

- **read=authority 단일 출처**(§3.5): 가시성 메커니즘은 `menus.authority` 하나. 모달 read 체크 = 그 메뉴의 authority 배열에 역할명 추가/제거 → 기존 서버측 메뉴 가시성 필터가 즉시 반영. (데이터 화면은 추가로 `{entity}:read` 동반.)
- **★blanket 자동 시드 안 함**: "자동 시드를 모든 메뉴 생성 시점으로 확장"은 **재해석**한다 — 모든 메뉴의 CUD 키를 미리 시드하면 (a) 강제 안 되는 시스템 키가 死메타로 쌓이고 (b) 데이터 키는 이미 `provisionForEntity` 가 시드한다. 따라서 **시스템 메뉴 키는 lazy 정의**(0070 §3 — 첫 부여 시 `ensurePermission`)로 둔다. 모달 격자 행은 **권한 키가 아니라 메뉴 트리**에서 온다(미정의 키도 행으로 보임). 데이터 엔티티 자동 시드(`saveEntities` created)는 **불변**.
- **super/admin 단락**(0064) 불변 — 플래그는 read·CUD·가시성 전부 통과.

### 2.2 역할 권한 모달 — 모든 메뉴 × (가시성 + CUD)

- **좌**: 전체 메뉴 트리(`GET /menus`·`getMenuTreeClient` — 클라 안전 경로, I-48). 그룹·화면 전부.
- **우**: 선택 노드 서브트리의 **모든 SCREEN 메뉴**(데이터·시스템·커스텀)를 행으로. 컬럼:
  - **가시성(읽기)** — authority 토글(모든 메뉴). 데이터 화면은 `{entity}:read` 동반.
  - **생성·수정·삭제** — `{base}:{action}` role_permission 토글. 데이터=강제(가드)·시스템=부여만(후속·"강제 예정" 배지).
- 토글 = 부여/회수(위임 경계 0060 내·super/admin 면제·낙관적+롤백·3상태 §7.5/§7.6).
- **데이터 소스**: 메뉴 트리(`/menus`)·역할 권한(`GET /admin/roles/:id/permissions`)·CUD 부여/회수(`POST·DELETE /admin/roles/:id/permissions`)·**가시성 부여/회수(신규 `POST·DELETE /admin/menus/:id/authority` — §2.5)**.

### 2.3 화면 분리 (ADR 0074) — account-admin 폐기 → 계정 관리 / 역할 관리

- **계정 관리**(`accounts`·path `/accounts`·`@admin`): 계정 그리드(검색·정렬·**페이징**·다중선택·하단 액션바[활성/비활성/잠금해제/비번변경]) + 선택 계정 역할 매핑(부여/회수) + **도메인 그리드(super 구역: 전환·운영자 지정)**. super 구역은 `isSuper` 게이트.
- **역할 관리**(`roles`·path `/roles`·`@admin`): 역할 그리드(이름·설명·수정자·수정일·페이징) + 행 [권한 설정] → 메뉴 권한 모달(§2.2) + 역할 생성.
- **역할↔사용자 매핑**은 계정 관리 화면(계정 선택→역할 부여)에 둔다(요구 #4 — "역할 화면 또는 계정 화면"). 역할→사용자 역방향 보기는 YAGNI(후속).
- 기존 `account-admin` 데모 라우트·메뉴 폐기(`cleanupRetiredScreens` + `RETIRED_MENU_PATHS` 에 `/account-admin` 추가). **fresh seed 필요(I-46)** — 메뉴 행 create-only라 DB 리셋 후 재시드.

### 2.4 서버 그리드 재사용 (ADR 0074) — 맨 table 금지(§3.5)

- **`GridChrome`(packages/web/components/data-grid/grid-chrome.tsx) 재사용**: rows/total/columns props 주입식이라 `resourceUrl` 비의존 — admin API(`/admin/accounts`·`/admin/roles`·`/super/accounts`·`/super/domains`) 결과를 **클라 쿼리(검색·정렬·페이징)** 로 슬라이스해 주입(master-detail 자식 그리드의 클라 쿼리 선례). 검색·정렬·페이저(`DataGridPagination` 1-N of N)·sticky·3상태·스크롤 보존을 그대로 얻는다(baseline §7.0 B).
  - read-only: `writeContract` 미주입(드래프트/편집 머신 비활성).
  - 클라 페이징은 목록이 도메인당 소규모라 충분(전수 로드 후 슬라이스). 대량 시 서버 페이징 전환은 후속.
- **다중선택(신규·additive)**: GridChrome 에 **옵셔널** `selection?: { selectedIds, onSelectionChange }` 추가 — 선두 체크박스 컬럼·헤더 전체선택. 계정 그리드의 하단 액션바(선택 기반 일괄 활성/비활성/잠금해제)가 소비. 미주입 그리드는 불변(비파괴). **@metaframe/web 공개 컴포넌트 계약 — additive**(§8.3).

### 2.5 빠진 백엔드 (메뉴 가시성 토글)

read=authority 토글에는 메뉴 authority 변경 HTTP 가 필요하다(현재 `GET /menus` 만 존재).
- 신규 `POST /admin/menus/:id/authority`(역할명 추가)·`DELETE /admin/menus/:id/authority/:role`(제거) — `@RequireAdmin`·자기 도메인 메뉴만(타도메인 404)·super/admin 토큰(@super/@admin)은 시스템 보존(역할 토글 대상 아님). 멱등(이미 있으면/없으면 no-op).
- 저장소: 메뉴 authority 배열 read-modify-write(동시성 — 단일 행 갱신·캐시 무효화). 메뉴 트리 Redis 캐시 무효화 동반.

### 2.6 I-49 — L1 DB명 중립화 + 데모 DB 통일 (ADR 0075)

- **L1 중립화(§8.1)**: `shared/persistence/data-source-options.ts:14` `DB_NAME ?? 'ecommerce_copilot'` → `DB_NAME ?? 'metaframe'`. `test/it-db-name.ts:5` base 동일 교체(`metaframe_test`). `buildDataSourceOptions` 는 공개 export(`index.ts:71`)라 **기본값 변경=동작 변경**(§8.3 계약·DB_NAME 미설정 시에만 영향) — ADR 에 이전 메모.
- **데모 DB 통일**: 동적 엔티티 store(`typeorm-dynamic-entity-store.ts:99`)가 `buildDataSourceOptions([])` 를 직접 호출해 메타(metaframe_demo)와 갈렸다. **L1 store 는 데모를 모른다**(중립) — 데모가 **`DB_NAME=metaframe_demo` 를 데모 실행/시드 컨텍스트에 설정**해 메타 DataSource·동적 store 가 같은 DB 를 보게 한다(코드 변경은 데모 .env/스크립트·L1 0). `demoDatabaseName()` 은 그대로(시드 CREATE DATABASE 단일 출처).

## 3. 모듈/도메인 모델

- **순수(web lib)**: `menuPermissionBase`(menu-entity.ts 발전·entityOfMenu 보존)·매트릭스 행 빌더(메뉴 트리×액션, crud-matrix.ts 발전). 단위 테스트.
- **web 컴포넌트**: 계정 관리 화면·역할 관리 화면(GridChrome 재사용+다중선택)·메뉴 권한 모달(모든 메뉴 격자·가시성+CUD). GridChrome `selection` 옵셔널 prop.
- **web 클라이언트**: `tenant-admin-client` +가시성 토글(`POST·DELETE /admin/menus/:id/authority`). 기존 함수 재사용(`listAccounts`·`listAllAccounts`·`listRoles`·`rolePermissions`·`grant/revokePermission`·`assign/revokeRole`·`setAccountLevel`·`reset/unlock` 전부 있음).
- **백엔드 application/adapter**: 메뉴 authority 토글 use case + 컨트롤러(`AdminController` 확장)·저장소 메서드.
- **L1 인프라**: `data-source-options` 기본 DB명 중립화.

## 4. 메타/계약 영향 (§8.3)

- **비파괴 additive**: `menuPermissionBase`(순수)·`POST·DELETE /admin/menus/:id/authority`(신규 HTTP)·`GridChrome.selection`(옵셔널 prop)·`tenant-admin-client` 가시성 함수. 기존 `/data` 형상·`{entity}:{action}` 가드·`/admin`·`/super`·`AccountView`·시드 헬퍼 형상 불변.
- **동작 변경(통보 대상)**: `buildDataSourceOptions` 기본 DB명 `ecommerce_copilot`→`metaframe`(DB_NAME 미설정 시) — L2 가 DB_NAME 명시하면 무영향. **L2 이전 메모: DB_NAME 미설정 환경은 새 DB(metaframe)를 보게 되니 명시 권장.**
- **화면 폐기**: `account-admin` 데모 라우트 → `accounts`+`roles`. 데모 라우트·데모 시드 메뉴는 계약 표면 아님(apps/demo).
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0075)에 합류 — 도메인 중립·발송은 사용자 지시 후. I-49 기본 DB명 변경만 동작 변경(이전 메모 명시).

## 5. 기능 × 테스트 매트릭스

| 기능 | 단위 | it |
|---|---|---|
| `menuPermissionBase`(데이터→entity·시스템→name·그룹→null) | ✅(순수) | — |
| 매트릭스 행=메뉴 트리(모든 SCREEN)·미정의 키도 행 | ✅(순수) | — |
| read 토글=authority 추가/제거(메뉴 가시성 변화) | — | ✅ 역할 추가 후 그 역할에 메뉴 노출·제거 후 숨김 |
| 데이터 화면 read=authority+`{entity}:read` 동반 | — | ✅ 가시+GET /data 200 |
| 데이터 CUD 강제 불변(0065 파리티) | — | ✅ 기존 crud it 파리티 |
| 시스템 화면 CUD 부여(미강제·표시) | — | ✅ 부여 행 생성·가드 무영향(I-50 후속 강제) |
| 메뉴 authority 토글 타도메인 404·@admin 게이트 | — | ✅ |
| GridChrome 다중선택(선택→액션바 일괄) | (web .mjs) | 데모 시각 |
| 계정/역할 그리드 페이징·검색·정렬 | (web .mjs) | 데모 시각 |
| I-49 기본 DB명 중립·데모 한 DB | — | ✅ 기존 it 파리티(DB명 무관) + 데모 시각(메뉴·/data 한 DB) |

## 6. 슬라이스 (게이트로 판정되는 최대 단위)

- **s1 백엔드(메뉴 가시성 토글 + I-49)**: `POST·DELETE /admin/menus/:id/authority`(@admin·타도메인 404·캐시 무효화·멱등) + 저장소 메서드 + `data-source-options` 기본 DB명 중립화. 게이트 + it(가시성 변화·404·파리티).
- **s2 web(권한 모델 + 모달 확장)**: `menuPermissionBase` 순수 발전·모달이 **모든 SCREEN 메뉴** 격자(가시성+CUD·데이터 강제/시스템 부여만+"강제 예정" 배지·read=authority 토글·데이터 read 동반). 코드 게이트·데모 시각.
- **s3 web(화면 분리 + 서버 그리드)**: `account-admin` 폐기 → `accounts`(계정 그리드 GridChrome+다중선택+액션바·역할 매핑·super 도메인 구역) + `roles`(역할 그리드+권한 설정 모달). GridChrome `selection` 옵셔널 prop. 코드 게이트·데모 시각.
- **s4 데모 시드/리셋 정합(I-46·I-49)**: 메뉴 시드(account-admin 폐기→accounts·roles)·`DB_NAME=metaframe_demo` 데모 컨텍스트·일반 사용자/부분권한 역할/도메인별 운영자 정합. WRITE-BACK 마무리.

각 슬라이스는 완료 게이트(build·test·test:it 파리티·depcruise·dist·demo:check·web .mjs)로 끊고 커밋·push.

## 7. 리스크 · 미결정

- **read=authority 단일 출처**: 가시성 메커니즘이 authority 하나로 유지돼 §3.5 정합. 단 모달이 두 데이터 모델(authority jsonb=가시성 / role_permission=CUD)을 토글 — UI 에서 "가시성"과 "CUD"를 시각적으로 구분(컬럼 구역 분리)해 혼동 방지.
- **시스템 화면 CUD 미강제(I-50)**: 부여 가능하나 강제 0 → 死메타 경계. **정직 처리**: 모달에 "강제 예정" 배지 + I-50 추적. 실강제(시스템 라우트별 동작 키 가드)는 후속 ADR. CLAUDE.md §2 死메타 금지의 "침묵하는 死메타"와 달리 가시적·추적됨.
- **메뉴 authority 가 role.name 참조**: 역할 리네임 시 authority 엔트리 정합 필요(드묾·후속 고려). 시드 메뉴 행 create-only(I-46)라 모달의 authority 편집은 재시드에 덮이지 않음(부작용 0).
- **화면 검증 한계(§5.2)**: 화면 분리·그리드·모달·페이징은 데모 시각 검증 필요(사용자 몫·fresh seed). 보고에 "데모 확인 여부" 명시.
