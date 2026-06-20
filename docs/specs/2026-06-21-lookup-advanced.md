# lookup 고도화 — 구성 가능한 팝업 화면 + 선택 시 행 다중 필드 자동 채움 + 검색 lookup

> 2026-06-21 · 설계(코드 0) · 그리드 셋업 후속 별개 묶음
> ADR: 0108 · 선행: 0104(공통 LookupModal·예약 ref 메타 소비)·0106(참조 표시 조인 키 캐스팅)·0107(빌더 lookup 소스 UI)·0043(참조 메타 join)

## 0. 목적

ADR 0104 가 들인 공통 `LookupModal` 은 지금 **refEntity 의 표시/값 2칸을 자동 생성**해 그릴 뿐이다(`buildColumns`/`buildSearchFilters` fallback). 행을 고르면 **valueField 한 값만** 현재 셀에 역류한다. 검색칸에서는 lookup 팝업을 못 쓴다(`SEARCH_FIELD_EDITOR` 미시드).

이 묶음은 lookup 을 세 방향으로 끌어올린다:

1. **구성 가능한 팝업** — 팝업 그리드/검색을 "대상 엔티티의 자체 화면 메타"로 그린다. 즉 *그 엔티티 화면의 일반 컬럼셋업·검색셋업이 곧 팝업 구성*이 된다(신규 빌더 0·메타 단일 출처).
2. **선택 시 다중 필드 자동 채움** — 행을 고르면 현재 그리드 행의 **동명 컬럼**에 선택 행 값이 한 번에 스며든다(+이름이 다를 때를 위한 명시 매핑 `ref_field_map`). undo 1동작.
3. **검색 lookup 위젯** — 검색칸에서도 같은 팝업으로 값을 고른다(편집 lookup 과 `LookupModal` 공유).

전부 **additive** — 매핑/시드/화면 메타가 없으면 기존 단일값 동작이 그대로 보존된다.

## 1. keystone 실측 결론 (design-verify-spike — 고정)

코드 0 사이클이라 keystone 은 grep·파일 실측으로 고정한다(추측 금지).

### K1. 팝업 내용 출처 = (A) 대상 엔티티 자체 화면 메타 재사용 — **채택**

- 화면 메타 조회 엔드포인트 존재: `GET /menus/screen?path=`(`menu.controller.ts`·`GetScreenMeta.execute(path)`). 클라 호출 함수 `fetchScreenMeta(path)`(`admin-api.ts`·`apiFetch` 기반 = 클라 컴포넌트에서 호출 가능).
- ScreenMeta → 그리드 모델 매퍼가 이미 있다: `toGridColumns(columns)`·`toSearchFilters(columns)`(`lib/grid/columns.tsx`). LookupModal 이 자기 손으로 2칸을 짜는 대신 이 매퍼를 재사용한다(§3.5 중복 정의 0).
- **갭**: lookup 컬럼은 `refEntity`(엔티티명)·`refUrl` 만 준다. 화면 메타는 **path** 로만 조회된다. menu ORM 에 `resource_url`(`/data/:entity`) 컬럼이 있고(`menu.orm-entity.ts`), `lookupSourceOf` 가 내는 `resourceUrl` 이 곧 `/data/:entity` 또는 refUrl 이다. → **resource_url 로 화면 메타를 찾는 경로 1개**만 추가하면 (A) 가 성립한다.
- 결론: (A) 채택. 별도 팝업 전용 메타(B)는 기각 — 메타 출처가 둘로 갈라지고(§3.5 위반) 사용자가 "팝업용 컬럼셋업"을 따로 해야 한다. (A)는 대상 엔티티 화면을 한 번 구성하면 그게 목록 화면이자 lookup 팝업이 된다.

### K2. 선택→행 다중 필드 채움 = 진입-전 스냅샷 1개로 undo 묶기 — **가능**

- `draft-grid.tsx`: `pushUndo(snap)` 은 **전체 rows 스냅샷**을 찍는다(`Snapshot`). `startEdit` 이 진입 직전 상태를 `preEditSnapshot` 에 담고, `commitEdit` 이 값이 바뀌었으면 그 스냅샷 **1개만** 올린다. → 편집 중 `setCell` 을 여러 번 불러도 커밋 시 **undo 1동작으로 자동 묶인다**(타이핑 글자마다 안 쌓이는 것과 동일 메커니즘). lookup 은 편집 중인 lookup 컬럼(=editing.key)에 valueField 가 항상 들어가 "바뀜"이 성립 → 스냅샷이 올라가고 undo 가 머지 전체를 되돌린다.
- `setCell(clientId, key, value)` 은 그 셀 에러만 지운다 → 머지된 셀들은 다음 저장 때 재검증된다(검증 재실행 자연 충족).
- **제약**: `EditRenderProps` 는 현재 셀 `value`/`onChange`/`onCommit` 만 노출(`registry.ts`) — **형제 셀을 쓸 통로가 없다**. `LookupModal.onPick(value, displayText)` 도 단일값만 준다. → 둘 다 additive 확장: onPick 이 **선택 행 전체**를 함께 주고, draft-grid 가 현재 행에 머지하는 콜백을 EditRenderProps 로 내린다.

### K3. 검색 lookup = SearchFilter/SearchRenderProps additive 확장 + lookup 검색 def — **가능**

- 검색 위젯 렌더는 `fieldType(filter.widget).search?.render({...})` 단일 디스패치(`search-filters.tsx`)·타입 분기 0. lookup 검색 def 를 등록하면 그 키가 자동으로 그려진다.
- `SearchRenderProps`(id/keys/values/onChange/options/placeholder)·`SearchFilter`(name/widget/op/keys/...) 에 **lookup 소스가 없다** → additive 추가(`SearchFilter.lookup`·`SearchRenderProps.lookup`). `toSearchFilters` 가 `lookupSourceOf(c)` 로 채운다(편집쪽 `toGridColumns` 가 이미 `lookup` 채우는 것과 동형).
- `SEARCH_FIELD_EDITOR` 시드에 `lookup` 코드값 추가(빌더 드롭다운 死메타 방지·ADR 0102 패턴) — 0104 가 편집만 등록하고 검색은 死메타 회피로 보류했던 것을 여기서 푼다.

## 2. 범위

### 포함
- LookupModal 이 대상 화면 메타(컬럼·검색)를 로드해 자동 2칸 대신 그 화면대로 그리드+검색을 렌더(없으면 fallback).
- 행 선택 시 현재 그리드 행의 동명 컬럼 자동 채움 + 명시 매핑 `ref_field_map`(JSON `{현재컬럼:팝업필드}`).
- 검색 lookup 위젯(편집 lookup 과 `LookupModal` 공유)·`SEARCH_FIELD_EDITOR` +lookup.
- 빌더: `ref_field_map` 입력 지점·검색쪽 lookup 지정 정리(컬럼셋업 ref* 옆·ADR 0107 연장).

### 제외 (YAGNI·후속)
- lookup 팝업의 다중 선택(여러 행 한 번에) — 1행 픽만(현 onPick 동형).
- refEntity 드롭다운(등록 엔티티 목록에서 고르기) — ADR 0107 후속 후보로 둔다(텍스트 입력 유지).
- 화면 메타가 여러 개 같은 resource 를 가리킬 때의 사용자 선택 UI — 첫 매칭 사용(§6 리스크).
- 채움 충돌 해결 UI(이미 값 있는 셀 덮을지 묻기) — 무조건 덮되 빈/없는 컬럼은 안전 무시.

## 3. 모듈/도메인 모델

### 3.1 백엔드 (platform)
- **menu 도메인 `MenuColumn` + `ref_field_map`**: ORM `menu_columns`·`menu_detail_columns` 에 `ref_field_map`(varchar·JSON 문자열·nullable) 신규 컬럼. 도메인 `MenuColumn`·매퍼·`NewMenuColumn`·`ColumnInput` 에 `refFieldMap?: string | null` 노출(ADR 0107 가 description·ref* 를 노출한 경로 동형). `range_val` 이 JSON 을 varchar 로 담는 선례와 동일.
  - **`ref_related`/`ref_params` 재사용 기각**: 두 ORM 컬럼은 도메인/매퍼/web 어디에도 노출되지 않은 DB 레벨 死 예약이라 의미가 불명확하다. 의도 분명한 신규 컬럼이 §3.15 네이밍에 맞다(신규 DB 컬럼은 멱등 시드가 소유·§3.19 마이그레이션 없음).
- **화면 메타 by-resource 해석**: `GetScreenMeta` 에 resource_url 로 메뉴를 찾아 같은 `assembleScreenMeta` 로 조립하는 경로 추가. menu-repository out-port 에 `findByResourceUrl(url)` 추가(또는 `path` 와 함께 받는 단일 in-port). 컨트롤러 `GET /menus/screen` 이 `?resource=` 도 받는다(`?path=` 와 택일·둘 다 없으면 기존 400 안내).

### 3.2 web
- **`LookupModal` 구성 가능화**: open 시 `resourceUrl` 로 화면 메타를 시도 로드(`fetchScreenMetaByResource`). 성공+컬럼 있으면 `toGridColumns(meta.columns)`/`toSearchFilters(meta.columns)` 로 렌더, 실패/없음이면 현 `buildColumns`/`buildSearchFilters` fallback(비파괴). 팝업 그리드는 read 표시(picking 전용)라 편집기는 트리거되지 않는다.
- **다중 필드 채움 매핑(순수 모듈)** `lib/grid/lookup-fill.ts`: `resolveLookupFill(selectedRow, gridColumnKeys, refFieldMap?)` → `{ [현재컬럼]: 값 }`. 규칙 = ① 명시 `ref_field_map` 항목 우선(현재컬럼←팝업필드) ② 나머지는 동명 매칭(현재 그리드 컬럼 key 와 선택 행 필드명이 같으면 주입) ③ 현재 그리드에 없는 컬럼·선택 행에 없는 필드는 안전 무시. 순수 함수 = 단위 테스트로 死메타0 못박음.
- **`EditRenderProps` additive 확장**: 현재 편집 행에 여러 값을 한 번에 쓰는 콜백(예: `mergeRow?(values): void`)과 현재 그리드 컬럼 key 목록·`refFieldMap`. draft-grid 가 이 콜백을 `setCell` 다중 호출로 구현(커밋 시 undo 1동작 자동 묶임·K2).
- **`LookupModal.onPick` additive 확장**: `onPick(value, displayText, row?)` — 선택 행 전체를 함께 넘긴다(기존 2인자 호출부 호환).
- **lookup 편집 셀**: onPick 에서 선택 행으로 `resolveLookupFill` 후 `mergeRow` 호출(+기존 단일 onChange 는 valueField 가 동명 매칭으로 자연 포함). ref_field_map 없고 동명도 없으면 valueField 단일값만 = 기존 동작.
- **검색 lookup 위젯**: `lib/grid/field-types/defs.tsx` 에 `lookup` 검색 def 등록(버튼→`LookupModal`→onPick→`onChange(key, value)`). `SearchFilter.lookup`/`SearchRenderProps.lookup` additive·`toSearchFilters` 가 `lookupSourceOf` 로 채움·`search-filters.tsx` 가 lookup 을 props 로 전달.
- **빌더**: 컬럼셋업(ADR 0107 ref* 입력) 옆에 `ref_field_map` 입력(JSON 텍스트·비우면 동명 자동만)·검색쪽 lookup 은 `searchEditor='lookup'` 선택 시 같은 ref* 를 공유(별도 입력 없음).

## 4. 메타/계약 (공개 API 영향 — §8.3)

전부 **additive**(기본=동명 자동·매핑/메타/시드 미지정 시 기존 단일값·2칸 동작 보존). 호환 불가 변경 없음.

| 표면 | 변경 | 호환 |
|------|------|------|
| 메타 타입 `MenuColumn` | `refFieldMap?` 추가(+ `menu_columns`/`menu_detail_columns` `ref_field_map` 컬럼) | additive·미지정=동명 자동만 |
| HTTP `GET /menus/screen` | `?resource=` 쿼리 택일 수용 | additive·`?path=` 불변 |
| web 공개 컴포넌트 `LookupModal` | 화면 메타 재사용·`onPick` 3번째 인자 | additive·메타 없으면 fallback·2인자 호출 호환 |
| 필드타입 레지스트리 | `lookup` 검색 def·`EditRenderProps.mergeRow`/`SearchRenderProps.lookup` | additive·기존 위젯 불변 |
| 시드(공통코드) | `SEARCH_FIELD_EDITOR` +`lookup` 코드값 | additive·멱등 |

**L2 이전 방법**: 코드/소비 변경 0(전부 옵셔널). `ref_field_map` 미설정 화면은 종전대로 단일값 채움. 검색 lookup 을 쓰려면 컬럼 `searchEditor='lookup'` + ref* 설정(선택). DB 컬럼 추가는 dev `synchronize`/재시드가 흡수(§3.19). **통보**: 미발송 진행 묶음(0052~0107)에 합류해 함께 통보(발송은 사용자 지시 후).

## 5. 데이터
- `menu_columns.ref_field_map`·`menu_detail_columns.ref_field_map`(varchar·JSON·nullable). 멱등 시드 소유.
- 데모: lookup 컬럼이 있는 표본(`sample_doc.category` ref·0106)에서 ① 팝업이 대상 엔티티 화면대로 그려지는지 ② 동명 컬럼 자동 채움 ③ ref_field_map 한 건 ④ 검색 lookup 을 데모 시각으로 실증(死메타0).

## 6. 성공 기준 / 死메타0

- **K1 死메타0**: 대상 화면 메타가 있으면 팝업 컬럼·검색이 그 메타대로(2칸 아님)·없으면 fallback — 단위/데모 시각.
- **K2 死메타0**: `resolveLookupFill` 순수 단위(동명 매칭·ref_field_map 우선·없는 컬럼/필드 무시)·draft-grid 머지 1-undo(스냅샷 1개 단위)·데모 시각으로 여러 셀 실주입.
- **K3 死메타0**: `lookup` 검색 def 가 검색폼에 실제로 그려지고(빌더 드롭다운 노출·`isImplementedWidget`) 팝업 픽이 필터 값을 세팅 — 단위/데모 시각.
- 게이트: build·test·test:it·depcruise·dist·web .mjs·demo:check 전부 green. 화면 본질은 데모 시각(§5.2·사용자).
- 도메인 중립(§8.1): 새 코드·이름·시드에 특정 서비스 개념 0.

## 7. 리스크
- **resource_url 다대일**: 같은 `/data/:entity` 를 여러 메뉴가 가리키면 첫 매칭 화면을 쓴다. 보통 엔티티당 표준 화면 1개라 실害 낮음 — 다중이면 fallback 또는 첫 매칭(로그). 사용자 선택 UI 는 YAGNI.
- **팝업 화면이 무겁다**: 대상 엔티티 화면 컬럼이 많으면 팝업 그리드가 넓어진다 — `LOOKUP_FETCH_MAX`(1000) 상한·검색으로 좁힘 유지. 필요 시 팝업 전용 컬럼 축소는 후속.
- **채움 덮어쓰기**: 이미 값 있는 셀도 덮는다(명시 요구="동명이면 자동 입혀짐"). 충돌 확인 UI 는 제외.
- 화면 검증 한계(§5.2) — web-gate-blindspot 라 런타임 픽·머지·검색은 데모 시각이 최종.

## 8. 다음 단계 (구현 = /next·슬라이스는 게이트 판정 최대 단위·전 슬라이스 끝까지)
- **s1 구성 가능한 팝업**: 백엔드 화면 메타 by-resource(`findByResourceUrl`·`GET /menus/screen?resource=`) + web `fetchScreenMetaByResource`·`LookupModal` 메타 로드/fallback.
- **s2 다중 필드 채움**: `ref_field_map` 메타(ORM/도메인/매퍼/web/빌더 입력)·`resolveLookupFill` 순수 모듈·`EditRenderProps.mergeRow`+draft-grid 머지(1-undo)·`LookupModal.onPick` 행 전달·lookup 편집 셀 배선.
- **s3 검색 lookup 위젯**: `SearchFilter.lookup`/`SearchRenderProps.lookup`·`toSearchFilters` 채움·`lookup` 검색 def·`search-filters.tsx` 전달·`SEARCH_FIELD_EDITOR` 시드.
- **s4 빌더 연결**: 컬럼셋업 `ref_field_map` 입력·검색 lookup 지정 정리(ADR 0107 연장).
- **s5 데모 시각 검증**(사용자·fresh seed).
