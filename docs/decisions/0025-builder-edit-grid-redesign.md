# ADR 0025 — 빌더 편집 그리드 전환 (폼 → 인라인 편집 그리드 + DataGrid 공용 셸 + rank-0 규약 + 마스터/파생 탭 모델)

- 상태: 채택됨 (구현 완료) — 단, **EditGrid 의 "셀=항상 input/select" 렌더는 [ADR 0027](0027-grid-cell-edit-model.md) 로 대체됨**(2026-06-04, 표시 셀+진입 편집). 나머지(셸 공유·5탭·rank-0·저장 흐름)는 유효.
- 날짜: 2026-06-04
- 관련: [0022 메타 주도 플랫폼 고도화(Phase 3 빌더 — 이 ADR 이 빌더 UX 를 재설계)](0022-metadata-driven-platform-enhancement.md), [0023 용어 레지스트리(라벨=용어 PUT)](0023-terminology-registry.md), [0024 커스텀 화면 파일경로 라우팅(빌더=손코딩 화면)](0024-custom-screen-file-path-routing.md), [0021 메타 주도 어드민 플랫폼](0021-metadata-driven-admin-platform.md), [ARCHITECTURE §7(프론트 경계)](../../ARCHITECTURE.md), [CLAUDE.md §3·§7](../../CLAUDE.md), [스펙](../specs/2026-06-04-builder-edit-grid-redesign.md)

## 맥락

ADR 0022 Phase 3 슬라이스 3b 로 메뉴 빌더(`/settings/menus`)에 컬럼셋업·버튼설정을 붙였다. 구현은 **"컬럼/버튼 1건당 모달 폼"**(목록 + 펼치는 편집 폼)이었다. 실 브라우저 게이트 9/9 PASS 로 동작은 증명됐지만, **실제 운영 작업 패턴과 맞지 않는다**:

- 한 화면은 보통 **컬럼이 10~20개**다(`/demo` 시드가 이미 컬럼 12개). 폼은 한 번에 한 컬럼만 편집 → 20개를 까는 데 "행 추가 → 폼 펼침 → 7~9칸 입력 → 저장 → 닫힘"을 20번 반복한다.
- 컬럼셋업은 **화면마다 처음부터 다시** 한다. 폼 왕복은 화면 수 × 컬럼 수만큼 곱해진다.
- 사용자는 **과거 동일 기능을 "인라인 편집 그리드"로 운영**했고(행=컬럼, 셀 인라인 입력, 일괄 저장), 그게 검증된 정답이다. "표를 펴 놓고 셀을 채운다"가 메타 입력의 자연스러운 형태다.

또한 우리에겐 이미 **읽기 전용 재사용 DataGrid**(`web/components/data-grid/data-grid.tsx`)가 있다. 빌더의 편집 그리드를 위해 **새 표를 또 만드는 것은 §3.5(기능 일원화) 위반**이다. 표는 한 벌이어야 한다.

이 ADR 은 ADR 0022 의 빌더 **결정(메타 풀 CRUD·백엔드 변경 0·저장→화면 즉시 반영)은 그대로 두고**, 그 UX 표현만 "폼 → 편집 그리드"로 교체한다. 메뉴 탭(메뉴 1건 속성 폼)은 단건 편집이라 폼이 맞으므로 현행 유지한다.

### 구현 전 직접 재확인한 전제 (브리프 검증 항목)

- `web/components/data-grid/search-filters.tsx:141` — `if (keyed.length === 0) return null`. ✅ 검색 컬럼이 0개면 검색 폼 영역이 렌더되지 않는다 → 빌더 셋업 그리드는 `searchFilters=[]` 로 검색폼 없이 그리드만 띄울 수 있다.
- `web/lib/grid/columns.tsx:36`(grid)·`:105`(search) — 현재 `c.gridRank !== null` / `c.searchRank !== null` 로 제외 판정. ✅
- `src/platform/platform-seed.ts` — brands 컬럼 `gridRank` 전부 ≥1, `searchRank ∈ {null, ≥1}`. demo 동일(≥1). overview 는 커스텀(컬럼 0). ✅ → `(rank ?? 0) > 0` 로 바꿔도 **null→0→제외**(현행과 동일), ≥1→유지. **0 으로 사라지는 컬럼 없음(회귀 안전)**.
- `web/lib/admin-api.ts` — `createColumn`·`updateColumn`·`deleteColumn`·`createButton`·`updateButton`·`deleteButton`·`setTerm`·`fetchScreenMeta` 전부 존재·재사용 가능. ✅ (수정 PATCH 는 `name` 제외 — 만든 뒤 잠금.)
- **반증 1 — `설명` 셀**: 브리프의 컬럼셋업 마스터 셀 목록에 `설명`이 있으나 `menu_columns` 계약에 **description 필드가 없다**(`MenuColumn`·`ColumnInput` 어디에도). **백엔드 `src/` 변경 0** 이 하드 제약이므로 `설명` 셀은 **제외**한다(필드가 생기면 재도입).
- **반증 2 — `form-kit.tsx`**: 메뉴 탭의 `MenuForm` 이 `form-kit` 의 `Field`·`controlClass` 를 계속 쓴다. 따라서 `form-kit` 은 **유지**한다 — 컬럼/버튼 셋업에서의 *사용*만 제거한다(파일 삭제 아님).

## 결정

### ① 빌더 셋업 탭 = 인라인 편집 그리드 (폼 폐기)

메뉴 탭을 뺀 모든 셋업 탭을 **행=레코드, 셀=인라인 입력**의 편집 그리드로 전면 교체한다. 한 그리드에서 그 화면의 컬럼/버튼 **전부를 한눈에 펴 놓고** 셀을 채운다.

- **컬럼 추가** = 그리드에 빈 새 행 1개 append(드래프트).
- **행 복제(복붙)** = 선택 행을 같은 설정으로 새 드래프트 행에 복사(단, `name` 은 메뉴 내 유일 키라 새로 받아야 함 → 복제 행 `name` 은 비우고 입력 요구).
- **저장(변경분 일괄)** = 신규 행 POST · 변경 행 PATCH · 삭제 표시 행 DELETE 를 모아 한 번에(아래 ⑤).
- **삭제(선택)** = 행 선택 체크박스로 다중 선택 → 삭제 표시(저장 시 DELETE) 또는 즉시 행 제거(신규 드래프트는 로컬 드롭).

### ② 5탭 모델 — 마스터 1 + 파생 2 + 버튼 1 + 메뉴 폼 1

| 탭 | 성격 | 대상 행 | 편집 셀 |
|----|------|--------|--------|
| 메뉴 | 단건 속성 **폼**(현행 유지·변경 0) | 메뉴 1건 | name·label·path·menuType·parentId·rank·icon·visible·화면종류 |
| 컬럼셋업 | **마스터 편집 그리드** | 화면의 **모든** `menu_columns` 행 | name(키·생성 후 잠금)·용어(term)·colType·searchRank·gridRank·gridWidth |
| 조회셋업 | **파생 편집 그리드** | `(searchRank ?? 0) > 0` 행만, searchRank 순 | searchRank·variant(검색위젯)·searchOper(연산자) |
| 그리드셋업 | **파생 편집 그리드** | `(gridRank ?? 0) > 0` 행만, gridRank 순 | gridRank·gridWidth·gridAlign·gridFormat·sortRank·reverseSort |
| 버튼셋업 | **편집 그리드** | `menu_buttons` 행 | name(키·생성 후 잠금)·text(표시 라벨)·action·target·style·icon·rank |

- **마스터/파생 관계(협상불가)**: 조회셋업·그리드셋업은 **별도 컬럼 집합이 아니라**, 컬럼셋업의 *같은* `menu_columns` 행을 측면별로 거른 **파생 뷰**다. 컬럼을 검색/그리드에 **넣고 빼는 결정(rank 부여)은 마스터(컬럼셋업)에서** 하고, 파생 탭은 그 측면의 세부(위젯·연산자·정렬·폭)만 다듬는다.
  - 파생 탭은 컬럼을 **추가/삭제하지 않는다**(PATCH 만). 새 컬럼은 마스터에서 추가하고, 검색에 넣으려면 마스터에서 `searchRank`>0 을 준다.
  - 파생 탭에서 rank 를 0 으로 만들면 다음 재조회 때 그 행이 그 탭에서 빠진다(= 검색/그리드에서 제외). 이는 마스터에서 한 것과 같은 한 행의 같은 값이다(단일 진실 원천).
- `설명`(description) 셀은 ①의 반증대로 제외(백엔드 필드 없음).

### ③ rank-0 규약 — 0 = null = "제외" (null/0 통일)

`web/lib/grid/columns.tsx` **2줄만** 바꾼다:

- `:36`  `.filter((c) => c.gridRank !== null)`  → `.filter((c) => (c.gridRank ?? 0) > 0)`
- `:105` `.filter((c) => c.searchRank !== null)` → `.filter((c) => (c.searchRank ?? 0) > 0)`

근거: 편집 그리드의 rank 셀은 **숫자 입력칸**이라 "빈칸=null" 보다 **0=제외**가 입력·스핀(▲▼)에 자연스럽다. 0 과 null 을 모두 "제외"로 통일하면 사용자는 "그리드에서 빼려면 0" 한 가지 규칙만 기억하면 된다. 시드 컬럼은 전부 rank≥1 이라 **회귀 0**(①에서 실측 확인). 파생 탭 필터·정렬도 같은 `(rank ?? 0) > 0` / `(rank ?? 0)` 규약을 쓴다(마스터의 `sortByGridRank` 가 null 을 ∞로 뒤로 보내던 것 → 0/null 둘 다 "제외"로 뒤로).

### ④ DataGrid 편집모드 — 공용 표 셸 추출 (additive prop 기각)

**결정: 읽기 전용 DataGrid 와 편집 그리드가 "공용 표 셸"을 공유한다.** 표 코드는 한 벌이되, *읽기 제어 로직*과 *편집 제어 로직*은 각자 얇은 래퍼가 소유한다.

- 신규 `web/components/data-grid/grid-shell.tsx` (`GridShell`) — **순수 표현 셸**: 스크롤 컨테이너(내부 스크롤·바깥 0)·sticky 헤더·`table-layout` 결정(고정폭 있으면 fixed)·컬럼별 width/minWidth/정렬/truncate `th`·`td` 골격. 입력으로 컬럼 디스크립터 + `renderHeaderCell`·`renderBodyCell` **렌더 프롭**을 받는다.
- `DataGrid`(읽기) = GridShell + 자기 소유 로직(nuqs URL 동기화·서버 페이저·SearchFilters·`menu_buttons` 액션·정렬 3단계·헤더 드래그 리사이즈·`renderCell` 읽기 셀). **DOM/클래스·동작 불변**.
- 신규 `web/components/data-grid/edit-grid.tsx`(`EditGrid`) = GridShell + 자기 소유 로직(메모리 드래프트 행·dirty/new/deleted 추적·추가/복제/삭제·일괄 저장 콜백·셀 입력칸[text/number/select/checkbox]). **URL 동기화·서버 페이저·검색폼 없음**(소규모 N).

**왜 additive prop(`editable`+`onChange`)을 기각했나** — 브리프가 1순위로 제시했으나, 직접 코드를 확인하니 읽기 경로를 더럽힌다(브리프가 명시한 탈출 조건 발동):

- DataGrid 의 정렬·페이지·검색 상태는 **nuqs `useQueryStates({ shallow:false })`** 로 URL 에 묶여 있고, 값이 바뀌면 **RSC 가 다시 돌아 서버를 재조회**한다(`data-grid.tsx:91`). 편집 그리드는 **메모리 드래프트 + 일괄 저장**이 본질이라, 셀 편집/정렬 클릭이 서버 재조회를 일으키면 **편집 중 드래프트가 날아간다**. 두 제어 모델(URL·서버페이징 vs 메모리·드래프트)이 비호환이다.
- DataGrid 의 3상태·페이저·액션바는 서버 `total`/페이지 전제다. 셋업 그리드는 행이 클라 상태이고 페이징·검색이 필요 없다(컬럼 ≤~20).
- 따라서 `editable` 분기를 DataGrid 안에 심으면, 한 컴포넌트가 두 제어 모델을 떠안아 읽기 경로가 복잡해지고 회귀 위험이 커진다.

**왜 표 전체 복제도 기각했나** — sticky 헤더 + 내부 스크롤 + `table-layout:fixed` + width/truncate + 리사이즈가 얽힌 ~60줄의 섬세한 CSS 결합 JSX 다. 복사하면 drift 한다(§3.5). → 그 **chrome 만** 셸로 추출하고 양쪽이 공유한다(리사이즈처럼 읽기 전용 기능은 DataGrid 의 `renderHeaderCell` 안에 남겨 회귀면을 좁힌다).

**회귀 가드(§3.9)**: 셸 추출은 DataGrid 에 대해 **동작 보존 리팩토링**이다 — 구현은 "①셸 추출 → /brands·/demo·/overview 읽기 회귀 0 확인 → ②EditGrid 신설 → ③빌더 탭 그리드화" 순으로 진행해, 새 기능 전에 리팩토링의 무결성을 먼저 증명한다(구조 변경과 기능 추가를 한 단계에 섞지 않는다).

### ⑤ 저장 흐름 — per-row N콜 + 부분 실패 격리 (백엔드 변경 0)

탭별 [저장]을 누르면 EditGrid 가 드래프트를 분류해 **기존 per-row 엔드포인트를 N번** 호출한다:

- 신규 행(서버 id 없음·삭제 아님) → `createColumn`/`createButton`
- 변경된 기존 행 → `updateColumn`/`updateButton`(부분 PATCH·`name` 제외)
- 삭제 표시된 기존 행 → `deleteColumn`/`deleteButton`(신규+삭제는 로컬 드롭, 콜 없음)
- 용어(컬럼 term·버튼 text)가 바뀐 행 → `setTerm('label'|'button', name, value)` (PUT /terminologies)

그 뒤 `fetchScreenMeta(path)` 재조회 + `router.refresh()` → **그 화면(/brands)에 즉시 반영**. **부분 실패 격리(§3.12)**: 각 행 콜은 독립 try/catch — 한 행이 실패해도 나머지는 진행하고, 성공/실패 건수를 토스트로 요약(`N건 저장 · M건 실패`)하며 실패 행은 dirty 로 남겨 재시도 가능하게 한다(된 것·안 된 것 구분, §7.6).

조회/그리드셋업(파생)은 **PATCH 만**(컬럼 추가/삭제 없음). 마스터/버튼셋업은 POST·PATCH·DELETE 전부.

### ⑥ 빌더는 손코딩 커스텀 화면 — 위치 유지 (`/settings/menus`)

빌더는 메타 행으로 찍는 제품 화면이 아니라 **메타를 만드는 컴파일러**라 메타에 의존할 수 없다 → 손코딩이 맞다(ADR 0024 ⑥·3a 결정 계승). 현 위치 `web/app/(dashboard)/settings/menus` 를 **유지**한다. `web/screens` 이전을 기각하는 이유: `web/screens` 는 엔진이 *메타로* 렌더하는 산출물 화면 폴더인데(ADR 0024), 빌더는 메타 없이 명시 라우트(`page.tsx`, catch-all 보다 Next 우선)로 떠야 하므로 산출물 폴더에 두면 모델이 어긋난다. 빌더는 손코딩이되 **그 안에서 EditGrid(=DataGrid 와 같은 셸)를 재사용**한다 — "컴파일러는 코드, 산출물은 config" 원칙 유지.

### ⑦ 검증·접근성 (zod 재사용)

- 키 검증 재사용: `name` 패턴 `^[A-Za-z][A-Za-z0-9_]*$` · **메뉴 내 중복 금지** · 용어(term/text) 필수 · 숫자 칸 정수. 편집 그리드에선 **저장 시 dirty/신규 행을 일괄 검증**하고, 위반 셀에 §7.6 인라인 에러(무엇이 왜 틀렸나)를 표시하며 그 행은 저장에서 보류한다(나머지 유효 행은 진행).
- **키보드 셀 이동**: Tab/Shift-Tab 으로 셀 입력칸을 순회(네이티브 탭 순서)·각 입력에 헤더를 aria-label 로. 색만으로 상태를 전달하지 않는다(§7.5).
- **3상태**(§7.5): 로딩(메타 조회 중)·에러(조회 실패→재시도)·빈상태. 빈상태 문구는 §7.6: 마스터=`아직 컬럼이 없어요…`(추가 유도) / 파생=`검색(그리드)에 쓸 컬럼이 없어요. 컬럼셋업에서 검색순위(그리드순위)를 1 이상으로 정하면 여기 나와요`(원인+다음 행동). 문구는 `messages` 단일 출처(§7.1).

## 트레이드오프 — 폼 vs 그리드

| | 폼(현행 3b) | 편집 그리드(이 ADR) |
|---|---|---|
| 다수 컬럼 입력 | 느림(한 번에 1개·왕복 N회) | 빠름(전부 펴 놓고 셀 채움) |
| 화면 전체 조망 | 목록 1줄 요약뿐 | 모든 메타를 표로 한눈에 |
| 한 컬럼 깊은 편집 | 넓은 폼(섹션·힌트 풍부) | 셀 폭 제약(힌트는 헤더 툴팁·도움줄) |
| 검증 표시 | 칸 옆 에러(여유) | 셀 인라인 에러(좁음) |
| 구현 복잡도 | 단순(rhf+zod 단건) | 드래프트·dirty·일괄저장·부분실패 |
| 표 코드 | DataGrid 와 별개 | **DataGrid 와 셸 공유**(§3.5) |

판단: 빌더의 지배적 작업은 "화면마다 컬럼 10~20개를 깐다"이므로 **다수 입력 속도·전체 조망이 결정적**이고, 깊은 단건 편집은 드물다(필요하면 도움줄·툴팁로 보완). 사용자의 검증된 운영 형태와도 일치 → 그리드 채택. 단건인 메뉴 탭만 폼 유지.

## 회귀 영향

- **백엔드 `src/` 변경 0** — 기존 컬럼/버튼 per-row CRUD + `PUT /terminologies` 재사용. 데이터 모델·마이그레이션 0.
- **admin-api 변경 0** — 기존 함수 재사용(N콜).
- **프론트 변경 한정**: `columns.tsx` 2줄(rank 규약) + `grid-shell.tsx` 신설 + `data-grid.tsx` 셸 사용으로 리팩토링(동작 보존) + `edit-grid.tsx` 신설 + `menu-builder.tsx` 5탭 + `column-setup.tsx`/`button-setup.tsx` 그리드로 재작성(폼 구현 제거) + `messages.ts` 빌더 문구 확장. `form-kit.tsx`·`menu-form.tsx`·메뉴 트리 유지.
- **읽기 화면 회귀 0**(협상불가): `/brands`·`/demo`·`/overview` 의 DataGrid 렌더·정렬·검색·페이징·리사이즈·내보내기 동작 불변(셸 추출은 동작 보존). 구현 순서가 이를 단계별로 보증.
- **죽은 코드 금지(§3.9)**: column-setup/button-setup 의 옛 폼 구현(`ColumnForm`·`ButtonForm`·섹션 등)은 그리드 전환 시 **삭제**한다(남기지 않음).

## 기각안

- **additive `editable`/`onChange` (브리프 1순위)** — DataGrid 의 nuqs/서버페이징 제어 모델과 메모리 드래프트 편집이 비호환(④). 읽기 경로 오염.
- **표 전체 복제** — sticky/스크롤/fixed-layout/리사이즈 chrome drift(§3.5).
- **파생 탭이 컬럼을 추가/삭제** — 마스터/파생 단일 진실 원천 위반(②). 추가·삭제는 마스터에만.
- **`설명` 셀** — `menu_columns` 에 description 필드 없음 + 백엔드 변경 0(①).
- **`form-kit.tsx` 삭제** — 메뉴 탭 `MenuForm` 이 의존(①).
- **빌더를 `web/screens` 로 이전** — 빌더는 메타 없이 뜨는 컴파일러라 산출물 폴더 모델과 어긋남(⑥).
- **드래그 정렬·서버 페이징을 편집 그리드에 추가** — rank 셀 직접 편집으로 충분(YAGNI·§3.2). 소규모 N 이라 페이징 불요.
