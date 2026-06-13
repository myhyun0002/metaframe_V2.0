# 0084 — 계정 관리 메타 master-detail 전환 + 클라 버튼 핸들러 확장점

> 상태: 채택 · 날짜: 2026-06-13 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md)
> 기반: [0083 계정 grid-query 엔드포인트](0083-account-grid-query-endpoints.md)·[0074 화면 분리](0074-account-role-screen-split-and-grid-reuse.md) · 발전: [0048 액션 프레임워크]

## 맥락

계정 관리(`/accounts`)가 커스텀 Next 라우트(page.tsx·GridChrome 직접 조립)로 구현돼 메뉴 메타의 컬럼셋업이 비어 있었다. 사용자 확정: **완전 메타화**(커스텀 page 폐기·메뉴 메타 master-detail 로 정의·액션=grid 버튼) + **계정→도메인 자식**(소속 도메인 1줄).

실측(엔진 전수): master-detail 엔진은 `grid` 템플릿이 `meta.details>0`이면 렌더하고 마스터=`resourceUrl` grid-query 서버 그리드·자식=`searchUrl` 의 `:id`. 그러나 그리드 버튼 핸들러(`buttonHandlers`)는 L1 const 이고 **클라이언트 확장점이 없으며**, 입력 필요한 동작(계정 추가·비번·역할)은 서버 액션(`ActionContext`=logic/input·요청 스코프 없음)으로 모달 입력을 못 받는다.

## 결정

### 1. 클라이언트 버튼 핸들러 확장점 `registerButtonHandler` (L1·additive)

`registerOptionSource` 와 같은 등록형 확장점을 `@metaframe/web/lib/grid/buttons` 에 신설한다:

```
registerButtonHandler(action, handler, ui?)  // buttonHandlers[action]=handler·ui 면 ACTION_UI[action]=ui
```

메타 버튼의 `action` 키가 등록 키면 그리드가 그 버튼을 그리고(`hasHandler`) 클릭 시 핸들러를 부른다(`ctx`=grid·screen + 버튼 메타). 선택 `ui` 로 노출/비활성/로딩을 데이터로 준다(분기 0). 소비측은 부팅 시 한 번 등록한다(`registerOptionSource` 와 동형). **`ButtonHandler`·`ActionUi` export**(타입 계약).

### 2. 계정 관리 = 메타 master-detail 화면 (커스텀 page 폐기)

데모 시드의 `accounts` 메뉴를 master-detail 로 정의(코드 0):
- **마스터**: `resourceUrl=/admin/accounts/grid`(0083)·컬럼 아이디/이름/권한레벨/상태/소속도메인·읽기 전용(gridSaveUrl 없음).
- **자식**: `searchUrl=/admin/accounts/:id/domain`(0083)·소속 도메인 1줄. 자식 응답은 `{items:[...]}`(master-detail 자식 계약 `fetchDetailRows` 가 items 키에서 읽음).
- **버튼(account-* 액션·6종)**: 계정 추가(좌상)·활성/비활성/잠금해제/비번/역할(우하).
- 커스텀 `apps/demo/web/app/(dashboard)/accounts/page.tsx` 폐기 → catch-all 엔진이 메타를 렌더한다.

### 3. 액션 = grid 버튼 (입력 없는 건 즉시·입력 필요한 건 모달)

데모가 `registerButtonHandler` 로 6종을 붙인다(프레임워크 수정 0):
- **활성/비활성/잠금해제**: 선택 계정에 바로 적용(`ctx.grid.activeRow.id` → admin API) 후 `ctx.screen.refresh()`. 행 미선택 시 비활성(`ui.disabled`).
- **추가/비번/역할**: 모듈 이벤트 버스로 모달 호스트(`AccountActionModals`·layout 마운트)에 열기 신호 → 모달 제출 시 API + `router.refresh()`. 명령형 핸들러가 React 모달을 띄우는 다리(L1 은 모달을 모름·데모 소유).

`ctx.grid.activeRow` 는 읽기 전용 그리드(writeContract 없음)에서도 채워진다(draft-grid) — 선택 계정 식별에 충분.

## 기각

- **액션을 서버 액션(ActionRegistry)으로**: `ActionContext` 에 요청 principal/tenant 가 없어 스코프된 계정 작업·모달 입력 불가. 클라 확장점이 정합.
- **L1 buttonHandlers 에 계정 핸들러 직접 추가**: 도메인 색(§8.1 위반). 범용 확장점 + 데모 등록이 정답.
- **마스터에 도메인 전환/생성 UI(super)**: 이번 라운드 범위 밖 — 자식은 "소속 도메인 표시"로 확정(사용자 #1). super 도메인 운영은 후속(별도 화면/버튼).

## 계약 영향

- **비파괴 additive**: `registerButtonHandler`·`ButtonHandler`·`ActionUi`(`@metaframe/web/lib/grid/buttons` export). 기존 `buttonHandlers`·`visibleButtons`·`toGridButtons` 불변. 데모 라우트·시드는 계약 표면 아님(apps/demo).
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0084) 합류 — 도메인 중립·발송 사용자 지시 후.

## 검증

게이트: build·test 280·test:it 227·depcruise·dist·demo:check(/accounts→catch-all·새 web 컴파일·클라/서버 경계) green. **死메타0**: 6 버튼 모두 핸들러 등록(미등록이면 `visibleButtons` 가 제거 — 동작 없는 버튼 0). **데모 시각(§5.2·s3 후 일괄)**: /accounts 가 좌 계정 그리드·우 소속 도메인으로 뜨고, 계정 선택→활성/비활성/잠금/비번/역할 버튼 동작·추가 모달.

## 후속(관찰)

- 마스터 그리드의 권한레벨·상태가 코드값(normal/active 등) 원문 표시 — 한국어 라벨화는 후속(코드그룹 code-combo 또는 표시 매핑). 기능은 정상.
