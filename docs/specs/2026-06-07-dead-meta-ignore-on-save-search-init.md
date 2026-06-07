# 死 메타 정리 1차 — ignore_on_save(I-40)·search_init_val(I-41) 소생

> 날짜: 2026-06-07 · 상태: 설계 완료(구현 전) · 관련: [ADR 0040](../decisions/0040-dead-meta-revival-ignore-on-save-search-init.md)(결정·기각안·L2 통보)·STATUS I-40/I-41·[데모 하니스 스펙 §7](2026-06-07-demo-host-app-harness.md)(死 실증 스모크)

## 1. 목적

설정 칸은 있는데 런타임 적용이 0인 死 메타 2건을 **구현해서 살린다**(제거가 아니라 소생 — 결정은 ADR 0040).

- **I-40 `ignore_on_save`** — "그리드에 표시·편집은 하되 저장 payload에서 제외"가 실제로 동작하게.
- **I-41 `search_init_val`** — 화면 진입 시 검색폼·서버 조회에 초기값이 실제로 적용되게.

## 2. 범위

**포함**: 위 2건의 런타임 소비 구현 + 동작을 고정하는 단위 테스트 + `defs.tsx` readonly 타입 상단 주석 정돈.
**제외**: I-42(buttons.logic — 액션 프레임워크 건)·I-43(예약 메타) — STATUS 그대로 둔다. 메타 타입·HTTP 형상·스키마 변경 0. 빌더 UI 변경 0(설정 칸은 이미 있다).

## 3. 현 상태 실측 (2026-06-07 — 설계의 사실 기반)

### I-40 사슬 (메타는 전부 생존, 소비만 0)

| 단계 | 위치 | 상태 |
|------|------|------|
| DB·ORM | `menu-column.orm-entity.ts:55`·`menu-detail-column.orm-entity.ts:53` — `ignore_on_save` boolean default false | ✅ |
| 도메인·매퍼 | `platform/domain/model/menu-column.ts:47`·`menu.mapper.ts:46,83` | ✅ |
| HTTP 노출 | `packages/web/src/lib/api.ts:62` (`MenuColumn.ignoreOnSave`) | ✅ |
| 렌더 모델 매핑 | `columns.tsx` `toGridColumns` — **매핑 없음** | ❌ |
| 저장 payload 소비 | 전무 | ❌ (死) |

**저장 경로 전수**: 그리드 영속은 마스터(`server-grid-controls.tsx:102`)·master-detail 자식(`master-detail.tsx:199`) 둘 다 `commitGridRows`(admin-api.ts:111) 한 함수로 수렴하고, 행값 직렬화는 **`toWireValues`(columns.tsx:191) 단일 지점**을 공유한다. 서버 쪽 쓰기는 `grid_save_url`이 임의 URL이라 `/common-codes/bulk`·`/codes/:group/bulk`·`/data/:entity/bulk`(data.controller.ts:53) 등으로 분산되고, 어느 엔드포인트도 "어느 화면(menu) 메타로 저장 중인지"를 모른다.

`field-types/defs.tsx:538` readonly 타입 주석은 "저장 payload 제외는 ignoreOnSave 가 따로 결정"이라고 서술 — 현재는 그 결정 코드가 없어 거짓이며, 본 구현으로 사실이 된다(문구는 현재 사실형으로 정돈).

### I-41 사슬 (명세까지 전달되고 소비만 0)

`SearchFilter.initValue`(columns.tsx:119·171 — 메타 `searchInitVal` 매핑)는 만들어지지만 읽는 곳이 0이다:

| 소비해야 할 곳 | 위치 | 현재 |
|----------------|------|------|
| RSC 서버 조회 | `grid-screen.tsx:40` `collectFilters` — URL 키만 수집 | ❌ |
| 클라 URL 상태 기본값 | `server-grid-controls.tsx:75` — `parseAsString.withDefault('')` | ❌ |
| 검색폼 | `search-filters.tsx` — drafts 는 URL 확정값(values)에서만 | ❌ |
| 자식 초기 쿼리 | `master-detail.tsx:92` `initialQuery` — `filters: {}` | ❌ |

**검색 상태 권위**: 마스터=URL(nuqs `shallow:false` → RSC 재조회), 자식=로컬 state(클라 쿼리 `client-query.ts`) — 이원 구조라 적용 지점이 각각 필요하다.

## 4. I-40 설계 — 적용 지점 = 클라 `toWireValues` (한 곳·데이터 주도)

### 4.1 의미 확정

`ignore_on_save = true` 컬럼은 **그리드에 표시·편집되더라도 저장 payload(created/updated 행값)에서 제외**된다 — 읽기 전용 표시·계산/조인 표시 컬럼용. 이것은 **화면 동작 메타**(그 화면의 그리드가 저장을 어떻게 만드는가)이지 서버 입력 검증이 아니다. `false`/누락 = 기존처럼 전부 저장(기본 무해 — 기존 화면 동작 변화 0).

### 4.2 적용 지점 결정 (상세 근거는 ADR 0040)

**클라(`toWireValues`) 채택.** 마스터·자식 저장이 이 한 지점으로 수렴하고(§3.5 일원화), 백엔드 변경 0. 서버 적용은 (a) bulk 엔드포인트가 분산돼 있고 (b) 서버가 화면(menu) 컨텍스트를 모른다 — `ignore_on_save`는 **화면별** 컬럼 메타라 같은 엔티티를 두 화면이 다른 설정으로 가리키면 entity 키만으론 해석 불가 — 라는 구조적 난점으로 기각.

### 4.3 변경 내역

| 파일 | 변경 |
|------|------|
| `lib/grid/columns.tsx` | 읽기 `GridColumn`에 `ignoreOnSave: boolean` 필드 + `toGridColumns` 매핑 1줄. `toWireValues`가 직렬화 후 제외 함수를 호출하도록 확장 — columns 파라미터 구조 타입에 `ignoreOnSave?: boolean`, 3번째 옵셔널 인자 `idField?: string`(기존 호출 비파괴) |
| `lib/grid/types.ts` | 통합 `GridColumn`에 `ignoreOnSave?: boolean` 옵셔널 추가(부분집합 컴파일 가드 `_readColumnIsUnifiedSubset` 충족). **제외 순수 함수** `omitIgnoredOnSave(columns, values, idField?)` 추가 — non-JSX 모듈이라 단위 테스트 가능 |
| `components/data-grid/server-grid-controls.tsx:102` | `toWireValues(columns, values, idField)` 로 idField 전달 |
| `components/grid/master-detail.tsx:199` | 동일(`DETAIL_ID_FIELD`) — 자식(menu_detail_columns)도 같은 경로라 자동 동일 적용 |
| `lib/grid/field-types/defs.tsx:538` | readonly 주석을 현재 사실형으로 정돈(저장 제외는 ignoreOnSave 메타가 toWireValues 에서 결정) |

**idField 면제**: 행 식별값은 updated 분류·서버 식별에 필수라 `ignore_on_save`가 설정돼도 제외하지 않는다(오설정 무해화). 빌더 경고는 만들지 않는다(YAGNI).

**비적용 경로(의도)**: 빌더 셋업 그리드(column-setup 등)는 `toWireValues`를 쓰지 않고 손수 payload를 만든다 — 메타 편집 화면은 이 메타의 적용 대상이 아니다(자기 자신을 편집하는 화면).

## 5. I-41 설계 — initValue 단일 출처 + URL 권위

### 5.1 우선순위 규칙 (핵심)

1. **URL에 키가 존재하면(빈 문자열 `?key=` 포함) URL이 권위** — URL 공유·뒤로가기와 충돌 0.
2. **키 부재일 때만 initValue 적용.**
3. **명시 빈**: initValue 있는 칸을 사용자가 비우면 URL에 `?key=`(빈 값)를 남긴다 — 키 제거가 아니라. 키를 제거하면 기본값(initValue)이 되살아나 비울 수 없는 칸이 되기 때문.
4. **리셋 = 화면 기본 복귀**: initValue 재적용(없는 칸은 빈) — 정렬 리셋이 화면 기본 정렬로 돌아가는 것과 동형(§3.10). 합의 완료.
5. **다중 키 필터(between 류 2키)는 `keys[0]`(하한)에만 initValue 적용** — initValue 가 단일 문자열이므로 의미를 이렇게 고정한다. gte/lte/like/eq 는 키가 1개라 자연히 그 키.
6. 빈/누락(null) initValue = 기존처럼 빈 검색(기본 무해).

### 5.2 적용 지점 4곳 (전부 `SearchFilter.initValue` 하나에서 파생 — 흩지 않는다)

새 순수 모듈 **`lib/grid/search-init.ts`**(non-JSX — `client-query.ts`와 같은 테스트 패턴)에 합성 규칙을 모은다:

- `initialFilterValues(filters): Record<string,string>` — `keys[0]` → initValue(비null·비빈만).
- `mergeInitValues(urlParams, filters): Record<string,string>` — RSC 합성: 키 존재(빈 포함)=URL 그대로(빈 값은 필터 미적용), 부재=initValue. 반환은 유효 필터 값만.
- `resetPatch(filters): Record<string,string|null>` — initValue 있는 키→initValue, 없는 키→null.
- `clearedPatchValue(filter, key): string|null` — 비운 칸의 patch 값: 그 키에 initValue가 있으면 `''`(명시 빈), 없으면 null(키 제거 — 현행 유지).

| 적용 지점 | 변경 |
|-----------|------|
| `grid-screen.tsx` RSC 조회 | `collectFilters`를 `mergeInitValues` 사용으로 교체 — 서버 데이터와 폼 표시가 같은 초기값을 본다(메타 기본 정렬 defaultSort 와 같은 "한 쌍" 패턴) |
| `server-grid-controls.tsx` nuqs 파서 | 필터 키별 `withDefault` — `keys[0]`은 `initValue ?? ''`, 나머지 `''`. nuqs는 기본값과 같은 값을 URL에 쓰지 않으므로 초기 진입 URL이 깨끗하고, 리셋(initValue 복귀)도 URL 키 제거로 수렴 |
| `search-filters.tsx` 검색폼 | 디바운스/조회 patch에서 빈 드래프트를 `clearedPatchValue`로(명시 빈 vs 제거), 리셋을 `resetPatch`로(화면 기본 복귀). drafts 초기/동기화는 현행(values 추종) 유지 — values 에 이미 initValue 가 흘러든다 |
| `master-detail.tsx` 자식 | `initialQuery` filters를 `initialFilterValues(searchFilters)`로 시드 — 마스터 행 변경 시 재시드(현행 effect 그대로). 자식 리셋도 `resetPatch` 경유라 마스터와 의미 동일 |

**흐름 검증(설계 시점 추론)**: 초기 진입(URL 무) → RSC가 initValue로 조회 + nuqs 기본값으로 폼 표시 일치. 사용자가 initValue 칸 비움 → `?key=` → RSC는 키 존재라 initValue 안 덮음(필터 없음) → 폼도 빈 값 표시, 스냅백 없음. 뒤로가기/URL 공유 → URL이 권위라 그대로 재현. 리셋 → initValue 복귀 + URL 키 제거(기본값 수렴). 내보내기(fetchAllRows)·페이저는 nuqs filters를 그대로 쓰므로 initValue가 자동 반영.

## 6. 메타/계약 분석 (§8.3 — 비파괴)

- **타입·HTTP 형상·스키마·시드 형상 변경 0** — `ignoreOnSave`·`searchInitVal`·`SearchFilter.initValue`는 이미 공개 표면에 있던 필드고, 동작만 no-op→유효로 바뀐다. 엔드포인트·props 추가/제거 없음.
- **유일한 영향**: 소비측이 이 필드들을 이미 설정해 뒀다면(지금까지는 설정해도 무해) 포인터 업데이트 시 **행동이 생긴다** — 저장 payload에서 해당 컬럼이 빠지고, 검색 초기값이 적용된다. 이 활성화 공지를 ADR 0040에 기록하고 L2 통보 메모를 수록한다(§8.3 절차 — 호환 불가 변경은 아니지만 행동 변경 통보).
- `toWireValues` 시그니처는 옵셔널 인자 추가만(기존 호출 유효). 내부 경로 import는 계약 밖(§6)이지만 어차피 비파괴.

## 7. 성공 기준 (테스트 — 동작을 고정한다)

**web 단위** (`node --experimental-strip-types --test`, web/ 에서 — client-query.test.mjs와 같은 방식. 실행 명령을 PROGRESS/스펙 보고에 명시):

1. `types.test.mjs` 확장 — `omitIgnoredOnSave`: ① ignoreOnSave 컬럼이 created/updated 값에서 제외 ② idField는 ignoreOnSave여도 면제 ③ 미설정/false 컬럼은 전부 통과(기존 동작) ④ 컬럼 목록에 없는 키는 그대로(메타 밖 필드 보존).
2. `search-init.test.mjs` 신설 — `mergeInitValues`: ① 키 부재→initValue 적용 ② 키 존재(빈 문자열 포함)→URL 권위(initValue 무시) ③ initValue null/빈→미적용. `initialFilterValues`: between 류 keys[0]만. `resetPatch`: initValue 키→initValue·그 외→null. `clearedPatchValue`: initValue 유→`''`·무→null.

**기존 회귀 0**: `npm run build`·`npm test`(136)·`npm run test:it`(55)·`npm run depcruise`(0위반)·`demo:check`·dist 실재 — 전부 green 유지(backend 변경 0이라 영향 없음이 정상).

**데모 스모크 재확인(§5.2 — 구현 /next 의 보고 항목)**: 데모 하니스 스펙 §7 시나리오 4의 I-40·I-41이 "死 실증"→"정상 동작"으로 뒤집힌다:
- I-40: 빌더에서 컬럼에 설정 → 셀 수정·저장 → 네트워크 탭 저장 payload에 그 컬럼 **부재**.
- I-41: 컬럼에 초기값 설정 → 화면 재진입 → 검색폼·결과에 초기값 **적용** + URL 파라미터가 있으면 URL 우선 + 칸 비우기 가능(`?key=`) + 리셋=initValue 복귀.
보고에 "데모에서 확인함/안 함"을 명시한다.

## 8. 리스크

- **nuqs 기본값 동작 의존**: "기본값과 같은 값은 URL에서 제거(clearOnDefault)"·"`?key=` 빈 문자열 보존"은 nuqs 현 버전 동작 — 구현 시 실측으로 확인하고(§3.16), 어긋나면 파서 커스텀(serialize/parse)으로 같은 의미를 만든다.
- **빈 문자열 trim**: 현행 `collectFilters`는 `trim()` 후 truthy만 채택 — `?key=`(명시 빈)가 "필터 없음"으로 가는 것은 의도와 일치. `mergeInitValues`도 같은 규칙을 유지한다.
- **死 메타 재발 방지**: 이번 구현으로 I-40·I-41의 "설정 칸=동작" 등식이 성립 — 데모 스모크 시나리오가 상시 검증 지점으로 남는다.

## 9. 다음 단계

1. `/next`로 구현 — §4.3·§5.2 변경 내역 + §7 테스트 동시 작성.
2. 완료 게이트 전종 + 데모 스모크(I-40·I-41 시나리오) → STATUS I-40·I-41 줄을 "해결(날짜·커밋)"로 갱신, 데모 하니스 스펙 §7 시나리오 4 주석 갱신.
3. L2 채널에 ADR 0040 통보 메모 전달(사용자).
