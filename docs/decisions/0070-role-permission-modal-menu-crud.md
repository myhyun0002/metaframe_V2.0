# 0070 — 역할 권한 모달: 메뉴 트리 × CRUD (0066 매트릭스 발전)

> 상태: 채택(설계·코드 0) · 스펙: [2026-06-12 통합 계정 관리](../specs/2026-06-12-unified-account-management.md) · 발전: [0066 권한 매트릭스 UI](0066-permission-matrix-ui.md) · 기반: [0065 권한 키·CRUD 가드](0065-crud-permission-keys-and-guard.md)

## 맥락

0066 매트릭스는 역할 권한을 `listPermissions`(권한 목록)에서 **역파생**해 화면×CRUD 격자를 그렸다 — 권한 키가 시드된 엔티티만 행으로 나온다(엔티티 권위). 운영자 관점에선 "어떤 **화면(메뉴)** 에 어떤 권한을 줄지"가 자연스럽다. L2 운영 화면의 "메뉴 권한 모달"(좌 메뉴 트리·우 읽기/생성/수정/삭제)이 정확히 그 형태다. STATUS 의 후속 후보("매트릭스 화면 행을 entity_defs/menus 권위로 확장")를 여기서 실행한다.

## 결정

### 1. 메뉴 권위 — 트리에서 출발

좌측에 `menus` 트리(GET /menus)를 두고, 선택한 메뉴의 `resourceUrl → entity` 로 `{entity}:{action}` 4종(읽기/생성/수정/삭제) 격자를 우측에 그린다. 권한 키를 역파생하던 0066 데이터 소스를 **메뉴 권위**로 바꾼다.

### 2. 메뉴↔리소스 환원 단일 출처

- `entityOfMenu(menu): string | null` 순수 헬퍼 — 메뉴의 `resourceUrl`(`/data/{entity}`)에서 엔티티를 뽑는다. "화면(메뉴) 단위 CRUD ↔ 0065 `{entity}:{action}` 권한 키"의 **유일 환원점**(문자열 흩기 0·§3.5).
- `resourceUrl` 없는 메뉴(커스텀 화면·그룹 노드)는 CRUD 격자에서 제외 — 읽고 쓸 데이터가 없다(死메타 방지).
- 버튼 권한: 선택 메뉴의 `menu_buttons.auth`(있는 것)를 별도 격자로(0066 버튼 격자 발전·화면 메타에서).

### 3. 모달 — 좌 트리 · 우 격자 · 확인/취소

- 역할 선택 → 모달(좌 메뉴 트리·우 선택 메뉴의 읽기/생성/수정/삭제 체크 + 버튼 격자) + 확인/취소.
- 토글 = `role_permission` 부여/회수 — **위임 경계(0060) 내**(부여자가 가진 권한만·super/admin 면제). 못 줄 권한은 비활성·서버 최종 강제(403). 낙관적 토글+실패 롤백·3상태(§7.5·§7.6).
- 권한 키가 미정의면 첫 부여 시 `ensurePermission`(자동 시드와 동형). CRUD 가드(0065)는 정의된 키만 강제하므로, 메뉴에 권한을 *부여하는 순간* 그 엔티티 CRUD 가 켜진다 — 모달이 곧 가드 활성 스위치.

### 4. crud-matrix.ts 재사용·발전

0066 의 `parseCrudKey`·`CRUD_MATRIX_ACTIONS` 는 그대로. `buildScreenMatrix`(권한 키→격자)는 메뉴 권위 모델(`menuCrudKeys(menu)`)로 보강 — 메뉴 트리가 행을 정하고, 권한 키 집합은 체크 상태만 결정.

## 계약 영향

비파괴 additive — 신규 순수 헬퍼(`entityOfMenu`)·web 모달 컴포넌트. 백엔드 API(`/menus`·`/admin/roles/:id/permissions`·부여/회수)는 기존 재사용(신설 0). `menus.resourceUrl`·`menu_buttons.auth` 는 기존 메타. 0066 격자를 **대체**(모달로 승격)하나 같은 `crud-matrix.ts` 토대.

## 검증

순수: `entityOfMenu`(resourceUrl→entity·없으면 null) 단위. web .mjs(crud-matrix 발전). 데모 시각 검증(§5.2) — 메뉴 트리 선택·CRUD 토글·버튼 격자·위임 경계 비활성·미정의 키 첫 부여로 가드 활성.

## 후속 — 클라/서버 경계 수정 (2026-06-12·I-48)

모달은 `'use client'` 컴포넌트라 메뉴 트리를 `lib/api` 의 `getMenuTree`(RSC 전용·`next/headers` 기반)로 받으면 안 된다. 클라 안전 `getMenuTreeClient()`(`tenant-admin-client.ts`·apiFetch 기반 GET /api/menus)를 신설해 트리를 받고, `MenuNode` 타입은 `import type` 으로만 재사용한다(런타임 0). 게이트는 `demo:check` 의 web 검증을 `next build` 로 올려 이 부류(클라가 서버 전용 모듈을 값으로 import)를 빌드 레벨에서 막는다.
