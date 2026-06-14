# 0099 — L1 Grid 트리 모드(범용) + 메뉴 빌더 drill-down 전체화면 재설계

> 상태: 채택(설계·코드 0) · 날짜: 2026-06-14
> 관련 스펙: [2026-06-14-menu-builder-tree-grid-drilldown](../specs/2026-06-14-menu-builder-tree-grid-drilldown.md)
> 기준: 사용자가 ANYWARE WCS 메뉴 관리 두 화면(목록 트리 grid + 행 [컬럼 셋업] → 전체화면 상세 편집)을 기준으로 줌. 그 형상을 따른다.

## 맥락

메뉴 빌더(`packages/web/src/components/settings/menu-builder.tsx`)는 현재 **좌(메뉴 트리)+우(상세 폼) 동시 표시**다. 좌측 `TreeList`/`TreeRow`는 `parentId` 계층을 깊이 들여쓰기로 재귀 렌더하지만 **expand/collapse 토글이 없고**(전부 펼침), 그리드가 아니라 전용 리스트다. 우측 `MenuEditor`는 6탭(메뉴/컬럼/검색/그리드/버튼/상세)으로 메타를 편집한다.

ANYWARE WCS는 이를 두 단계로 나눈다: (1) 메뉴 목록 = 전체폭 **들여쓰기 트리 grid**(가장 왼쪽 컬럼에 +/− 토글), (2) 행 [컬럼 셋업] 클릭 → 메뉴 상세 편집이 **같은 라우트 내 전체화면**으로 전환(URL 불변·좌상단 X 닫기).

핵심 신규는 **L1 Grid에 트리 표현이 없다는 것**이다(실측). 데이터 그리드는 평면 rows 배열만 처리한다 — `GridRowEnvelope`(`lib/grid/types.ts`)에 `parentId`·`children`·`depth`·`expanded` 개념이 전혀 없고, 그리드 코드 전수에 트리/계층 키워드가 0이다. 반면 **셀 안 버튼 컬럼(cell-action)** 패턴은 이미 있다(`lib/grid/cell-actions.ts`·`gridFormat='action:label'`·역할/계정 화면 사용). `displayMode`는 `read`|`draft`, source는 `server`|`draft`.

탭바(ADR 0077)는 탭 키=pathname·`fullPath`에 쿼리 보존·keep-alive=상태 외부화(재마운트+URL/모듈 Map 복원). `full-content` 레이아웃 모드는 셸·탭바를 숨기고 localStorage에 영속된다. `MasterDetail`은 `activeRow` React state로 URL 불변 토글하는 선례다.

## 결정

### A. L1 Grid에 트리 모드를 범용 기능으로 추가한다 (additive · 핵심 신규)

데이터 그리드에 **데이터 주도 트리 렌더**를 더한다 — 메뉴 전용이 아니라 `parentId`를 가진 어떤 계층 데이터든 재사용 가능한 L1 자산으로.

- **순수 모듈 `lib/grid/tree.ts`**: `buildTree(rows, parentIdField)` — 평면 rows를 기존 행 순서(rank) 기준 DFS로 펼쳐 각 행에 `depth`를 부여한 정렬 리스트를 만든다. `visibleTreeRows(ordered, expandedIds)` — 접힌 노드의 자손을 숨긴다. `treeSearchKeep(rows, parentIdField, matchFn)` — 매치 노드 + 그 조상을 보존(트리 검색). 전부 부수효과 0·단위 테스트 대상.
- **`treeConfig` prop**(그리드 공개 표면 additive): `{ parentIdField: string; treeColumnKey?: string; defaultExpanded?: boolean }`. `treeColumnKey`는 토글·들여쓰기를 그릴 컬럼(미지정 시 첫 컬럼). 없으면 기존 평면 동작 그대로(비파괴).
- **렌더**: `treeColumnKey` 셀에 expand/collapse 토글(자식 있는 행만·없으면 자리만)+`depth` 비례 들여쓰기. 펼침 상태는 클라 state(`expandedIds`).
- **버튼 컬럼과 직교**: cell-action 버튼 컬럼은 기존 패턴 그대로 같은 행에 공존(트리 렌더는 `treeColumnKey` 한 컬럼만 건드림).
- **범위 = READ displayMode 우선**. 메뉴 목록은 읽기+행 버튼이고 편집은 drill-down에서 한다. 편집(draft) 트리(셀 범위선택·복붙×접힌 행 상호작용)는 **YAGNI 보류** — 지금 불필요하고 복잡도가 크다. 명시적 한계로 둔다.

### B. 메뉴 빌더를 "트리 grid 목록 + drill-down 전체화면 편집"으로 재설계한다 (UX만·회귀 0)

`menu-builder.tsx` 단일 클라 컴포넌트가 **`mode` state(list | edit)로 두 뷰를 토글**한다 — 좌우 동시 표시를 폐기한다.

- **list view**: 전체폭 트리 grid(L1 Grid 트리 모드·source=`draft`·displayMode=`read`·`initialRows`=메뉴 평면 행). 컬럼=메뉴(tree·label)·메뉴명칭(name)·아이콘(icon)·Routing(path)·컴포넌트(template)·정렬순서(rank)·숨김(visible 배지)·작업([컬럼 셋업][삭제] cell-action 버튼). 상단 경량 검색폼(메뉴이름·상태[사용/숨김] + [리셋][조회]·클라 필터). 우상단 [메뉴 추가][캐시 초기화].
- **detail view**: **기존 `MenuEditor`(6탭·`MenuForm` 등)를 그대로 재사용**(새 폼 0). 콘텐츠 영역 전체화면·좌상단 X. 기존 [동기화][캐시초기화][저장][삭제]·탭 전환 미저장 가드 전부 동일.
- **전환 = React state·URL 불변·라우터 네비 0·레이아웃 모드 변경 0**. 셸·탭바는 유지된다(콘텐츠 영역이 그 화면의 "전체화면"). [컬럼 셋업]/[메뉴 추가]→edit, X/Escape→list.

### 기각한 대안

- **(A 기각) menu-builder 자체 커스텀 트리 렌더(L1 Grid 미사용)**: 범용성 0·재사용 0. 사용자 지시("L1 Grid에 범용 트리 모드 추가가 핵심 신규")에 정면 위배.
- **(B 기각) `full-content` 레이아웃 모드로 전체화면**: `setLayout`이 localStorage에 영속 → detail 중 새로고침 시 레이아웃은 full-content로 복원되나 detail state는 URL에 없어 소실 → 셸 숨김+빈 목록의 부정합. 또 셸/탭바를 통째 숨기는 건 ANYWARE의 "같은 라우트 내 전환"보다 과하다.
- **(B 기각) URL 쿼리(`?edit=id`)로 detail 상태 보존**: 뒤로가기가 열고닫기를 히스토리에 남기고 새로고침 시 detail 자동 복원(과도) — ANYWARE의 URL 불변 전환과 불일치. 오버엔지니어링.
- **(B 기각) 라우트 분리(`/settings/menus/[id]`)**: 탭바가 새 탭을 만들고 keep-alive·복귀 흐름이 복잡해진다. ANYWARE 동형 아님.

## 근거

- 트리 grid를 L1 Grid에 두면 메뉴 외 계층 데이터(조직도·카테고리 등 L2)도 코드 0으로 트리 표현을 얻는다 — 프레임워크 자산의 정의(§0).
- in-content React state 토글은 `MasterDetail`의 `activeRow` 선례와 동형이고, 탭바·keep-alive·새로고침과 가장 적은 마찰로 정합한다(URL 불변 → 탭 1개 불변·새로고침=목록 복귀·뒤로가기=이전 탭). detail 상태는 일회성이라 소실돼도 "목록 복귀"가 자연스럽다.
- 메뉴 빌더는 **메타 부트스트랩 도구**라 자기 화면 정의를 메타로 구동할 수 없다(불가피한 한계). 그 외 조각(트리 grid·cell-action 버튼·전체화면 전환)은 전부 L1 범용 자산 재사용으로 커스텀을 최소화한다(§3.2·§8.2).

## 계약 영향 (§8.3)

- **`@metaframe/web` 데이터 그리드 `treeConfig` prop = additive 공개 표면**(③). `treeConfig` 미전달 시 기존 평면 동작 100% 보존 → 비파괴.
- **`MenuBuilder` 공개 컴포넌트**(③): props 시그니처 불변(내부 UX만 변경). 호환 불가 변경 아님 — 시각 회귀만 주의(기존 메타 편집 결과물 동일).
- 메타 스키마 변경 0·HTTP 변경 0(메뉴 CRUD 기존 경로 그대로). `lib/grid/tree.ts`·`cell-actions` 재사용.
- 전부 비파괴 additive → 미발송 인증·이식 묶음(0052~0099)에 합류. 라이브 L2 파괴 0.

## 死메타 0 / 회귀 0

- 트리 토글·들여쓰기는 실제로 작동해야 한다(설정 칸만 있고 펼침이 안 먹는 死메타 금지) — 순수 함수 단위 테스트 + 렌더 .mjs로 고정.
- 기존 빌더 메타 편집(메뉴/컬럼/검색/그리드/버튼 CRUD·동기화·캐시초기화·신규·삭제) 결과물은 동일(UX만 변경).
- `template`은 내장 코드값 `'grid'`만(I-58 死메타 재발 방지) — 메뉴 폼은 이미 내장 템플릿만 노출.
