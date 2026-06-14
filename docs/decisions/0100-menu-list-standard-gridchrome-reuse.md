# 0100 — 메뉴 관리 목록을 표준 GridChrome 으로 통일(트리 모드 재배선)

> 상태: 채택 · 날짜: 2026-06-14
> 관련: [ADR 0099](0099-grid-tree-mode-and-menu-builder-drilldown.md) list view 의 시각 정렬 후속

## 맥락

ADR 0099 의 메뉴 관리 목록(list view)은 트리 grid 를 **`Grid source="draft"`(맨 `DraftGrid`)** 로 그리고, 그 위에 자체 검색폼(`ListSearchForm`)·페이지 제목(H1+설명)·우상단 버튼을 손수 얹었다. 결과적으로 같은 사이트의 표준 데이터 화면(공통코드 관리 등 — `MasterDetail`→`GridChrome`)과 **시각이 달랐다**(사용자 시각 검증 피드백):

- 표준 화면은 **페이지 제목 0**(현재 위치는 탭바·브레드크럼) — 그리드가 콘텐츠 영역을 꽉 채운다. 메뉴 화면만 H1+설명이 있었다.
- 표준 그리드는 **한 카드**(`rounded-md border bg-card p-3 shadow-sm`) 안에 검색폼·표·페이저를 담고, 헤더에 정렬 화살표가 있으며, 버튼은 그리드 4분면 바(우상)에서 뜬다. 메뉴 목록은 카드 두 장(`rounded-lg`)·정렬 화살표 없음·페이저 없음·검색폼 별도 카드였다.

`GridChrome`(검색폼·정렬 헤더·리사이즈/재정렬·페이저·busy·4분면 버튼을 가진 공용 제어 표면)은 "데이터가 어디서 오는지 모른 채" `rows`/`total`/`query`/`setQuery` 주입만으로 동작한다(`MasterDetail` 의 자식 그리드가 클라이언트 쿼리로 이미 이렇게 쓴다). 단 **`treeConfig` 를 받지 못해** 트리 들여쓰기를 그릴 수 없었다 — 그래서 0099 가 표준 크롬을 건너뛰고 맨 `DraftGrid` 를 썼다(`DraftGrid` 는 `treeConfig` 를 지원).

## 결정

메뉴 목록을 **표준 `GridChrome` 경로로 재배선**해 일반 화면과 시각을 일치시킨다. 트리 동작(들여쓰기·expand/collapse·cell-action 버튼)은 0099 그대로 보존한다.

### A. `GridChrome` 에 `treeConfig` 통과(additive 공개 표면)

`GridChrome` 에 옵셔널 `treeConfig` prop 을 더해 그대로 `DraftGrid` 로 넘긴다. 미전달 시 기존 평면 동작 100% 보존(비파괴).

트리는 전체를 한 화면에 펼쳐야 계층이 보존되므로(페이지로 자르면 부모/자식이 끊겨 들여쓰기가 깨진다) **트리 모드에선 페이지 슬라이스를 하지 않는다** — 호출측이 전체 행을 넘기고, 푸터는 총 건수·단일 페이지(1/1)만 보인다. 페이지 크기 선택칸은 쪽나눔이 없어 **죽은 선택칸이 되므로 숨긴다**(`DataGridPagination.hidePageSize` — 내부 표면). 정렬·검색칸·총건수·우상 버튼은 표준 그대로 보인다.

### B. 메뉴 목록 = `MenuListGrid`(클라이언트 GridChrome 합성)

`MasterDetail` 의 자식 그리드와 같은 패턴: `ChromeQuery` 로컬 상태 + 받아 둔 행에 클라이언트 처리. 단 트리라서

- **검색** = 표준 `SearchFilters`(이름 텍스트 `like` · 상태 select). 필터링은 계층을 보존하도록 `treeSearchKeep`(매치+조상)으로 수행한다(`applyClientGridQuery` 의 평면 필터가 아니라 — 조상이 빠지면 들여쓰기 맥락이 끊기므로).
- **정렬** = 헤더 화살표로 평면 행을 정렬 → `buildTree` 가 같은 부모의 자식들 사이에서만 그 순서를 보존하므로 **형제 순서에만 영향**(계층 불변).
- **페이지 슬라이스 없음**(A) — 전체를 한 화면에.

### C. 페이지 제목 제거 + 버튼을 그리드 우상 바로

- list view 의 H1(`messages.builder.title`)·설명(`subtitle`)을 제거한다(표준 화면 동형 — 위치는 탭바·브레드크럼). `messages.builder.title` 은 페이지 `metadata` 가 계속 쓴다.
- [메뉴 추가]는 메타가 아닌 **코드 정의 버튼**(`action='menu-add'`)으로 `GridChrome` 의 `buttons`(우상 분면)에 얹고, 실제 동작(새 메뉴 drill-down 진입)은 `registerButtonHandler` + 모듈 listener 로 마운트 인스턴스가 위임한다(cell-action `menu-edit`/`menu-delete` 와 동형). 메타 [캐시 초기화](`cache-clear`·top-right)와 같은 바에서 뜬다.

### 기각한 대안

- **(기각) `GridChrome` 크롬을 menu-builder 에 복제**: 정렬 헤더·리사이즈·재정렬·페이저 로직을 베껴야 함 → 단일 출처 위배(§3.5). `treeConfig` 통과(additive) 한 줄이 훨씬 작다.
- **(기각) 트리도 페이지 슬라이스**: 부모/자식이 페이지 경계에서 끊겨 들여쓰기가 깨진다. 트리=전체 표시가 유일하게 옳다.
- **(기각) 페이지 크기 선택칸 노출 유지**: 쪽나눔이 없어 눌러도 안 먹는 死선택칸 → 완료 게이트 위반. 숨겨 총건수만 남긴다.

## 계약 영향 (§8.3)

- **`@metaframe/web` 데이터 그리드 `GridChrome` `treeConfig` prop = additive 공개 표면**(③). 미전달 시 평면 동작 100% 보존 → 비파괴. (0099 가 `DraftGrid`·`Grid` 에 더한 `treeConfig` 와 같은 형상을 `GridChrome` 까지 끌어올린 것.)
- **`MenuBuilder` 공개 컴포넌트**(③): props 시그니처 불변(내부 UX·룩만 변경).
- `DataGridPagination.hidePageSize` = 내부 컴포넌트 옵션(계약 밖).
- 메타 스키마·HTTP 변경 0. 전부 비파괴 additive → 미발송 묶음(0052~0100)에 합류.

## 死메타 0 / 회귀 0

- 트리 토글·들여쓰기·검색(treeSearchKeep)·정렬 형제 순서는 실제로 작동해야 한다 — `lib/grid/tree.ts` 순수 함수 단위 테스트(web .mjs)가 못박는다.
- 페이지 크기 선택칸은 트리에서 숨겨 死선택칸을 만들지 않는다(A).
- 목록 컬럼은 메타가 아니라 코드 정의(`LIST_COLUMNS`)라 헤더 리사이즈·재정렬은 화면 안에서만 유효하고 영속하지 않는다(`persistColumnRank` 무동작·재조회 시 초기화) — 표준 그리드의 로컬 리사이즈와 같은 휘발성.
- 화면 실동작(룩 일치·트리 토글·검색·정렬·버튼)은 .mjs/tsc/next build 가 못 잡으므로 **사용자 시각 검증**으로 확인한다(§5.2).
