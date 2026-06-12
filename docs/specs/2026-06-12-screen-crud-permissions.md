# 2026-06-12 — 화면·버튼 CRUD 권한 매트릭스

> 코드 0 설계(스펙) · 관련 ADR: [0065 권한 키·CRUD 가드](../decisions/0065-crud-permission-keys-and-guard.md)·[0066 권한 매트릭스 UI](../decisions/0066-permission-matrix-ui.md)
> 기반: [0053 RBAC 4계층](../decisions/0053-rbac-four-layers.md)·[0060 위임 경계](../decisions/0060-delegation-boundary.md)·[0064 플래그 단락·@토큰](../decisions/0064-account-flag-full-authority-and-menu-tokens.md)

## 0. 한 줄

엔티티(화면)마다 `자원:동작` 권한 4종(read/create/update/delete)을 두고, `/data/:entity` 의 **동작**을 그 권한으로 게이트한다(화면 가시성과 별개 계층). 빌더가 엔티티를 만들 때 4종을 자동 시드하고, admin 화면의 **좌/우 그리드 매트릭스**에서 역할별로 화면(CRUD)·버튼 권한을 켜고 끈다.

## 1. 맥락 — 무엇이 비었나

지금 권한 계층(0053·0064):

- ① **메뉴 가시성**(menus.authority·역할/@토큰) — *보이느냐*
- ② **화면 접근**(가드가 화면 authority 를 hasRole) — *그 화면 URL 에 닿을 수 있느냐*
- ④' **버튼 가시성**(buttons.auth·권한 키) — *버튼이 보이느냐*
- ④ **액션 실행**(ActionHandler.requiredPermission) — *액션이 실행되느냐*

빠진 것: **데이터 동작(CRUD) 자체의 권한**. 지금은 화면 authority(역할) 하나가 그 화면의 resource/save URL 전부를 가른다 — "읽기는 되지만 삭제는 안 됨" 같은 **동작별** 권한을 표현할 수 없다. B2B 운영에선 "이 역할은 조회만, 저 역할은 수정까지"가 필수다. 이 스펙이 그 **동작 계층(③' CRUD)** 을 메타 주도로 추가한다.

가시성 vs 동작은 **별개 계층**이다: 화면 authority 로 메뉴/화면이 보여도, CRUD 권한이 없으면 그 동작은 막힌다(서버 최종). 둘은 독립적으로 부여된다.

## 2. 권한 키 체계 — `자원:동작`

- 엔티티(화면) 한 곳당 권한 4종: `{entity}:read`·`{entity}:create`·`{entity}:update`·`{entity}:delete`.
- **명명 단일 출처**(순수·도메인): `crudPermissionKey(entity, action)` → `${entity}:${action}`·`crudPermissionKeys(entity): string[]`(4종). 가드·자동 시드·매트릭스 UI 가 전부 이 헬퍼만 쓴다(문자열 흩기 0·§3.5).
- `CRUD_ACTIONS = ['read','create','update','delete'] as const`(레지스트리·분기 0).
- 기존 권한 키(`rows:own`·`btn:secured`·액션 `it:run` 등)와 같은 `permissions` 테이블·같은 grants 캐시·같은 `hasPermission` 판정을 쓴다 — 새 저장소·새 판정 경로 0.

### 2.1 자동 시드(멱등) — 빌더 엔티티 생성 시

엔티티 정의가 새로 만들어질 때 4종을 `ensurePermission`(멱등·이미 있으면 무변경)으로 시드한다. **모듈 경계**: dynamic-entity 가 auth 를 import 하면 안 되므로(L1 경계), **확장 지점 포트**로 푼다 — `CrudPermissionProvisioner`(out-port, dynamic-entity 가 선택 주입). AuthModule 이 있으면 그 구현을 등록(`ensurePermission` x4 위임), 없으면 미등록=no-op(인증 미도입 호스트 파리티). StoragePortRegistry·RowScopeContributor 와 동형의 1-슬롯/옵셔널 확장 패턴.

- 이름 기반·멱등이라 재시드·엔티티 재생성 안전. 엔티티 개명 시 신규 키 시드(구 키는 고아 — 회수는 후속 GC 후보, YAGNI).

## 3. CRUD 가드 — 동작 게이트

### 3.1 라우트→동작 매핑(데이터 주도)

| 라우트 | 동작 | 요구 키 |
|---|---|---|
| `GET /data/:entity`·`/:entity/:id`·`/:entity/options/:col` | read | `{entity}:read` |
| `POST /data/:entity/bulk` body.created | create | `{entity}:create` |
| `POST /data/:entity/bulk` body.updated | update | `{entity}:update` |
| `POST /data/:entity/bulk` body.deleted | delete | `{entity}:delete` |
| `PUT /data/:entity/:id` | update | `{entity}:update` |
| `DELETE /data/:entity/:id` | delete | `{entity}:delete` |

bulk 는 한 트랜잭션에 created/updated/deleted 가 섞일 수 있으므로 **담긴 op 마다** 해당 권한을 요구한다(+update 분기). 빈 op 목록은 그 동작을 요구하지 않는다.

### 3.2 ★opt-in 게이팅(비파괴) — 실측 고정

가드는 `{entity}:{action}` 권한이 **정의돼 있을 때만**(permissions 테이블에 그 키가 존재) 강제한다. 미정의면 그 엔티티/동작은 **무가드**(레거시·인증 미도입·자동 시드 전 엔티티 전부 파리티). 자동 시드된 엔티티만 가드가 켜진다.

- 정의 키 집합은 grants 처럼 **테넌트별 캐시 read-through**(`Authorization.definedPermissionKeys()` 신설·쓰기 무효화 재사용)로 로드 — 요청마다 DB 조회 0.
- 판정: `defined.has(key) && !hasPermission(grants, key, principal)` → 403(§7.6 안내·무엇을 요청). `hasPermission` 의 **isSuper/admin 단락(0064)** 그대로 — super/admin 은 CRUD 권한 없이 통과.

### 3.3 가드 위치

전역 가드 한 개 추가(`CrudPermissionGuard`·AuthorizationGuard 뒤). AuthorizationGuard(화면 authority=가시성/접근)와 **별개 계층**으로 동작(동작 권한). 둘 다 `Authorization` 포트 하나로 판정(§3.5). AuthModule opt-in(미도입=가드 없음).

### 3.4 ★실측 스파이크 결과(2026-06-12·폐기됨)

설계 단계 throwaway 가드+it 로 다음을 **실측 후 고정**(추측 0):

- **opt-in 파리티**: CrudPermissionGuard 를 전역 등록한 채 전체 `test:it` → **200 전부 green(기존 200 파리티 불변)** — 정의 안 된 엔티티(`{entity}:read` 미시드)는 무가드라 기존 /data 경로가 안 깨진다. (스파이크 4 더해 204).
- **403**: 일반 역할이 `itcrud:read` 없이 GET → **403**.
- **부분 권한**: `itcrud:read` 부여 시 GET 200·`itcrud:create` 미부여 시 POST bulk(created) **403**(동작별 게이트 실증).
- **단락**: super 플래그는 CRUD 권한 없이 GET·POST **200**(0064 hasPermission 단락이 /data 에도 적용).

스파이크는 폐기(코드 0). 결과만 ADR 0065 §5 에 고정.

## 4. 버튼 권한 — 기존 재사용

버튼은 이미 `menu_buttons.auth`·`menu_detail_buttons.auth`(권한 키)로 가시성(④')과, 액션은 `requiredPermission`(④)으로 실행을 가른다(0053·0064). **새 메커니즘 0** — 매트릭스 UI 가 버튼 행에서 그 권한 키를 역할에 부여/회수할 뿐이다. CRUD 권한 키(`{entity}:create` 등)를 버튼 auth 로도 그대로 쓸 수 있다(예: 저장 버튼 auth=`{entity}:create`).

## 5. 매트릭스 UI — admin 화면 확장(좌/우 그리드)

도메인 관리(admin) 화면에 **권한 매트릭스** 구역을 더한다(0063 화면 확장):

- **왼쪽**: 역할 목록(선택). 계정은 역할 경유로만 권한을 받는다 — **직접 권한 부여 UI 는 안 만든다**(YAGNI·0053 모델: user→role→permission).
- **오른쪽(역할 선택 시)**:
  - **화면×CRUD 그리드**: 행=엔티티(화면)·열=C·R·U·D 체크박스. 체크=그 역할에 `{entity}:{action}` 부여, 해제=회수.
  - **버튼 그리드**: 행=버튼(menu_buttons.auth 가 있는 것)·체크=그 권한 키 부여/회수.
- 토글 = `role_permission` 부여/회수 — **위임 경계 내**(0060: 부여자가 가진 권한만·super 면제·admin 도 0064 §3 대로 가진 것만). 못 줄 권한은 비활성/숨김(편의)·서버가 최종 강제(403).
- 3상태(로딩·빈·에러)·낙관적 토글 실패 시 롤백+토스트(§7.5·§7.6).

데이터 소스: 역할 목록(`/admin/roles`)·권한 목록(`/admin/permissions`)·역할의 현재 권한(신설 `GET /admin/roles/:id/permissions` — 역할별 보유 키)·부여/회수(`POST·DELETE /admin/roles/:id/permissions`·0061 기존). 화면(엔티티) 목록은 entity_defs·menus 에서(어느 쪽이 화면 권위인지는 슬라이스에서 확정). 버튼은 화면 메타에서.

## 6. 계약 영향

- **신규(전부 비파괴 additive)**: `crudPermissionKey/Keys` 순수 헬퍼·`CrudPermissionProvisioner` 확장 포트·`Authorization.definedPermissionKeys()`·`CrudPermissionGuard`(opt-in 전역)·`GET /admin/roles/:id/permissions`. 자동 시드는 엔티티 생성에 4행 더할 뿐(기존 데이터 0 변경). CRUD 가드는 **opt-in**(정의된 엔티티만)이라 기존 /data 소비 0 변경(실측).
- **메타/스키마 변화 0**: permissions/role_permissions 테이블·시드 헬퍼 형상 불변(권한은 행 추가일 뿐). `/data` HTTP 형상 불변.
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0066)에 합류 — 켜는 순간 자동 시드된 엔티티에 CRUD 가드가 도는 방향(미시드 엔티티·미도입 호스트 영향 0). 도메인 중립.

## 7. 기능 × 테스트 매트릭스(구현 시)

| 기능 | 단위 | it |
|---|---|---|
| `crudPermissionKey/Keys` 명명 | ✅(순수) | — |
| 자동 시드 멱등(엔티티 생성→4행·재생성 무변) | — | ✅ provisioner |
| 라우트→동작 매핑(bulk op별) | ✅(순수 actionsFor) | — |
| opt-in 파리티(미정의=무가드) | — | ✅(기존 전체 + 미정의 엔티티 200) |
| 403(정의 키·미부여 역할) | — | ✅ |
| 부분 권한(read만 부여→GET 200·POST 403) | — | ✅ |
| isSuper/admin 단락 CRUD 통과 | — | ✅ |
| definedPermissionKeys 캐시·쓰기 무효화 | — | ✅ |
| 매트릭스 부여/회수=위임 경계 | — | ✅(0060 재사용) |
| `GET /admin/roles/:id/permissions` | — | ✅ |

## 8. 슬라이스(구현 — 게이트로 판정되는 최대 단위)

- **s1 백엔드(권한 키 + CRUD 가드 + 자동 시드)** — **구현 완료(2026-06-12)**: 순수 헬퍼·`CrudPermissionProvisioner` 포트(shared·PlatformModule 제공)+auth 구현(AuthModule 등록)+`saveEntities` created 훅(★등록 아닌 생성 경로 — 파리티)·`definedPermissionKeys()` 캐시(permkeys 키)·`CrudPermissionGuard`(APP_GUARD)·`GET /admin/roles/:id/permissions`. it 6: 자동시드 멱등·opt-in 파리티·403·부분권한·단락·역할 권한 조회. test 260·test:it 209(파리티 203 불변). (ADR 0065)
- **s2 web(권한 매트릭스 UI)** — **구현 완료(2026-06-12·화면 시각 검증 대기)**: 순수 모델 `crud-matrix.ts`(권한 키→화면×CRUD 격자/버튼 격자·데이터 소스=listPermissions 파생·신설 API 0)·도메인 관리 화면에 좌(역할)/우(화면×CRUD + 버튼) 그리드·낙관적 토글=grant/revoke(위임 경계 내·실패 롤백)·3상태·`canGrant=전권한||보유`. 데모 시드(`provisionForEntity('sample_report')`). web .mjs 52(+6)·demo:check green. (ADR 0066)

각 슬라이스는 완료 게이트(build·test·test:it 파리티·depcruise·dist[·demo:check·web .mjs])로 끊는다.
