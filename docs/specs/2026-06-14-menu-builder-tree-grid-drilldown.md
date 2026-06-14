# 2026-06-14 · 메뉴 관리 화면 재설계 — 들여쓰기 트리 grid + drill-down 전체화면 편집

> 설계·코드 0. 관련 ADR: [0099](../decisions/0099-grid-tree-mode-and-menu-builder-drilldown.md).
> 기준: ANYWARE WCS 메뉴 관리 두 화면(목록 트리 grid · 행 [컬럼 셋업]→전체화면 상세). 그 형상을 따른다.

## 1. 목적

메뉴 빌더를 ANYWARE WCS식 2단계 UX로 재설계한다: (1) 메뉴 목록을 **전체폭 들여쓰기 트리 grid**(가장 왼쪽 컬럼 +/− 토글)로, (2) 행 [컬럼 셋업] 클릭 시 메뉴 상세 편집을 **같은 라우트 내 전체화면**으로 전환(URL 불변·X 닫기). 그 전제로 **L1 Grid에 범용 트리 모드**를 신설한다(`parentId` 계층 데이터를 코드 0으로 트리 렌더 — 메뉴 외 재사용). 기존 메타 편집 기능은 회귀 0, UX만 바꾼다.

## 2. 범위

### 포함
1. **L1 Grid 트리 모드(범용·핵심 신규)**: 평면 rows + `parentIdField`로 계층 빌드·expand/collapse·들여쓰기 렌더. 데이터 주도·재사용. read displayMode.
2. **메뉴 목록 = 트리 grid**: 전체폭. 컬럼(ANYWARE 매핑)·상단 검색폼·우상 [메뉴 추가][캐시 초기화]·행 [컬럼 셋업][삭제].
3. **drill-down 전체화면**: 목록↔상세 React state 토글(URL 불변). 상세는 **기존 `MenuEditor` 6탭 그대로 재사용**. X/Escape 닫기.

### 제외 (YAGNI · §7.4)
- **편집(draft) 트리** — 셀 범위선택·복붙×접힌 행 상호작용은 복잡하고 지금 불필요. 트리 모드는 read displayMode만(메뉴 목록은 읽기+행 버튼).
- **메타 주도 트리 플래그**(menu_columns에 tree 컬럼 지정 메타) — 메뉴 빌더는 부트스트랩 도구라 코드로 `treeConfig`를 지정(불가피·§8.1 한계). 다른 화면이 트리를 메타로 켜는 건 후속 수요 시.
- **트리 행 드래그 재정렬로 parentId 변경** — rank/parent 변경은 상세 폼의 부모·순위 필드로(기존). 트리에서 끌어 옮기는 건 범위 밖.
- **full-content 레이아웃 모드 사용·URL 쿼리/라우트 분리** — ADR 0099 기각.

## 3. L1 적격성

- **트리 grid = 순수 L1 자산.** `parentId`를 가진 어떤 계층 데이터든 트리로 렌더 — 도메인 색 0. `@metaframe/web` 데이터 그리드 공개 표면.
- **메뉴 빌더 UX = L1 빌더 자산.** 메타 부트스트랩 도구라 자기 화면 정의만 메타로 못 구동(불가피 한계). 그 외는 L1 범용(트리 grid·cell-action 버튼·전체화면 전환) 재사용.

## 4. Part A — L1 Grid 트리 모드 (additive 공개 API)

### 4.1 순수 모듈 `lib/grid/tree.ts`

부수효과 없는 함수로 트리 로직을 클래스 밖에 둔다(§3.2·§3.14):

- `buildTree(rows, parentIdField)` → `{ row, depth, hasChildren }[]` — 기존 행 순서(rank 정렬 가정) 기준 DFS. 부모가 자식보다 앞에 오고 자식은 부모 바로 아래·`depth+1`.
- `visibleTreeRows(ordered, expandedIds)` → 접힌 노드의 모든 자손 제거.
- `treeSearchKeep(rows, parentIdField, matchFn)` → 매치 노드 + 그 조상 id 집합(검색 시 매치의 부모 체인을 보존해 들여쓰기 맥락 유지).

> `parentIdField` 값이 가리키는 부모가 현재 rows에 없으면 루트로 취급(부분 트리 안전). 순환 참조는 방문 집합으로 차단(무한루프 방지).

### 4.2 그리드 `treeConfig` prop (비파괴)

데이터 그리드 props에 옵셔널 추가:

```
treeConfig?: {
  parentIdField: string;       // 부모 식별 필드(예: 'parentId')
  treeColumnKey?: string;      // 토글·들여쓰기를 그릴 컬럼(미지정=첫 컬럼)
  defaultExpanded?: boolean;   // 초기 전부 펼침 여부(기본 true)
}
```

- 미전달 = 기존 평면 렌더 100% 보존(비파괴).
- 펼침 상태 `expandedIds`는 클라 state. 토글 시 `visibleTreeRows` 재계산.

### 4.3 렌더

- `treeColumnKey` 셀: 들여쓰기(`depth` 비례 left padding) + expand/collapse 토글(`hasChildren`인 행만 +/− chevron, 리프는 토글 자리만 비움). 토글 클릭 = `expandedIds` 갱신(셀 값 클릭과 분리).
- 그 외 컬럼: 평소대로. **cell-action 버튼 컬럼은 직교**(같은 행에 공존·트리 렌더는 `treeColumnKey` 한 컬럼만).
- read displayMode 전용 — 편집 셀 없음이라 토글이 셀 편집과 충돌하지 않음.

### 4.4 死메타 0

| 위험 | 강제 |
|---|---|
| 토글 칸만 있고 펼침 안 먹음 | `buildTree`/`visibleTreeRows` 단위 테스트 + 렌더 .mjs(토글 클릭 시 자손 행 수 변화) |
| 들여쓰기 안 그려짐 | 렌더 .mjs(depth별 left padding 단언) |
| 검색 시 매치 조상 누락 | `treeSearchKeep` 단위 테스트(매치+조상만 보존) |

## 5. Part B — 메뉴 빌더 drill-down UX (회귀 0)

### 5.1 뷰 토글 (URL 불변)

`menu-builder.tsx` 단일 클라 컴포넌트가 `mode: 'list' | 'edit'` state로 두 뷰를 토글. 좌우 동시 표시(`lg:grid-cols-[20rem_1fr]`) 폐기.

- `list`: 트리 grid(§5.2).
- `edit`: 콘텐츠 영역 전체화면 상세(§5.3). 기존 선택/신규 state(`selected`/`mode='new'`)를 흡수.
- 전환: [컬럼 셋업]·[메뉴 추가] → `edit`, X·Escape → `list`. 라우터 네비 0·레이아웃 모드 변경 0(셸·탭바 유지).

### 5.2 메뉴 목록 트리 grid (전체폭)

L1 Grid 트리 모드(source=`draft`·displayMode=`read`·`initialRows`=메뉴 평면 행·`treeConfig.parentIdField='parentId'`·`treeColumnKey='label'`). 데이터는 기존 `fetchMenuTree()`(MenuNode[]) → 평면화해 주입(기존 `flatten` 재사용).

**컬럼(ANYWARE 매핑)**:

| 컬럼 | 필드 | 표현 |
|---|---|---|
| 메뉴 | label | ★트리 컬럼(토글·들여쓰기·한글 라벨) |
| 메뉴명칭 | name | 영문 키 |
| 아이콘 | icon | lucide 키(또는 아이콘 미리보기) |
| Routing | path | 경로 |
| 컴포넌트 | template | 'grid' 등(내장 코드값) |
| 정렬순서 | rank | 숫자 |
| 숨김 | visible | '사용/숨김' 배지(display 필드타입) |
| 작업 | id | [컬럼 셋업]·[삭제] cell-action 버튼 |

- **작업 컬럼 = cell-action 버튼 컬럼 재사용**(`lib/grid/cell-actions.ts`·`gridFormat='action:label'`·역할/계정 화면 패턴). 셀 값=메뉴 id. [컬럼 셋업]→해당 id로 `edit` 진입, [삭제]→기존 삭제 흐름(2단계 확인).
- **상단 검색폼**: 메뉴이름(contains)·상태(사용/숨김 select) + [리셋][조회]. menu-builder는 인메모리 MenuNode[]라 **클라 필터**(경량 폼·`treeSearchKeep`로 매치+조상 표시). 기존 GridChrome 검색폼(nuqs/RSC server 주도)과 별개.
- **우상단 버튼**: [메뉴 추가](→빈 상세 `edit`·기존 `startNew`) · [캐시 초기화](기존 캐시 초기화 액션).

### 5.3 drill-down 전체화면 상세

**기존 `MenuEditor`를 그대로 재사용**(새 폼 0·자리만 전체화면). 상위 탭(메뉴/컬럼/검색/그리드/버튼/상세)·`MenuForm` 필드(부모·이름·순위·메뉴타입·라우팅·경로·리소스URL·저장URL·idField·페이지크기·고정컬럼수·아이콘·숨김 등)·[동기화][캐시초기화][저장][삭제]·탭 전환 미저장 가드 전부 동일.

- 좌상단 X(닫기) → `list` 복귀. Escape 동일.
- 상세는 콘텐츠 영역을 채운다(셸·탭바 유지 = 그 화면의 "전체화면"). ANYWARE의 같은 라우트 내 전환과 동형.

### 5.4 탭바·keep-alive·새로고침·뒤로가기 정합

| 시나리오 | 동작 | 정합 |
|---|---|---|
| 목록→[컬럼 셋업]→상세 | `mode='edit'`·URL 불변 | ✅ 탭(`/settings/menus`) 1개 불변 |
| X/Escape 닫기 | `mode='list'` | ✅ |
| 탭 전환 후 복귀 | `fullPath`(/settings/menus) 복원 → remount → `list` 기본 | ✅ |
| 새로고침(F5) | URL 그대로 → remount → `list`(detail state는 URL 미보존이라 소실) | ✅ "목록 복귀"가 자연스러움 |
| 브라우저 뒤로가기 | 이전 탭으로 이동(URL 변화 없는 toggle라 history 없음) | ⚠️ 상세→목록은 X/Escape로(수용) |

## 6. 메타/계약 (§8.3)

- **데이터 그리드 `treeConfig` prop = additive 공개 표면**(③). 미전달 시 평면 동작 보존 → 비파괴.
- **`MenuBuilder` 공개 컴포넌트**(③): props 시그니처 불변(내부 UX만). 호환 불가 아님 — 시각 회귀만 주의.
- 메타 스키마 0·HTTP 0(메뉴 CRUD 기존). `lib/grid/tree.ts`·`cell-actions` 재사용.
- 전부 비파괴 additive → 미발송 묶음(0052~0099) 합류. 라이브 L2 파괴 0.

## 7. 데이터

- 메뉴 행 타입 `Menu`/`MenuNode`(`lib/api.ts`) 그대로 — id·parentId·label·name·icon·path·template·rank·visible 등 트리·컬럼에 필요한 필드 이미 존재.
- 트리 grid 입력 = `fetchMenuTree()` → `flatten` → 평면 행(기존 함수 재사용).
- ORM·DB 변경 0.

## 8. 성공 기준 (테스트)

- **순수 단위(.mjs)**: `buildTree`(평면→depth)·`visibleTreeRows`(접힘 시 자손 숨김)·`treeSearchKeep`(매치+조상 보존)·순환/고아 parentId 안전.
- **렌더 .mjs**: 트리 컬럼 토글 클릭 → 보이는 행 수 변화·들여쓰기 depth 반영·작업 버튼 동작([컬럼 셋업]→edit·[삭제]→확인).
- **회귀**: 기존 빌더 메타 편집 흐름(에디터 6탭·저장·신규·삭제·동기화·캐시초기화) 결과물 동일(.mjs/시각).
- **게이트(§2)**: build·test·test:it·depcruise·dist·demo:check(next build) 전부 green.
- **시각 검증(사용자·§5.2)**: 트리 grid 펼침/접힘·들여쓰기 / 행 [컬럼 셋업]→전체화면 편집→저장→X 복귀 / [메뉴 추가]→빈 상세 / [삭제] / 검색폼 필터 / 캐시 초기화. (메뉴 행 create-only(I-46) — 구조 바뀌면 fresh seed 필요.)

## 9. 리스크 · 미결정

- **트리 grid를 source=`draft`·displayMode=`read`로 쓰는 정합**: read 모드에서 `initialRows` 주입·cell-action 버튼이 동작하는지 구현 s1에서 실측 확인(I-54 부류 read-그리드 회귀 주의 — `rowSelection` 미전달 가드 등).
- **클라 트리 검색 복잡도**: `treeSearchKeep` 순수 함수로 가둠. 매치 0이면 빈 상태 안내(§7.6).
- **새로고침 시 detail 소실 수용**: 상태 URL 미보존(설계 선택·ADR 0099). 필요해지면 sessionStorage 보존은 후속(지금 YAGNI).
- **死메타 경계**: 토글이 `treeColumnKey` 외 컬럼에 붙지 않게(단일 트리 컬럼). 편집 트리 미지원을 한계로 명시.

## 10. 다음 단계 (구현 슬라이스 — /next)

- **s1 (L1 트리 모드)**: `lib/grid/tree.ts` 순수 3함수 + 데이터 그리드 `treeConfig` 렌더(토글·들여쓰기·read) + 단위/렌더 .mjs. 비파괴 확인(treeConfig 없으면 평면).
- **s2 (메뉴 목록 트리 grid)**: menu-builder list view = 트리 grid 전환(컬럼 정의·작업 cell-action [컬럼셋업][삭제]·경량 검색폼·우상 [메뉴 추가][캐시 초기화]). 좌우 동시표시 폐기·`mode` state 도입.
- **s3 (drill-down 전체화면)**: `mode` 토글로 기존 `MenuEditor` 전체화면 재사용·X/Escape 닫기·정합. 기존 CRUD 회귀 0 확인.
- **s4 (데모 시각 검증)**: 사용자 — 펼침/접힘·drill-down 편집/저장/복귀·추가·삭제·검색(필요 시 fresh seed).
