# 메타 주도 플랫폼 고도화 — 커스텀 화면 규약 + 컬럼별 검색 + query 필터 계약 + 관리 빌더

- 날짜: 2026-06-03
- 단계: 1단계 — 어드민 메타 플랫폼 완성형(검색·화면종류·버튼·빌더)
- 관련: [ADR 0022](../decisions/0022-metadata-driven-platform-enhancement.md), [ADR 0021 계승](../decisions/0021-metadata-driven-admin-platform.md), [ADR 0019 진화](../decisions/0019-server-side-grid-query.md), [ADR 0018](../decisions/0018-admin-foundation-adoption.md), [ARCHITECTURE](../../ARCHITECTURE.md), [CLAUDE.md §3·§7](../../CLAUDE.md)
- 상태: 🟡 설계 완료 / 구현 전 — **다음 `/next` = Phase 1**

## 목적

ADR 0021 의 메타 주도 엔진(catch-all → `template` 레지스트리 → `GridScreen` → `DataGrid`, "코드 0" 증명 완료) 위에, 검증된 사내 메타 어드민의 "형식"을 우리 헥사고날 경계 안에서 **실제 동작까지** 끌어올린다:

- 단일 `q` 검색 → **메타 주도 컬럼별 검색**(검색창이 무엇을 검색하는지 보임).
- grid 단일 종류 → **커스텀 화면 규약**(전용 fetch/save·팝업도 같은 메타·DataGrid 소비).
- 미배선 버튼·룩업 → **버튼 메타 렌더(동작하는 것만)** + 룩업(트리거 시).
- 메타 편집 부재 → **메뉴 관리 빌더**(브라우저서 메타 풀 CRUD → 엔진 즉시 반영).

## 절대 경계 (ADR 0021 계승 — 협상불가)

- 메타는 **프론트 렌더 + 어느 계약 API 를 부를지**만 정의. `resource_url`/`save_url` = 각 도메인 모듈 손수 표준 계약 엔드포인트. **제네릭 백엔드 CRUD 엔진 없음.**
- 리스트 계약 envelope 고정: `GET …?<컬럼별 키>&sort&dir&page&size` → `{ items, total }`.
- 검색 **필드·연산자(op) 둘 다 백엔드 모듈 화이트리스트가 최종 권위**. 메타(`search_oper`)·클라가 보낸 값은 신뢰하지 않는다(ADR 0022 ④).
- 단일 테넌트. `authority`/`auth` 정의만, 강제 deferred=H.

## A. template 레지스트리 규약 + 커스텀 화면 (Phase 1)

- `templates: Record<string, ScreenTemplate>` 를 공식 규약화. 모든 template 컴포넌트는 동일 `TemplateProps { meta, searchParams }` 입력.
- **제네릭 화면**(코드 0): `template='grid'` → `GridScreen` 이 메타만으로 렌더. 새 표 화면 = `menus`+`menu_columns` 행.
- **커스텀 화면**: `template=<커스텀키>` → 전용 컴포넌트 1개 코딩 + 레지스트리 1줄 등록. **같은 `menu_columns` 메타 + 같은 `DataGrid` 소비**(컬럼·검색·그리드 메타 주도) + 전용 fetch/save·버튼·팝업·검증 추가.

## B. 메타 주도 컬럼별 검색 (Phase 1)

- `search_rank != null` 컬럼마다 입력칸 1개를 `search_rank` 오름차순으로 렌더. 각 칸에 `term` 라벨(무엇을 검색하는지 노출).
- 위젯 분기 = 기존 **`variant`** 재사용(`search_editor` 별도 필드 안 만듦, §3.5). 프론트 위젯 레지스트리(키→입력 컴포넌트) 코드 한 곳.
- **Phase 1 활성 위젯**: `text·number·date·boolean`. `range`/`dateRange` = 두 입력(하한·상한)→`field_gte`/`field_lte`. `select`(공통코드)·`ref_*` 룩업·tree = **Phase 4 활성**(지금 미렌더).
- 현재 단일 q + `hasSearchable` boolean 토글을 대체.

## C. 리스트 계약 진화 — query 필터 배열 (Phase 1, ADR 0019 진화)

- 공유 `src/shared/query/grid-query.ts`:
  - 입력 계약에 **`filters: GridFilter[]`** 추가(`GridFilter = { field: string; op: string; value: string | number }`). 각 필터 AND 결합.
  - `GridQueryOptions.searchFields: (keyof T)[]` → **`filterable: Record<string, { op: string; extract: (row: T) => string | number }>`** 로 진화(필드별 허용 op 1개 + 값 추출기를 모듈이 소유).
  - `applyGridQuery` 가 필터 배열을 처리(화이트리스트에 없는 field 무시, op 는 화이트리스트 것으로만 적용). `sort/dir/page/size`·`{ items, total }` 불변.
- **와이어 인코딩 = 컬럼별 URL 키**: `?brandName=아디다스&searchVolume_gte=1000&sort=…&page=…`. 검색 컬럼 1개=URL 키 1개(range 는 2개). nuqs 키 = 컬럼 name(±`_gte`/`_lte`).
- recommendation 첫 적용: `RANKED_BRAND_GRID_OPTIONS` 의 `searchFields` → `filterable`(brandName: like, normalizedKey: like, searchVolume: gte, sourceCount: gte 등 — 모듈 소유·메타와 동기화).
- 곁다리: `data-grid` 고정 높이(`max-h-` → `h-`).

## D. 메뉴 관리 빌더 (Phase 3 — 손수, 메타 풀 CRUD, 첫 폼)

- `/settings/menus` 손수 라우트. 사이드바 "설정>메뉴 관리".
- **목록**: 메뉴(트리)·메뉴명·아이콘·경로(path/template)·정렬순서·숨김·작업(편집/삭제) + 메뉴추가·캐시초기화 버튼.
- **편집 폼 탭** `[메뉴 / 컬럼셋업 / 검색설정 / 그리드설정 / 버튼설정]`(상세=master-detail deferred):
  - 메뉴: 부모·label·rank·menu_type(MENU|SCREEN)·template·resource_url·save_url·icon·visible·page_size·id_field.
  - 컬럼셋업: `menu_columns` 마스터(순위·name·term·col_type·size).
  - 검색설정: search_rank·variant·search_oper·search_init_val·ref_*(ref_* 는 Phase 4 입력).
  - 그리드설정: grid_rank·grid_width·grid_align·grid_editor·grid_format.
  - 버튼설정: `menu_buttons`(action·text·icon·style·target·auth).
- **메타 풀 CRUD**: 기존 platform CRUD API 호출 → Redis 무효화 → 엔진 즉시 반영. 폼 = react-hook-form + zod(첫 폼 패턴·재사용 자산). 문구 `lib/messages.ts`.
- **제외 컬럼**(ADR 0022 ⑦): resource_type/resource_name(엔티티 바인딩)·routing_type·fixed_columns·title_field/desc_field·멀티테넌트 — 제네릭 CRUD 안 하므로 무의미, 폼·메타에서 제외.

## E. 버튼 메타 → 툴바/행 버튼 (Phase 2 — 동작하는 것만)

- `menu_buttons`(이미 `ScreenMeta.buttons`) → 툴바(`target=toolbar`)·행(`target=row`) 렌더. `action` 키 → 프론트 핸들러 레지스트리(코드 한 곳). `style`·`icon`·`text` 메타 주도.
- **동작 없는 버튼 금지**: 실제 핸들러 있는 것만 시드·렌더.
  - **Phase 2 활성(읽기)**: `refresh`(`router.refresh()`)·`export`(현재 데이터 내보내기). 게이트는 *눌러서 동작* 증명.
  - **`save`·`delete`·`add`(쓰기)는 미시드** — `save_url`(행 쓰기 계약)이 생기는 첫 도메인 쓰기 화면 트리거 때 활성(F 의 별개 항목).

## F. 룩업/참조 + 마스터-디테일 (Phase 4)

- `ref_*`(ref_type·ref_url·ref_label_field·ref_value_field) → select(공통코드)·팝업(품목검색류 resource-popup)·tree 실제 위젯. `common_code`(enum) 도입. B 의 select/룩업 위젯 활성.
- `menu_details`/마스터-디테일 화면.
- **(별개 항목, 트리거 시) 도메인 데이터 행 쓰기**: `save_url` 로 행 저장·삭제하는 도메인 데이터 CRUD — **빌더 메타 CRUD(Phase 3)와 다른 별개 계약**. 첫 도메인 쓰기 화면 때 트리거, E 의 write 버튼 활성. (Phase 4 필수 아님, 트리거-주도.)

## 빌드 순서 (각 = /next 1회 + 실 브라우저 게이트. Phase 정의 상호 배타 — "수정·삭제" 중복 없음)

| Phase | 내용 | 게이트(실 브라우저) |
|---|---|---|
| **1** | A(레지스트리 규약+커스텀 규약) + B(컬럼별 검색) + C(query 필터 배열·`filterable` 화이트리스트·recommendation 적용·컬럼별 URL 키) + 곁다리 고정 높이 | `/brands` 가 컬럼별 검색 실렌더·동작(검색창이 무엇을 검색하는지 보임, 네트워크에 컬럼별 키 나감)·정렬/페이징 유지·행 적어도 그리드 높이 고정 |
| **2** | E 버튼 — `refresh`·`export` 만 시드·활성(읽기) | 툴바 새로고침=서버 재조회, 내보내기=실제 다운로드를 *눌러서* 일으킴(동작 없는 버튼 0) |
| **3** | D 빌더 — `/settings/menus` 메타 풀 CRUD(목록+생성+수정+삭제, 4탭, 첫 폼) | 브라우저서 메뉴/컬럼/버튼 생성·수정·삭제 → 캐시 무효화 → 엔진 화면 즉시 반영 |
| **4** | F 룩업(ref_*/공통코드/팝업/tree, B select 활성) + master-detail. (별개·트리거: 도메인 행 쓰기 `save_url`+E write 버튼) | 룩업 위젯·팝업 실동작, 마스터-디테일 렌더 |

> **Phase 모순 해소**: 빌더 메타 수정·삭제 = Phase 3 단일 귀속. Phase 4 = 룩업 + master-detail(+트리거 시 도메인 행 쓰기). "수정·삭제"를 두 Phase 가 중복 소유하지 않는다.

## 데이터 모델 변경 (없음 — 기존 메타 필드 활성화)

ADR 0021 의 `menus`/`menu_columns`/`menu_buttons` 스키마를 **그대로 사용**한다(새 컬럼 없음). 이미 정의만 돼 있던 `variant`·`search_oper`·`search_rank`·`menu_buttons`·`ref_*` 를 **렌더·동작에 연결**할 뿐이다. (common_code 테이블은 Phase 4 트리거 시 신설.)

## 성공 기준 (테스트)

- **단위(백엔드)**: `applyGridQuery` 필터 배열 — AND 결합·화이트리스트 없는 field 무시·op 화이트리스트 적용·range gte/lte·빈 필터=무동작(기존 동작 보존). recommendation `filterable` 적용.
- **단위(프론트)**: 컬럼 메타 → 검색 위젯 매핑(variant→위젯), URL 키 인코딩(range→_gte/_lte), 버튼 메타 → 핸들러 매핑.
- **통합**: `/recommendations/brands` 컬럼별 필터(brandName like·searchVolume gte) 라이브 curl. platform 메타 CRUD → 캐시 무효화 즉시 반영(기존 통합 유지).
- **실 브라우저 게이트**: 각 Phase 표의 게이트(mock green 은 증명 아님).

## 리스크 / 미결정

- op 이중 소유의 동기화(메타↔백엔드)는 모듈 소유자 책임 — 빌더 검색설정 탭에서 변경한 op 가 백엔드 화이트리스트와 어긋나면 백엔드가 권위(안 먹힘). Phase 3 빌더 UI 에 "이 op 는 백엔드가 지원해야 동작" 힌트 고려(백로그).
- `export` 형식(csv 등)·범위(현재 페이지 vs 전체)는 Phase 2 에서 확정.
- 커스텀 화면 첫 사례(품목검색류)는 아직 없음 — 규약만 세우고 첫 커스텀은 그 요구가 설 때.

## 비범위 / 다음 (트리거 충족 시)

- `common_code`/enum 룩업·`form` 템플릿(생성·수정 화면 제네릭화)·인증(H)·도메인 데이터 행 쓰기 계약(`save_url`).
- 차트·다단계 폼 등 비-그리드 화면 = 해당 `template` 컴포넌트 코딩 후 레지스트리 등록(이후 config).
