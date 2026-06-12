# 0073 — 메뉴 단위 권한 모델 (`/data` 엔티티 → 모든 메뉴)

> 상태: 채택(설계·코드 0) · 날짜: 2026-06-12 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md)
> 발전: [0070 역할 권한 모달(메뉴×CRUD)](0070-role-permission-modal-menu-crud.md)·[0066 권한 매트릭스 UI](0066-permission-matrix-ui.md)·기반 [0065 권한 키·CRUD 가드](0065-crud-permission-keys-and-guard.md)·[0064 플래그 단락·@토큰](0064-account-flag-full-authority-and-menu-tokens.md)·[0053 RBAC 4계층](0053-rbac-four-layers.md)

## 맥락

0070 권한 모달은 메뉴 트리에서 출발하되 CRUD 격자는 `entityOfMenu`(=`resourceUrl=/data/{entity}` 메뉴)만 행으로 냈다. 그래서 데이터 화면(sample_doc 류)만 보이고 **시스템 화면(메뉴 관리·공통코드·엔티티 빌더·계정/역할 관리 등)은 격자에 아예 안 나타난다**. 제품 요구는 **모든 메뉴 × CRUD** 다. 0065 의 `{entity}:{action}` 키 모델을 모든 메뉴로 확장해야 한다.

## 결정

### 1. 권한 키 base = 단일 환원점 (entityOfMenu 발전)

`menu-entity.ts` 의 `entityOfMenu` 를 보존하면서 단일 환원점을 둔다:

```
menuPermissionBase(menu): string | null
  = entityOfMenu(menu)                                  // 데이터 화면 → entity
    ?? (menu.menuType === 'SCREEN' ? menu.name : null)  // 시스템/커스텀 화면 → menu.name
    // 그룹(menuType 'MENU') → null
```

- **데이터 화면**은 base=entity → `{entity}:{action}` 로 0065 와 **완전히 동일**. **menuKey = `menu.name`**(시스템/커스텀 화면). read 는 base 를 쓰지 않는다(§3).

### 2. menuKey = `menu.name` (id·path 기각)

| 후보 | 고유 | 안정 | 판정 |
|---|---|---|---|
| `id`(UUID) | ✅ | ❌ fresh seed 마다 새 UUID → 권한 행 고아(§3.19) | 기각 |
| `path` | ✅ | △ 리라우팅 시 변경 | 기각 |
| `name` | ✅ `(domain_id,name)` unique | ✅ 시드 name 수렴 upsert·용어키 base·갱신 불변 | **채택** |

### 3. 0065/0070 관계 = 병행 (통일·대체 아님)

- 데이터 화면=entity 키(0065 가드가 `/data/:entity` URL→entity 로 강제·**메뉴 컨텍스트 없음**)·시스템/커스텀 화면=menu.name 키. 한 함수(`menuPermissionBase`)가 둘을 가르는 단일 환원점.
- **통일(전부 menu.name) 기각**: `CrudPermissionGuard` 는 `/data` 라우트에서 entity 만 안다(메뉴 모름). menu.name 으로 통일하면 가드가 entity→menu 역매핑을 해야 하고 다대일 메뉴→엔티티가 모호해진다 — 데이터 CUD 강제가 깨진다. 병행이 유일 정합.
- **대체 기각**: 기존 시드된 `{entity}:{action}` 행 재키잉 = 마이그레이션 + L2 파괴. 비파괴 우선(§8.3).

### 4. read = `menus.authority` (가시성 단일 출처) · CUD = role_permission

가시성 출처를 둘로 만들지 않는다(§3.5). 메뉴 가시성/화면 접근은 이미 `menus.authority`(역할/토큰 목록·0053 ①) 단일 출처다.

- **read(가시성) = authority 멤버십** — 모달 read 토글 = 그 메뉴 authority 배열에 역할명 추가/제거 → 기존 서버 메뉴 필터가 즉시 반영. 모든 SCREEN 메뉴에 적용.
  - **데이터 화면은 `{entity}:read` 동반** — 가시 데이터 화면은 GET /data 로 읽혀야 하므로 read 토글 시 entity:read 도 함께 부여/회수.
- **create/update/delete = `{base}:{action}` role_permission**:
  - 데이터 화면 → `{entity}:cud` + 기존 `CrudPermissionGuard`(/data) **실강제**(0065 불변).
  - 시스템/커스텀 화면 → `{menu.name}:cud` **부여 가능·실강제는 후속**(I-50·모달 "강제 예정" 배지).

### 5. 자동 시드 = 데이터만(불변) · 시스템 키는 lazy 정의

"자동 시드를 모든 메뉴 생성으로 확장"은 **재해석**한다:
- 데이터 엔티티 자동 시드(`saveEntities` created 훅·`provisionForEntity`)는 **불변**.
- 시스템 메뉴 CUD 키를 blanket 자동 시드하면 (a) 강제 안 되는 키가 死메타로 쌓이고 (b) 모든 메뉴 read 키를 정의하면 가시성 파리티가 깨진다. → **시스템 키는 lazy 정의**(0070 §3 — 첫 부여 시 `ensurePermission`). 모달 격자 행은 **권한 키가 아니라 메뉴 트리**에서 와서 미정의 키도 보인다.
- super/admin 단락(0064)·CRUD 가드 opt-in(0065) 불변.

### 6. 가시성 토글 HTTP (신규)

read=authority 토글에 메뉴 authority 변경 경로가 필요하다(현재 `GET /menus` 만):
- `POST /admin/menus/:id/authority`(역할명 추가)·`DELETE /admin/menus/:id/authority/:role`(제거) — `@RequireAdmin`·자기 도메인 메뉴만(타도메인 404)·@super/@admin 시스템 토큰은 토글 대상 아님·멱등·메뉴 트리 캐시 무효화 동반.

## 기각

- **read 를 새 `{menuKey}:read` 권한키로 강제**: 가시성 출처가 authority + read권한 둘로 갈려 §3.5 위반. authority 단일 토글이 더 단순하고 기존 필터를 재사용.
- **시스템 화면 CUD 즉시 강제**: 시스템 라우트(메뉴/역할/계정 CRUD 등)는 `@RequireAdmin/@RequireSuper`·authority 로 이미 게이트 — `{menu.name}:cud` 강제 가드를 지금 얹으면 라우트별 매핑이 광범위하고 파리티 위험. 이번 ADR=표시/부여/read, 시스템 CUD 실강제=후속(I-50).
- **blanket 자동 시드(모든 메뉴 키 선시드)**: 死메타 양산 + read 가시성 파리티 파괴.

## 계약 영향

- **비파괴 additive**: `menuPermissionBase`(순수 발전)·`POST·DELETE /admin/menus/:id/authority`(신규). 기존 `{entity}:{action}`·`CrudPermissionGuard`·`/admin/roles/:id/permissions`·시드 헬퍼 형상 불변. 0070 모달을 발전(대체)하나 같은 `crud-matrix.ts`·`entityOfMenu` 토대.
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0075) 합류 — 도메인 중립·발송 사용자 지시 후.

## 검증

순수: `menuPermissionBase`(데이터→entity·시스템→name·그룹→null) 단위. it: read 토글=authority 변화로 메뉴 노출/숨김·데이터 read 동반(GET /data 200)·시스템 CUD 부여 행 생성(가드 무영향)·authority 토글 타도메인 404·@admin 게이트·기존 crud 파리티. 데모 시각(§5.2): 모달에 모든 메뉴 격자·가시성/CUD 구역 구분·"강제 예정" 배지.

## 보강 (2026-06-13 — 시스템 화면 CUD 실강제·I-50 해소·버튼 action 서버 필터)

§4 표는 "시스템/커스텀 화면 CUD = 부여 가능·실강제 후속(I-50·강제 예정 배지)"로 두었으나, **이번 라운드에서 버튼 단위 메타로 실강제한다**(I-50 해소). "부여만 되고 안 먹힘"(死메타)을 만들지 않는다는 §2 死메타0 원칙에 맞춘 발전이다.

- **버튼 메타에 `permissionAction`(create|update|delete|null) 명시 선언**: 버튼이 수행하는 데이터 동작을 메타에 명시한다. **이름·동작 키(action)로 추론하지 않는다** — "저장" 버튼이 자동으로 수정 권한이 되지 않는다(오판 방지). null=권한 무관(항상 노출).
- **단일 환원점 `requiredButtonKey(button, menu)`**(auth 도메인 `menu-permission.ts`): 명시 `auth` 키 > `permissionAction` 환원(`{menuPermissionBase}:{action}`). 데이터 화면은 `{entity}:{action}`(0065 키와 동일), 시스템/커스텀은 `{menu.name}:{action}`. 그룹 메뉴는 환원 베이스 없어 항상 노출.
- **서버 필터로 강제(우회 불가)**: 기존 `ScreenMetaAuthorityInterceptor`(buttons.auth 필터)를 **action 기반으로 발전** — 마스터 버튼은 환원 키를, 상세 버튼은 명시 auth 키를 요구한다. 권한 없으면 화면 메타(GET /menus/screen) 응답에서 **버튼을 제거**(클라 숨김 아님). super/admin 단락 불변.
- **이중 강제**: 데이터 화면은 버튼 제거 + 기존 `CrudPermissionGuard`(/data) 둘 다. 시스템 화면은 버튼 제거 + 시스템 라우트의 @RequireAdmin/@RequireSuper·authority 게이트.
- **死메타0 증명**: 역할에서 `{base}:update` 회수 → 그 화면의 update 버튼이 서버 응답에서 사라짐(부여 즉시 grants 캐시 무효화로 재로그인 없이 반영). it 로 시스템·데이터 화면 모두 증명(`menu-permission.int-spec.ts`).
- **계약 영향(비파괴 additive)**: `MenuButton.permissionAction`(+`menu_buttons.permission_action` 컬럼)·`NewMenuButton.permissionAction?`(→ `ButtonSpec` 자동 확장)는 모두 옵셔널·기본 null. 기존 시드·버튼 응답 형상 불변(permissionAction 미설정 버튼은 종전대로 항상 노출).

→ **STATUS I-50 해결(2026-06-13)**. 모달의 "강제 예정" 배지는 시스템 화면에선 불필요해진다(s2 에서 실강제 반영).
