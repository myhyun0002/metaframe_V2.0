# 0085 — 버튼 컬럼 필드타입 + 역할 관리 메타 grid 전환

> 상태: 채택 · 날짜: 2026-06-13 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md)
> 기반: [0084 계정 메타 화면·버튼 핸들러 확장점](0084-meta-account-screen-and-button-handler-extension.md)·[0082 권한 모달 독립 게이팅](0082-independent-crud-gating-permission-modal.md)

## 맥락

역할 관리(`/roles`)가 커스텀 Next 라우트로 구현돼 있었다. 사용자 확정: 역할 관리를 메타 grid 로 전환하고 **버튼 컬럼 필드타입을 신설**(행=역할·한 칼럼=버튼·클릭=담당 계정 선택 팝업)하며, 권한 모달(0082·s1)을 버튼 액션으로 연결한다.

실측: 필드타입 `display(value, ctx)` 는 셀 값 + DisplayCtx(mode/format/options)만 받고 **행/액션 디스패치를 받지 않는다**. 그리드 버튼 핸들러(`buttonHandlers`)는 셀이 아니라 4분면 버튼용이다.

## 결정

### 1. `button` 필드타입 (L1·표시 전용) — 셀 값=행 식별자, gridFormat=`action:label`

`display(value, ctx)` 가 받는 둘만으로 행 단위 버튼을 표현한다(레지스트리 contract 변경 0):
- **셀 값** = 행 식별자(예: 역할 id·컬럼을 idField 에 매핑).
- **`ctx.format`(gridFormat)** = `action:label`(첫 콜론으로 가름·라벨의 콜론 보존).
- 클릭 시 `dispatchCellAction(action, String(value))`. 동작 미등록이면 버튼을 비활성으로 그린다(死버튼 0·무엇을 붙여야 하는지 드러냄). `lock:'always'`(표시 전용).

### 2. 셀 액션 레지스트리 `cell-actions.ts` (L1·순수)

`registerCellAction(action, handler)`·`dispatchCellAction(action, value)`·`hasCellAction`·`parseButtonFormat` — `registerOptionSource`·`registerButtonHandler` 와 같은 등록형(분기 0·React 의존 0). 소비측이 부팅 시 핸들러를 register 한다. **그리드 버튼(`buttonHandlers`·4분면·ButtonContext)과 별개 축**: 셀 버튼은 행 식별자 1개를 받는다.

### 3. 역할 관리 = 메타 grid (커스텀 page 폐기)

- 메뉴 `roles` → `resourceUrl=/admin/roles/grid`(신규 grid-query 엔드포인트)·컬럼 역할/설명 + **버튼 컬럼**(key=id·`gridEditor='button'`·`gridFormat='role-accounts:담당 계정'`).
- 그리드 버튼: [역할 추가](top-right·`role-create`)·[권한 설정](bottom-right·`role-permissions`·선택 역할 대상).
- 커스텀 `roles/page.tsx` 폐기 → catch-all 엔진이 렌더. `role-permission-modal.tsx`(s1)는 `components/` 로 이동해 모달 호스트가 재사용.

### 4. 신규 백엔드 (역할 grid·담당 계정)

- `GET /admin/roles/grid`(grid-query·이름 검색·정렬·페이징) + `GET /admin/roles/:id/accounts`(그 역할 보유 계정·자기 도메인·super 제외). store 에 `userIdsByRole`(역할→사용자 id·테넌트 스코프) 추가.

### 5. 액션 배선 (데모)

- `registerCellAction('role-accounts', roleId → 담당 계정 팝업)` — 전체 계정 × 체크(보유=accountsOfRole)·토글=assign/revokeRole(낙관적·롤백).
- `registerButtonHandler('role-create', → 역할 생성 모달)`·`('role-permissions', ctx → 선택 역할의 권한 모달[0082])`. 모달 호스트 `RoleActionModals`(layout 마운트)가 이벤트 버스로 받아 렌더. canGrant 는 myAuthority(서버 최종 강제·편의).

## 기각

- **DisplayCtx 에 row 추가**: 버튼 컬럼 1개엔 셀 값(id)으로 충분 — contract 변경 회피(YAGNI). 다중 버튼 컬럼이 필요해지면 그때 추가.
- **셀 버튼을 buttonHandlers 로 재사용**: ButtonContext(grid/screen)는 셀 행 식별자 모델과 안 맞는다 — 별도 레지스트리가 정합.
- **권한 설정도 버튼 컬럼으로**: 사용자 명세("한 칼럼=담당 계정"·"권한 모달=버튼 액션")에 맞춰 담당 계정=버튼 컬럼·권한 설정=그리드 버튼(선택 역할). 일관 + contract 변경 0.

## 계약 영향

- **비파괴 additive**: `button` 필드타입(field-type 레지스트리)·`registerCellAction`/`dispatchCellAction`/`hasCellAction`/`parseButtonFormat`(`@metaframe/web/lib/grid/cell-actions`)·`accountsOfRole`(tenant-admin-client)·`GET /admin/roles/grid`·`/admin/roles/:id/accounts`(신규 HTTP)·`userIdsByRole`(store 포트). 기존 표면 불변.
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0085) 합류 — 도메인 중립·발송 사용자 지시 후.

## 검증

게이트: build·test 280·test:it 229·depcruise·dist·demo:check(/roles→catch-all·버튼 필드타입·셀액션 컴파일)·web .mjs 70 green. 순수: `parseButtonFormat`·`registerCellAction`/dispatch `.mjs`. it: 역할 grid·담당 계정(역할 보유 계정만·미보유 0). **死메타0**: 버튼 컬럼은 등록 액션 없으면 비활성. **데모 시각(§5.2)**: /roles 그리드·[담당 계정] 버튼 컬럼→팝업·[권한 설정]→권한 모달·[역할 추가] 모달.
