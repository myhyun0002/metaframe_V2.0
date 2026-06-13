# 0087 — 역할 그리드 [권한 설정] 버튼 컬럼화 + DisplayCtx.rowId (다중 버튼 컬럼)

> 상태: 채택 · 날짜: 2026-06-13 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md)
> 개정: [0085 버튼 컬럼 필드타입 + 역할 관리 메타 grid §기각](0085-button-field-type-and-meta-role-screen.md)("권한 설정도 버튼 컬럼으로" 기각 → 채택)

## 맥락

0085 는 [담당 계정]만 행 버튼 컬럼으로 두고 [권한 설정]은 그리드 하단 버튼(선택 역할 대상)으로 남겼다 — 버튼 필드타입이 셀 값 = `row[column.name]` 이라 두 버튼 컬럼이 같은 식별자(역할 id)를 쓰려면 둘 다 `name:'id'` 가 되는데, `menu_columns` 는 `(menu_id, name)` 유일이라 불가능했기 때문이다. 0085 §기각은 "다중 버튼 컬럼이 필요해지면 DisplayCtx 에 row 추가"로 이 길을 예고했다.

사용자 요구: [권한 설정]도 [담당 계정]처럼 **행마다 버튼 컬럼**으로(두 버튼 나란히). 그래서 예고했던 확장을 지금 채택한다.

## 결정

### 1. `DisplayCtx.rowId` 추가 (L1 필드타입 레지스트리·additive)

표시 렌더 문맥에 `rowId?: string`(행 식별자=idField 값)을 더한다. 읽기 그리드(`draft-grid`)가 read 모드 셀을 그릴 때 `rowId: row.serverId`(= `row[idField]`)를 실어 준다. 버튼 필드타입은 이 값으로 행 동작 대상을 디스패치한다 — **컬럼이 데이터 필드에 묶이지 않으므로** 한 그리드에 버튼 컬럼을 여러 개 둘 수 있다(컬럼명만 서로 다르면 된다·`(menu_id,name)` 유일과 양립).

### 2. `button` 필드타입 — `ctx.rowId` 로 디스패치(셀 값은 폴백)

`dispatchCellAction(action, ctx.rowId ?? String(v))`. rowId 가 있으면(읽기 그리드) 행 식별자, 없으면(편집 그리드 등) 셀 값. 기존 동작(셀 값=idField 인 단일 버튼 컬럼)은 rowId=serverId=같은 값이라 회귀 0. `lock:'always'`·미등록 액션 비활성(死버튼 0) 불변.

### 3. 역할 그리드 = 버튼 컬럼 2개 (그리드 하단 [권한 설정] 폐기)

- roles 메뉴 컬럼: 역할·설명 + 버튼 컬럼 **2개** — `managedAccounts`(`role-accounts:담당 계정`)·`rolePermissions`(`role-permissions:권한 설정`). 컬럼명은 데이터 필드가 아니라 동작을 가리킨다(서로 다른 이름).
- 그리드 버튼은 [역할 추가](top-right)만 남긴다 — [권한 설정] 하단 버튼 폐기(행 버튼으로 일원화).
- `role-permissions` 를 그리드 버튼 핸들러 → **셀 액션**으로 옮긴다(`registerCellAction('role-permissions', roleId → 권한 모달)`). 셀 액션은 역할 id 만 싣고, `RolePermissionModal` 이 그 id 로 역할 정보를 받아 그린다(`roleId` prop·담당 계정 모달과 동형 — 이름은 역할 목록에서 해석).

## 기각

- **백엔드가 역할 id 를 두 번째 컬럼명으로 별칭 반환**: 그리드 행에 도메인 특화 중복 필드를 심는 꼴 — `rowId` 가 일반적이고 깨끗하다.
- **DisplayCtx 에 행 전체(row) 추가**: 버튼은 식별자 1개면 충분(YAGNI) — rowId 만 더한다(0085 예고의 최소 형태).

## 계약 영향

- **비파괴 additive**: `DisplayCtx.rowId`(옵셔널 신규 필드)·`button` 필드타입이 rowId 우선 디스패치(단일 버튼 컬럼 회귀 0). 기존 필드타입·`registerCellAction`/`dispatchCellAction`·시드 형상 불변.
- **데모 자산**: roles 컬럼/버튼 시드·`role-permission-modal.tsx`(role→roleId)·`role-actions.tsx`(셀 액션 전환)는 계약 표면 아님. 단 roles 메뉴 컬럼 변경은 fresh seed 필요(I-46).
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0087) 합류 — 도메인 중립·발송 사용자 지시 후.

## 검증

- 게이트: build·test 280·test:it 230·depcruise·dist·demo:check·web .mjs 70 green.
- **死메타0**: 두 버튼 컬럼 모두 등록 액션 없으면 비활성(버튼 필드타입 기존 동작)·등록 시 해당 모달 오픈.
- 데모 시각(§5.2): /roles 각 행에 [담당 계정]·[권한 설정] 두 버튼 → 각각 그 행 역할의 모달 오픈.
