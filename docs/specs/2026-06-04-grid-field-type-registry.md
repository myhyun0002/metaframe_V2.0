# 그리드 필드 타입 레지스트리 — 표시·편집·검색 일원화 + 전 위젯 + dirty 전체 블루 + 재정렬 + picker 1클릭

> 근거 결정: [ADR 0028](../decisions/0028-grid-field-type-registry.md). 구현은 다음 `/next`(이 문서 §12 단계 순서대로).
> 전부 `web/` + ADR 0028 §4 의 백엔드 명시 편차 2건(grid-query op `in`·recommendation 화이트리스트 동기화)만.

## 1. 목적

그리드의 표시·편집·검색에 흩어진 필드 타입 지식(columns.tsx `renderCell` / edit-grid `EditorCell`·checkbox 특례 / search-filters `widgetInput`)을 **fieldType → FieldTypeDef 단일 레지스트리**로 일원화한다(§3.5). 새 타입=등록 1곳, 그리드/화면 코드 수정 0. 동시에 사용자 직접 결정 4건을 반영한다: ① dirty=셀 전체 블루 ② 전 위젯 실구현 ③ 컬럼/행 드래그 재정렬(gridRank 영속) ④ picker 1클릭.

## 2. 범위

**포함**: 레지스트리·내장 타입 def 전부·검색 위젯 8종 실구현·dirty 전체 블루+상태 레이어·picker 자동 open·컬럼 헤더 드래그 재정렬(영속)·EditGrid 행 드래그 재정렬·grid-query `in` op·recommendation 화이트리스트 동기화·비하드코딩 게이트.
**제외**(ADR 0022 Phase 4): 동적 lookup(ref_*/공통코드 데이터 소스)·도메인 행 쓰기 save_url·master-detail. (단 동적 옵션의 **등록 계약은 §5 에서 지금 확정**.)

## 3. FieldTypeDef 계약 (확정 형상)

위치: `web/lib/grid/field-types/registry.ts`(계약+레지스트리) · `defs.tsx`(내장 타입 전부+등록 — **등록 1곳**) · `option-sets.ts`(옵션 소스). 모든 capability 는 옵셔널 — 없으면 그 표면(편집/검색)에 안 나온다.

```ts
/** 셀 값 — 기존 EditGrid CellValue 와 동일(드래프트=원시 문자열·boolean). */
type CellValue = string | boolean;

interface FieldTypeDef {
  /** 레지스트리 키. 메타 variant(검색)·gridEditor(표시)·빌더 EditColumn.editor(편집)가 이 키를 참조 */
  key: string;

  /** 표시 렌더 — 읽기 그리드와 편집 그리드 표시 모드가 공유. ctx.mode 로 의미 구분:
   *  'read'=서버 값+gridFormat 포맷(천단위 등), 'draft'=드래프트 원시 문자열 그대로(ADR 0027 유지). */
  display(value: unknown, ctx: DisplayCtx): React.ReactNode;
  /** 표시 텍스트(문자열) — truncate title·검증 표시용. display 와 같은 규칙 */
  displayText(value: unknown, ctx: DisplayCtx): string;

  /** 셀 편집(없으면 편집 불가 타입 — badge/link/image/tag/range/dateRange) */
  edit?: {
    /** 편집 위젯. props: value·onChange·onCommit(move)·onCancel·invalid·entry·options·autoFocusOpen */
    render(props: EditRenderProps): React.ReactNode;
    /** true=단일 클릭으로 진입+피커 자동 open(select·date 등 picker 류). 기본 false(더블클릭/타이핑 진입) */
    clickToEdit?: boolean;
    /** true=모드 전이 없는 직접 조작(boolean 토글). 그리드는 진입/커밋 대신 toggle 만 호출 */
    modeless?: boolean;
    /** Delete/비우기·신규 행 기본에 쓰는 빈 값(text=''·boolean=false) */
    emptyValue: CellValue;
  };

  /** 붙여넣기 타입 강제(0026 이식) — 클립보드 문자열→셀 값. null=불일치 스킵(+카운트) */
  paste(cell: string, ctx: { options?: Option[] }): CellValue | null;
  /** 복사 원시 값(0026 ④ 유지 — 포맷 금지). 기본=String(value) 라 생략 가능 */
  copy?(value: unknown): string;

  /** 검색 위젯(없으면 검색 불가 타입). 한 컬럼이 URL 키 1~2개를 만든다 */
  search?: {
    /** 이 타입의 기본 op(빌더 searchOper 미지정 시): text=like·number/select=eq·multiSelect=in·range/dateRange=between */
    defaultOp: string;
    /** URL 키 인코딩 — between 류 composite 만 2키(_gte/_lte), 나머지는 기존 urlKeysFor 규칙 */
    urlKeys(name: string, op: string): string[];
    /** 검색 입력 렌더. props: id·values(키별)·onChange(키별)·options·placeholder */
    render(props: SearchRenderProps): React.ReactNode;
  };

  /** 셀 값 검증(타입 고유 — 예: number 정수). 호출측 validate(중복 등 도메인 검증)와 합성 */
  validate?(value: CellValue): string | null;
}
```

레지스트리 API: `registerFieldType(def)` / `fieldType(key)`(미등록 키→text 폴백+console.warn — 깨진 메타로 화면이 죽지 않게) / `allFieldTypes()`(빌더 드롭다운 열거용). **별칭**: `'checkbox'`→`'boolean'`(기존 메타·빌더 코드 회귀 0).

### 소비자 배선 (삼원화 제거)

| 현재 | 변경 후 |
|---|---|
| `columns.tsx renderCell` switch+`formatValue` | `fieldType(col.editor ?? col.colType).display(value, {mode:'read', format})` — switch 삭제, 포맷터는 text/number def 내부로 |
| `edit-grid.tsx EditorCell` if/else·`displayText`·checkbox 특례·`applyPaste` 타입 강제·`clearRange` 빈 값 | `def.edit.render`·`def.display(…,{mode:'draft'})`·`def.edit.modeless`·`def.paste`·`def.edit.emptyValue` — 분기 전부 def 위임 |
| `search-filters.tsx widgetInput` 맵 | `def.search.render` — 맵 삭제. 다중 키(between)는 def 가 키별 값/onChange 를 받아 자체 배선 |
| `columns.tsx isImplementedWidget` | `fieldType(key)?.search` 존재 여부로 일원화(별도 Set 삭제) |

`toGridColumns`/`toSearchFilters`(메타→렌더 모델 변환)와 `clipboard.ts`(TSV 직렬화)는 그대로 — 변환과 직렬화는 타입 지식이 아니다.

## 4. 내장 타입 def 일람

| key | display | edit | paste | search(위젯·기본 op·URL 키) |
|---|---|---|---|---|
| `text` | 문자열(read=String·draft=원시) | input text(더블클릭/타이핑 진입) | 그대로 | input text · like · `{name}` |
| `number` | read=gridFormat 'number'면 천단위·draft=원시 | input number | 그대로(저장 검증) | input number · eq(메타로 gte/lte) · `{name}`/`{name}_gte`/`{name}_lte` |
| `date` | ISO 그대로 | input date·**clickToEdit+showPicker** | YYYY-MM-DD 형식만(불일치 스킵) | input date · eq(메타로 gte/lte) · 동상 |
| `boolean` | read=예/아니오·draft=체크박스 자체 | **modeless 토글**(현행 checkbox 특례 이식) | TRUTHY_RE(`true/1/y/yes/예`) | select(전체/예/아니오) · eq · `{name}` |
| `select` | 옵션 label | select·**clickToEdit+showPicker** | value→label 순 매칭(불일치 null=스킵) | select(전체+옵션) · eq · `{name}` |
| `multiSelect` | (셀 편집 없음 — 검색 전용, Phase 4 에서 태그 셀 검토) | — | — | 체크박스 멀티(콤마 결합) · **in** · `{name}` |
| `range` | — (검색 전용 composite) | — | — | number 2칸(이상~이하) · between · `{name}_gte`+`{name}_lte` |
| `dateRange` | — (검색 전용 composite) | — | — | date 2칸(시작~끝) · between · `{name}_gte`+`{name}_lte` |
| `badge`/`tag` | Badge | — | — | — |
| `link` | 새 탭 a(현행) | — | — | — |
| `image` | 썸네일 img(현행) | — | — | — |

- range/dateRange 의 2키는 기존 `urlKeysFor` 'between' 규칙 그대로(`_gte`/`_lte`) — nuqs 파서·백엔드 화이트리스트 키와 일치.
- multiSelect 값 인코딩: URL `{name}=a,b,c`(콤마 결합 1키). 콤마 포함 옵션 value 는 금지(옵션 세트 등록 시 검증).
- 검색폼 라벨: range/dateRange 는 한 라벨 아래 2칸(이상~이하), 기존 gte/lte 단독 위젯의 "(하한)/(상한)" 라벨 규칙은 유지.

## 5. 옵션 소스 — variant 파라미터 문법 + option-sets 레지스트리

- **메타 선언**: `variant = "{widget}"` 또는 `"{widget}:{optionSource}"` (예: `select:colType`·`multiSelect:gridAlign`). 파싱은 레지스트리 한 곳(`parseVariant`). DB 신 필드 0.
- **정적 세트**(지금 동작): `option-sets.ts` 에 `registerOptionSet(key, Option[])`. 콤마 포함 value 금지 검증. 빌더 조회셋업 variant 드롭다운은 `allFieldTypes()`(search 있는 것) × 등록 세트를 열거해 자동 확장(데이터 주도 — 하드코딩 VARIANTS 배열 삭제).
- **동적 소스 계약**(등록만 — Phase 4 가 구현): `registerOptionSource(key, { load(): Promise<Option[]> })`. `select:ref_brand` 처럼 같은 문법으로 참조. 미구현 동적 키를 메타가 참조하면 검색폼은 그 칸을 §7.6 안내("(준비 중)" — 데이터 소스 연결 전)로 그린다 — **"(준비 중)" 은 이제 이 경우(진짜 백엔드 의존)뿐**.

## 6. 백엔드 동기화 (ADR 0028 §4 — 이것뿐)

1. `src/shared/query/grid-query.ts` `matchesFilter` 에 `case 'in'`: 값을 콤마로 갈라 trim·대소문자 무시 eq-any. `parseGridFilters` 변경 없음(화이트리스트 op 권위 그대로). 단위 테스트 추가.
2. `src/recommendation/domain/model/ranked-brand.ts` 화이트리스트 동기화(ADR 0022 ④ 절차): `searchVolume_lte`(lte)·`sourceCount`(eq)·`sourceCount_lte`(lte) 등 게이트 실증에 필요한 키. date 류 필드는 `extract` 가 epoch(ms) 숫자를 반환하면 기존 gte/lte 수치 비교로 동작(grid-query 변경 불요 — 모듈 소유 규약으로 명문화).

## 7. 상태 색 레이어 규칙 (단일 출처)

셀 상태→클래스 계산을 **한 함수**(`field-types` 옆 `cell-state.ts` 또는 edit-grid 내 단일 함수)로 모은다. 색은 전부 `globals.css` 기존 토큰(신규 토큰 0).

| 채널 | 상태 | 표현 |
|---|---|---|
| 배경(fill) | **error** | `bg-destructive text-destructive-foreground`(흰 텍스트) — 최우선 |
| | **dirty** | `bg-primary text-primary-foreground` — **셀 전체 solid 블루+흰 텍스트**(코너 삼각·`data-dirty` 제거) |
| | locked | `bg-muted text-muted-foreground`(현행) |
| | 범위선택 | `bg-primary/10`(현행 — dirty/error solid 위에선 비가시 수용) |
| 링 | 활성(앵커) | `ring-2 ring-inset ring-primary`(**`/60` 폐기** — §7.3 또렷). dirty/error 배경 셀에서는 `ring-primary-foreground`(흰 링)로 반전 |
| 텍스트 줄 | 에러/경고 줄 | 현행(destructive/warning). 색 배경 위에서는 흰색 |

dirty 판정·해제(원복/저장 시 자동)는 현행 로직 그대로 — 표현만 교체. 신규 행 inset 바·"변경 N건"·이탈 confirm 등 0027 후속 나머지는 불변.

## 8. picker 1클릭

- `clickToEdit` def(select·date)는 **클릭 1회 = 앵커 이동 + 편집 진입 + `showPicker()`**(input/select 모두 try/catch — 미지원/비활성 시 포커스만). Enter/F2/타이핑 진입 시에도 자동 open.
- 드래그(≥4px)=범위선택은 picker 셀에서도 유지(기존 MOVED_PX 클릭 판정 재사용). 잠금 셀은 진입 무시(현행).
- boolean=모드리스 토글(이미 1클릭), text/number=현행 진입(클릭=선택 — 텍스트 셀 1클릭 진입은 범위선택과 충돌하므로 제외).

## 9. 컬럼/행 재정렬

**컬럼(읽기 그리드 헤더 좌우 드래그 → gridRank 영속)**
- 헤더 라벨 영역 mousedown 후 ≥4px 가로 드래그=재정렬 모드(클릭=정렬 토글 유지·우측 1.5px 핸들=리사이즈 유지). 드래그 중 드롭 대상 경계를 `bg-primary` 세로 바로 표시.
- 드롭 시: 새 순서대로 **표시 중 컬럼에 gridRank 1..N 재부여 → 바뀐 컬럼만 `updateColumn(id,{gridRank})` 배치 → `fetchScreenMeta`+`router.refresh()`**. 진행 중 토스트/완료 토스트, 실패=원복+§7.6 안내. `GridColumn` 렌더 모델에 `id` 추가(이것 하나).
- DataGrid 는 'use client' 이므로 admin-api 호출 가능(플랫폼 메타 쓰기는 데이터 쓰기계약과 별개 — ADR 0026 ⑧ 의 readonly 는 데이터 행 편집 얘기).

**행(EditGrid 상하 드래그)**
- 옵셔널 `reorder?: { field: string }` — 켜면 행 선두에 ⠿ 핸들 열. 드래그 드롭 시 보이는 행 순서대로 **그 field 드래프트 값 1..N 재부여**(dirty 표시·저장=기존 PATCH·신 API 0).
- 빌더: 마스터/그리드셋업=`gridRank`, 조회셋업=`searchRank`. 읽기 그리드 행 재정렬 없음.

## 10. 확장 절차 (새 타입 등록 예시 — 게이트가 실증)

```ts
// defs.tsx 에 추가 — 이 한 곳이 전부. 그리드·검색폼·빌더 코드 수정 0.
registerFieldType({
  key: 'rating',
  display: (v) => '★'.repeat(Number(v) || 0),
  displayText: (v) => String(v ?? ''),
  edit: { render: numberInput, emptyValue: '' },
  paste: (c) => (/^[0-5]$/.test(c.trim()) ? c.trim() : null),
  search: { defaultOp: 'eq', urlKeys: (n) => [n], render: numberSearchInput },
});
```
등록 즉시: 빌더 variant 드롭다운에 자동 등장 → 메타에 지정 → 읽기 표시·셀 편집·검색폼 전부 동작.

## 11. 실 브라우저 게이트 (Playwright, 구현 `/next` 에서 작성·실행 후 삭제)

1. **비하드코딩 증명**: `grep` — data-grid/·search-filters·columns.tsx 에 fieldType 분기(switch/if-else by type) 0 / §10 데모 타입 등록→세 표면 렌더 실측→제거.
2. **dirty 전체 블루**: 셀 수정→그 셀 computed background=`--primary`·텍스트 흰색(틴트 0)·원복/저장 시 해제·코너 삼각 DOM 부재. 에러 셀=destructive 배경 우선. 활성 링이 dirty 셀 위에서 흰색으로 보임.
3. **picker 1클릭**: select 셀 클릭 1회→편집 진입+드롭다운 목록 열림 실측(date 도) — 3클릭 경로 소멸.
4. **위젯 실동작**(빌더로 variant 지정→/brands 검색폼): date·boolean·select(정적 세트)·multiSelect(2개 선택→`?key=a,b`→결과 OR 필터 실측)·range/dateRange(2칸→`_gte`/`_lte` 2키→상·하한 동시 필터 실측). URL 키·서버 결과까지 확인.
5. **재정렬**: 헤더 드래그 좌↔우→저장 토스트→새로고침 후 순서 유지(gridRank 실측)·실패 시나리오(백엔드 다운)=원복+안내 / 빌더 행 드래그→rank 드래프트 재부여→저장→파생 뷰 순서 반영.
6. **회귀 0**: 0026 범위선택+Cmd+C TSV+TSV 붙여넣기(타입 강제·행 자동추가·잠금 스킵)·0027 진입/커밋/Esc·boolean 토글·빌더 CRUD/저장/검증 보류·읽기 그리드 정렬/검색/페이저/리사이즈·/brands·/demo·/overview·전 구간 console/page 에러 0.

## 12. 구현 계획 (안전 단계 — 각 단계 끝 tsc·build 실산출 + 해당 게이트, 회귀 0)

| 단계 | 내용 | 회귀 경계 |
|---|---|---|
| 1 | **레지스트리 골격**: field-types/(registry·defs·option-sets) 신설, 기존 동작 그대로 def 화(text/number/badge/link/image/tag/boolean/select). 아직 아무도 소비 안 함(추가만) | diff=추가 파일뿐 |
| 2 | **읽기 표시 이관**: columns.tsx renderCell/formatValue→registry 위임(switch 삭제) | /brands·/demo 픽셀 동일 |
| 3 | **검색 위젯 이관**: search-filters widgetInput→def.search(맵 삭제)·isImplementedWidget→레지스트리 판정 | 기존 4종 검색 동작 동일 |
| 4 | **편집 셀 이관**: EditorCell/displayText/checkbox 특례/applyPaste 강제/clearRange 빈 값→def 위임(분기 삭제), `checkbox`→`boolean` 별칭 | 0027 게이트 시나리오 재실행 |
| 5 | **신규 위젯**: date/select 편집 셀(showPicker)·select/multiSelect/range/dateRange 검색·variant 파라미터+option-sets·빌더 드롭다운 데이터 주도화 + **백엔드 동기화**(grid-query `in`+단위 테스트·recommendation 화이트리스트) | 백엔드 기존 단위/통합 green |
| 6 | **dirty 전체 블루 + 상태 레이어**: 코너 삼각 제거·cell-state 단일 함수·링 반전 | 게이트 §11-2 |
| 7 | **picker 1클릭**: clickToEdit 배선 | 게이트 §11-3·드래그 범위선택 유지 |
| 8 | **재정렬**: 헤더 드래그(gridRank 영속)+행 드래그(reorder field)+GridColumn.id | 게이트 §11-5·정렬/리사이즈 공존 |

마무리: 전체 게이트(§11) 일괄 재실행 → 시드 원복 → WRITE-BACK(PROGRESS·OVERVIEW) → main push.

## 13. 리스크

- `showPicker()` 브라우저 편차(Safari select 미지원) → 폴백=포커스(기능 상실 아님·재클릭으로 열림). 게이트는 Chromium.
- 헤더 드래그가 정렬 클릭·리사이즈와 같은 영역 — MOVED_PX 임계+핸들 영역 분리로 해소(게이트 §11-6 공존 확인).
- 이관(2~4단계) 중 미세 룩 차이 — 단계별 동작 보존 리팩토링(§3.9)으로 한 단계 한 표면만 바꾸고 즉시 실측.
- multiSelect 콤마 인코딩은 옵션 value 에 콤마 금지 — 등록 시 검증으로 차단(런타임 침묵 실패 방지).
