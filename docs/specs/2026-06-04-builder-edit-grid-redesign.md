# 빌더 편집 그리드 전환 — 5탭(메뉴 폼 + 마스터/파생 편집 그리드) + DataGrid 공용 셸

- 날짜: 2026-06-04
- 단계: 1단계(플랫폼) · ADR 0022 Phase 3 빌더 재설계
- 결정: [ADR 0025](../decisions/0025-builder-edit-grid-redesign.md) (이 문서는 그 결정의 구현 스펙)
- 성격: **프론트 전용**(전부 `web/`) · **백엔드 `src/` 변경 0** · **admin-api 변경 0**

## 1. 목적

메뉴 빌더(`/settings/menus`)의 셋업 탭을 "컬럼 1건당 폼"에서 **인라인 편집 그리드**로 전환한다. 한 화면의 컬럼 10~20개를 **한 그리드에 펴 놓고 셀로 채워** 메타 입력을 빠르게 한다. 표는 새로 만들지 않고 **읽기 전용 DataGrid 와 공용 셸을 공유**한다. ADR 0022 빌더 결정(메타 풀 CRUD·저장→화면 즉시 반영·백엔드 0)은 그대로, UX 표현만 교체한다.

## 2. 범위

### 포함
- 빌더 편집 패널을 **5탭**으로: 메뉴(폼·현행 유지) / 컬럼셋업(마스터 편집 그리드) / 조회셋업(파생) / 그리드셋업(파생) / 버튼셋업(편집 그리드).
- 공용 표 셸(`grid-shell.tsx`) 추출 + `DataGrid` 가 그 위로 리팩토링(동작 보존) + `EditGrid`(`edit-grid.tsx`) 신설.
- rank-0 규약: `columns.tsx` 2줄 `(rank ?? 0) > 0`.
- 탭별 일괄 저장(per-row POST/PATCH/DELETE + 용어 PUT N콜)·부분 실패 격리·`router.refresh()` 즉시 반영.
- 각 그리드 3상태(로딩/빈/에러)·키보드 셀 이동·인라인 검증.

### 제외 (이번 단계 안 함)
- 백엔드 `src/`·admin-api·데이터 모델·마이그레이션 변경.
- `설명`(description) 셀 — `menu_columns` 에 필드 없음(백엔드 0 제약).
- 편집 그리드의 서버 페이징·URL 동기화·검색폼·드래그 정렬(소규모 N·rank 셀 직접 편집으로 충분).
- 룩업(ref_*)·공통코드 select·master-detail — ADR 0022 Phase 4.
- 메뉴 탭 폼 변경(현행 유지).

## 3. 컴포넌트 구조 (전부 `web/`)

```
components/data-grid/
├── grid-shell.tsx     [신규] 순수 표 셸(스크롤·sticky 헤더·table-layout·width/align/truncate th·td) + 렌더 프롭
├── data-grid.tsx      [리팩토링] GridShell 사용(읽기 로직=nuqs·페이저·검색·액션·정렬·리사이즈는 그대로). 동작 불변
├── edit-grid.tsx      [신규] GridShell 사용(편집 로직=메모리 드래프트·dirty/new/deleted·추가/복제/삭제·일괄저장·셀 입력칸)
├── pagination.tsx     (불변)
└── search-filters.tsx (불변)

components/settings/
├── menu-builder.tsx   [수정] MenuEditor 를 5탭으로
├── menu-form.tsx      (불변·메뉴 탭)
├── form-kit.tsx       (유지·menu-form 이 사용)
├── column-setup.tsx   [재작성] 마스터/파생 편집 그리드 호스트(옛 폼 구현 삭제)
└── button-setup.tsx   [재작성] 버튼 편집 그리드(옛 폼 구현 삭제)

lib/
├── grid/columns.tsx   [2줄] rank-0 규약
├── admin-api.ts        (불변·재사용)
├── icons.ts            (불변·iconKeys 재사용)
└── messages.ts        [확장] 빌더 그리드 문구
```

> `column-setup.tsx`/`button-setup.tsx` 의 파일 위치·export 이름(`ColumnSetup`/`ButtonSetup`)은 유지하되 내부를 편집 그리드로 재작성(menu-builder 의 import 불변). 조회셋업·그리드셋업은 같은 컬럼 그리드를 모드로 분기하거나 얇은 래퍼로 둔다(구현 재량, §3.2 단순 우선).

## 4. GridShell — 공용 표 셸 (계약)

순수 표현 컴포넌트(상태 없음). 읽기/편집 양쪽이 공유하는 표 chrome 만 소유한다.

- **소유**: 스크롤 컨테이너(`min-h-0 flex-1 overflow-auto` 내부 스크롤·바깥 0)·sticky thead·`table-layout`(고정폭 존재 시 `fixed`)·컬럼별 `width`/`minWidth`·셀 정렬(left/center/right)·고정폭 셀 truncate+title.
- **입력(개념)**: `columns`(셸 디스크립터: `key·width·align`) · `rows` · `renderHeaderCell(col)` · `renderBodyCell(col, row, rowIndex)` 렌더 프롭 · 빈 본문 슬롯.
- **DataGrid(읽기)** 가 넘기는 것: 정렬 버튼+리사이즈 핸들이 든 헤더 셀 · `renderCell`(읽기 셀, 기존 `lib/grid/columns.tsx`). 리사이즈·정렬 로직은 DataGrid 가 보유(셸로 이동 안 함 → 회귀면 최소).
- **EditGrid(편집)** 가 넘기는 것: 평이한 헤더 라벨(+행 선택 체크박스 헤더) · 셀 입력칸 렌더러.
- **회귀(§3.9)**: DataGrid 의 결과 DOM·클래스·동작이 추출 전후 동일해야 한다(/brands·/demo·/overview 로 검증).

## 5. EditGrid — 편집 그리드 (계약)

클라이언트 상태 컴포넌트. URL/서버페이징/검색폼 없음.

### 5.1 입력 prop (개념)
- `columns`: 편집 컬럼 정의 배열 — `key·header·헤더툴팁(hint)·width·align·editor`(`text|number|select|checkbox`)·`options?`(select)·`readOnlyWhen?`(예: 기존 행의 `name`)·`validate?`.
- `rows`: 초기 행(서버 메타에서 매핑) — 각 행에 서버 `id`(신규는 없음).
- `allowAdd`/`allowDelete`/`allowDuplicate`: 마스터·버튼=true, 파생=false.
- `onSave(changes)`: 호출측이 분류된 변경(신규/변경/삭제)을 받아 admin-api N콜 수행.

### 5.2 내부 상태
- 드래프트 행 목록: 각 행 `{ clientId, serverId?, values, deleted?, _origin }`.
- dirty 판정: `values` ≠ `_origin`(기존 행) 또는 serverId 없음(신규).
- 추가: 빈 `values` 새 드래프트 append. 복제: 선택 행 `values` 복사(단 키 필드는 빈값). 삭제: 기존 행=`deleted=true`(저장 시 DELETE)·신규 행=즉시 제거.

### 5.3 셀 입력 위젯
| editor | 렌더 | 용도 |
|--------|------|------|
| text | `<input type=text>` | name·term·gridFormat·searchOper |
| number | `<input type=number>` | gridRank·searchRank·gridWidth·sortRank·rank |
| select | `<select>` | colType·variant·gridAlign·action·target·style·icon |
| checkbox | `<input type=checkbox>` | reverseSort |

입력 스타일은 `form-kit` 의 `controlClass` 토큰 재사용(§7.1). 잠금 셀(기존 행 `name`)은 `disabled`.

### 5.4 검증 (zod 패턴 재사용)
- 저장 클릭 시 dirty/신규 행을 일괄 검증: `name` 패턴 `^[A-Za-z][A-Za-z0-9_]*$` · **그리드 내 중복 금지**(같은 메뉴) · 용어/text 필수 · 숫자 칸 정수.
- 위반 셀에 §7.6 인라인 에러(빨강·무엇이 왜)·그 행은 저장 보류·유효 행은 진행.

### 5.5 키보드·접근성
- Tab/Shift-Tab 셀 입력 순회(네이티브)·각 입력 헤더를 `aria-label`·포커스 링 토큰·색만으로 정보 전달 금지.

## 6. 탭별 그리드 셀 명세

### 6.1 컬럼셋업(마스터) — `menu_columns` 전 행
| 셀 | editor | 비고 |
|----|--------|------|
| name | text | 키. **생성 후 잠금**(기존 행 disabled). 메뉴 내 unique·패턴 |
| 용어(term) | text | 표시 라벨 → `setTerm('label', name, term)` |
| colType | select | string·number·boolean·date·datetime |
| searchRank | number | 0=검색 제외 |
| gridRank | number | 0=그리드 제외 |
| gridWidth | number | 빈=auto |
- 행 정렬: `(gridRank ?? 0)` asc, 제외(0/null)는 뒤로, 동순위 name. 추가·복제·삭제(선택)·저장(POST/PATCH/DELETE).
- 신규 컬럼 gridRank 기본=현재 max+1(추가 즉시 그리드에 보이게, 3b 동작 계승).

### 6.2 조회셋업(파생) — `(searchRank ?? 0) > 0` 행, searchRank asc
| 셀 | editor | 비고 |
|----|--------|------|
| 컬럼(name) | text(잠금) | 어떤 컬럼인지(읽기) |
| searchRank | number | 0 으로 두면 다음 재조회 때 이 탭에서 빠짐(=검색 제외) |
| variant(검색위젯) | select | text·number·range·date·dateRange·boolean·select·multiSelect(Phase1 실렌더=text/number/date/boolean) |
| searchOper(연산자) | select/text | like·eq·gte·lte·between |
- PATCH 만(추가/삭제 없음). 저장 시 변경 행만 `updateColumn`.

### 6.3 그리드셋업(파생) — `(gridRank ?? 0) > 0` 행, gridRank asc
| 셀 | editor | 비고 |
|----|--------|------|
| 컬럼(name) | text(잠금) | 읽기 |
| gridRank | number | 0=그리드 제외(다음 재조회 때 빠짐) |
| gridWidth | number | 빈=auto |
| gridAlign | select | (기본)·left·center·right |
| gridFormat | text | 예: number |
| sortRank | number | 비움=기본 |
| reverseSort | checkbox | 기본 내림차순 |
- PATCH 만. 저장 시 변경 행만 `updateColumn`.

### 6.4 버튼셋업 — `menu_buttons` 전 행, rank asc
| 셀 | editor | 비고 |
|----|--------|------|
| name | text | 키·생성 후 잠금·메뉴 내 unique·패턴 |
| text(표시 라벨) | text | → `setTerm('button', name, text)` |
| action | select | **프론트 핸들러 등록(`hasHandler`) 종류만**(현재 export — 눌러도 안 되는 버튼 차단) |
| target | select | toolbar·row |
| style | select | primary·default·danger |
| icon | select | `iconKeys`(없음 포함) |
| rank | number | 정렬 순서 |
- 추가·삭제(선택)·저장(POST/PATCH/DELETE). 신규 rank 기본=max+1.

## 7. 저장 흐름 (백엔드·admin-api 변경 0)

```
[저장] → EditGrid 가 드래프트 분류
  신규 행            → createColumn / createButton          (POST)
  변경된 기존 행      → updateColumn / updateButton (name 제외) (PATCH)
  삭제 표시 기존 행   → deleteColumn / deleteButton           (DELETE)
  term/text 변경 행  → setTerm('label'|'button', name, value) (PUT /terminologies)
        ↓ (각 콜 독립 try/catch — 부분 실패 격리 §3.12)
  fetchScreenMeta(path) 재조회 + router.refresh()
        ↓
  /brands 등 그 화면에 즉시 반영 + 토스트(저장 N · 실패 M)
```

- 파생 탭(조회/그리드셋업): PATCH 만.
- 실패 행은 dirty 유지(재시도 가능)·성공 행은 정리. 된 것/안 된 것 구분 안내(§7.6).
- 캐시: 백엔드가 쓰기 시 `platform:screen:*`·`platform:menus:tree`·용어 캐시 무효화(ADR 0023 baked-in) — 프론트는 재조회만.

## 8. 3상태 · 빈/에러 문구 (`messages.builder`, §7.1 단일 출처)

| 상태 | 마스터(컬럼셋업) | 파생(조회/그리드셋업) | 버튼셋업 |
|------|----------------|---------------------|---------|
| 로딩 | `컬럼을 불러오는 중…` | 동일 | `버튼을 불러오는 중…` |
| 에러 | `컬럼을 불러오지 못했어요. 백엔드가 켜져 있는지 확인하고 다시 시도해 주세요.` + 재시도 | 동일 | 버튼판 |
| 빈 | `아직 컬럼이 없어요. ‘컬럼 추가’로 첫 컬럼을 만들어 보세요.` | 조회=`검색에 쓸 컬럼이 없어요. 컬럼셋업에서 ‘검색 순위’를 1 이상으로 정하면 여기 나와요.` / 그리드=`그리드에 보일 컬럼이 없어요. 컬럼셋업에서 ‘그리드 순위’를 1 이상으로 정하면 여기 나와요.` | `아직 버튼이 없어요. ‘버튼 추가’로 첫 버튼을 만들어 보세요.` |
| 탭 게이트 | (미저장)`먼저 메뉴를 저장해 주세요` / (그룹)`화면(SCREEN)에서만 설정해요` — 현행 `MetaGuide` 재사용 | 동일 | 동일 |

- 저장 토스트: `‘{label}’ 저장했어요` / 부분 실패 `{N}건 저장 · {M}건 실패` / 전체 실패 `저장하지 못했어요. 잠시 후 다시 시도해 주세요.`
- 검증 에러: 기존 `messages.builder.columns.errors`·`buttons.errors` 재사용(빈/패턴/중복/필수/정수). 파생 빈 문구·일괄저장 요약은 신규 추가.

## 9. 성공 기준 (실 브라우저 게이트 — 다음 `/next` 구현 시)

정적: web `tsc` 0 · `build` 성공(`/settings/menus` 산출).

실 브라우저(Playwright :3001, `gate-3c-builder.mjs`):
1. **읽기 회귀 0**: `/brands`(컬럼 4·정렬·검색·내보내기)·`/demo`(컬럼 12)·`/overview`(커스텀) 렌더·정렬·검색·페이징·리사이즈·page/console 에러 0 — 셸 추출 전후 동일.
2. **마스터 그리드**: `/brands` 컬럼셋업에 기존 4컬럼이 행으로 표시. 새 행 추가(name·term·colType·gridRank) → 저장 → `/brands` 헤더에 등장. 셀에서 term 수정·저장 → 헤더 즉시 변경. gridRank 0 으로 → 그리드에서 사라짐(검색 컬럼 유지 시 검색엔 남음). 행 선택 삭제 → `/brands` 헤더에서 사라짐. 복제 → 새 행(키 빈칸).
3. **파생 그리드**: 조회셋업에 `searchRank>0` 컬럼만 노출. variant/searchOper 셀 수정·저장 → `/brands` 검색 위젯 반영. 그리드셋업에서 gridWidth/gridAlign 수정 → 반영. 파생 탭에 추가/삭제 버튼 없음.
4. **rank-0**: gridRank 0 과 빈칸(null)이 동일하게 "제외"로 동작.
5. **버튼 그리드**: action 드롭다운=핸들러 등록분(export)만. 버튼 추가 → `/brands` 액션바 등장·클릭 동작.
6. **검증·부분 실패**: 빈/중복 name → 셀 인라인 에러·그 행 저장 보류, 유효 행은 저장됨(개수 검증). 
7. 게이트 후 `npm run seed:platform` 재시드로 `/brands` 정규 상태 원복.

## 10. 리스크

- **셸 추출 회귀**(가장 큼): DataGrid 의 width/truncate/fixed-layout/리사이즈가 섬세 → 추출을 동작 보존으로, /brands·/demo·/overview 로 먼저 검증(구현 순서 §11).
- **부분 실패 후 상태 정합**: 일부 행만 성공 → 재조회로 서버 진실에 동기화하고 실패 행만 dirty 유지. 멱등(같은 PATCH 재시도 안전).
- **마스터/파생 동시 편집 혼란**: 같은 행을 두 탭에서 봄 → 탭 전환 시 재조회로 최신화(드래프트 미저장 경고 고려).
- **N콜 다건**: 컬럼 20개 일괄 저장=최대 ~20 PATCH. 저빈도 관리 경로라 허용(§3.8 batch 는 도메인 데이터 대상; 메타 per-row 는 기존 계약 유지).

## 11. 단일 구현 계획 (한 번의 `/next` — 슬라이스 쪼개지 않음)

> 한 구현 안에서 **순서**로 안전성을 만든다(구조 변경 → 검증 → 기능 추가 → 재작성). 각 단계 끝에 회귀를 확인하며 진행.

1. **rank-0 규약**: `columns.tsx` 2줄 변경. → web `tsc`/`build`, `/brands`·`/demo` 컬럼 수 불변 확인.
2. **GridShell 추출(동작 보존)**: `grid-shell.tsx` 신설 → `DataGrid` 가 셸 사용하도록 리팩토링. **DOM/동작 불변**. → `/brands`·`/demo`·`/overview` 읽기 회귀 0 확인(정렬·검색·페이징·리사이즈·내보내기).
3. **EditGrid 신설**: `edit-grid.tsx`(셸 + 드래프트·dirty·추가/복제/삭제·셀 입력·검증·일괄저장 콜백). 단독 렌더 점검.
4. **메뉴빌더 5탭**: `menu-builder.tsx` MenuEditor 에 조회셋업·그리드셋업 탭 추가(메뉴/컬럼셋업/조회셋업/그리드셋업/버튼셋업). `messages` 탭 라벨·문구 확장.
5. **컬럼셋업 재작성**: `column-setup.tsx` 를 마스터 + 파생(조회/그리드) 편집 그리드로(옛 폼 구현 삭제). admin-api 재사용 저장 흐름·부분 실패 격리.
6. **버튼셋업 재작성**: `button-setup.tsx` 를 편집 그리드로(옛 폼 구현 삭제). action=`hasHandler` 필터 유지.
7. **죽은 코드 제거**: 옛 `ColumnForm`/`ButtonForm`/Section 등 제거. `form-kit` 은 유지(menu-form 사용).
8. **게이트**: 정적(tsc·build) → 실 브라우저 `gate-3c-builder.mjs`(§9 1~7) → 재시드 원복.
9. **문서 갱신**: PROGRESS 구현 항목 + OVERVIEW 상태/마지막 갱신.

## 12. 다음 단계
- ADR 0022 **Phase 4** — 룩업(ref_*)+공통코드 select+master-detail+셀 편집/저장 계약(도메인 행 쓰기 `save_url`). 편집 그리드가 그 토대(도메인 데이터 편집도 같은 셸 재사용).
- 백로그: 미저장 드래프트 탭 이탈 경고·name 변경 시 옛 용어 정리·리사이즈 폭 메타 영속·공통코드 레지스트리.
