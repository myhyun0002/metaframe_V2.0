# ADR 0022 — 메타 주도 플랫폼 고도화 (커스텀 화면 규약 + 컬럼별 검색 + query 필터 계약 + 관리 빌더)

- 상태: 채택됨 · **⑤ 버튼 개정(2026-06-06): 버튼 전면 메타화 + 4분면 위치 — 아래 "개정 1" 절 참조** · **개정 2(2026-06-06): 버튼 action/style·아이콘·템플릿 선택지 공통코드화 + cache-clear 액션 — 아래 "개정 2" 절 참조** · **개정 3(2026-06-06): 아이콘 = lucide 전체 동적 검색 피커(ICON 코드그룹 폐기) — 아래 "개정 3" 절 참조**
- 날짜: 2026-06-03
- 관련: [0021 메타 주도 어드민 플랫폼(계승)](0021-metadata-driven-admin-platform.md), [0019 서버사이드 그리드 쿼리(필터 배열로 진화)](0019-server-side-grid-query.md), [0018 어드민 파운데이션](0018-admin-foundation-adoption.md), [ARCHITECTURE §4·§5](../../ARCHITECTURE.md), [CLAUDE.md §3·§7](../../CLAUDE.md), [스펙](../specs/2026-06-03-metadata-driven-platform-enhancement.md)
- 레퍼런스(실측 확인): [Kiranism next-shadcn-dashboard-starter](https://github.com/Kiranism/next-shadcn-dashboard-starter)(컬럼 `meta.variant` 필터·필터 키=컬럼 id), [vue-vben-admin](https://github.com/vbenjs/vue-vben-admin)(컴포넌트 문자열키 레지스트리·셀/폼 스키마·ApiSelect)

## 맥락

ADR 0021 로 메타 주도 플랫폼의 뼈대가 섰다: `menus`/`menu_columns`/`menu_buttons` DB 메타 + 단일 catch-all 제네릭 엔진(`[[...slug]]`→`template` 레지스트리→`<GridScreen>`→`DataGrid`). 사이클1(platform 백엔드)·사이클2(엔진+브랜드 랭킹 "코드 0" 증명)가 구현 완료다.

그러나 검증된 사내 메타 어드민(vben 계열)의 "형식"에 비하면 아직 절반이다. 현재 한계:

- **검색이 단일 `q`** — `menu_columns` 에 `search_rank`·`variant`·`search_oper` 가 *정의만* 돼 있고, 실제론 프론트가 단일 검색창 1개를 띄워 백엔드 `RANKED_BRAND_GRID_OPTIONS.searchFields` 전 칼럼에 부분일치할 뿐이다. 메타의 검색 선언이 화면에 반영되지 않는다("설정했는데 안 먹힌다").
- **화면 종류가 grid 하나** — `template` 레지스트리가 `{grid: GridScreen}` 단일 항목. 전용 fetch/저장/팝업이 필요한 *커스텀 화면*을 어떻게 추가하는지 규약이 없다.
- **버튼·룩업이 미배선** — `menu_buttons`·`ref_*` 메타는 오지만 렌더/동작이 없다.
- **빌더 부재** — 메타를 편집할 관리 화면이 없어, 새 화면을 메타 행으로 만들려면 psql/seed 를 손대야 한다.

ADR 0021 의 절대 경계(메타 주도 프론트 렌더 채택·백엔드 제네릭 데이터접근 기각, 단일 테넌트)는 **그대로 계승**한다. 이 ADR 은 그 경계 안에서 검색·화면 종류·버튼·빌더를 실제 동작까지 끌어올린다. ADR 0021 의 결정 중 **단일 `q` 검색 부분만 이 ADR 이 컬럼별 필터 배열로 진화**시키며, 0021 본문의 나머지는 전부 유효하다.

두 레퍼런스를 재확인했다:
- **Kiranism**: 컬럼 `meta.variant` 닫힌 enum 이 필터 위젯 단일 분기점, **URL 상태의 필터 키 = 컬럼 id**(nuqs). → 우리 컬럼별 URL 키 인코딩의 근거.
- **vben**: 컴포넌트 문자열키→프론트 레지스트리 매핑(=`template` 정체), 폼 스키마(fieldName/component/rules(zod)), 전역 셀/액션 레지스트리. → 커스텀 화면 규약·빌더 폼·버튼 레지스트리의 근거.

## 결정

### ① template 레지스트리 = "화면 종류 → 컴포넌트" 단일 출처 + 커스텀 화면 규약 (A)

- 기존 `web/components/grid/template-registry.tsx` 의 `templates: Record<string, ScreenTemplate>`(`{ grid: GridScreen }`)를 **공식 규약**으로 명문화한다. 메타의 `menus.template` 문자열이 이 레지스트리의 키이고, 값이 그 화면을 그리는 React 컴포넌트다(vben 컴포넌트-문자열-키 트릭의 우리 버전).
- **모든 template 컴포넌트는 동일 입력 `TemplateProps { meta, searchParams }` 를 받는다**(제네릭 엔진이 종류를 모른 채 위임할 수 있게). 모르는 `template` → §7.6 친절 실패.
- **커스텀 화면 규약**: `template=<커스텀키>` 인 화면은 전용 컴포넌트를 **한 번 코딩**해 레지스트리에 한 줄 등록한다. 커스텀 화면도 **반드시 같은 `menu_columns` 메타 + 같은 `DataGrid` 를 소비**하며(컬럼·검색·그리드는 메타 주도 그대로), 그 위에 전용 fetch/save·버튼·팝업(예: 품목검색)·검증 로직만 추가한다.
- 원칙: **새 `grid` 화면 = 메타 행 추가(코드 0). 새 *종류* 의 화면 = 컴포넌트 1개 코딩 + 레지스트리 1줄, 이후 같은 종류는 다시 config.** (ADR 0021 ⑦ 의 정직한 적용범위 그대로.)

### ② 메타 주도 컬럼별 검색 (B) — 단일 q 대체

- 검색 가능 컬럼(`search_rank != null`)마다 입력칸 1개를 **`search_rank` 오름차순**으로 렌더한다. 각 입력칸은 그 컬럼의 `term`(용어 라벨)을 달아 **"무엇을 검색하는지" 화면에 보이게** 한다(현재 단일 q + `hasSearchable` boolean 토글을 대체).
- 위젯 종류는 컬럼의 검색 위젯 메타로 분기한다. **기존 `variant`(`text|number|range|date|dateRange|boolean|select|multiSelect`) 필드를 그대로 재사용**한다 — 브리프의 `search_editor` 는 이 `variant` 와 동일물이므로 **중복 필드를 새로 만들지 않는다**(§3.5 기능 일원화). 위젯 레지스트리(키→입력 컴포넌트)는 프론트 코드 한 곳에 두고 메타는 키만 참조한다(§3.5).
- **Phase 1 활성 위젯**: `text·number·date·boolean`. **`select`(공통코드)·룩업(`ref_*`)·tree 는 Phase 4(F) 트리거 때 활성** — Phase 1 엔 그리지 않는다(common_code 미도입). range/dateRange 는 한 컬럼이 두 입력(하한·상한)을 띄워 `field_gte`/`field_lte` 두 URL 키를 만든다.

### ③ 리스트 계약 진화 — 단일 q → query 필터 배열 (C, ADR 0019 진화)

- **내부 계약**을 단일 `q` 에서 **필터 배열 `GridFilter[] { field, op, value }`** 로 확장한다. 공유 `src/shared/query/grid-query.ts` 의 `applyGridQuery` 가 이 배열을 처리하도록 진화하고(각 필터를 AND 결합), `GridQueryOptions` 의 `searchFields: (keyof T)[]` 를 **`filterable: Record<field, { op, extract }>`** 화이트리스트로 바꾼다(필드별 허용 연산자 1개 + 값 추출기를 모듈이 소유). 기존 `sort/dir/page/size` 와 `{ items, total }` envelope 은 불변.
- **와이어 인코딩 = 컬럼별 URL 키**(Kiranism 동형, ADR 0021 "필터 키=컬럼 id"). 예: `?brandName=아디다스&searchVolume_gte=1000&sort=…&dir=…&page=…&size=…`. 검색 가능 컬럼 1개 = nuqs 키 1개(range 는 `_gte`/`_lte` 2개). 단일 `query=[{…}]` JSON 파라미터는 기각(URL 지저분·nuqs JSON 파싱·op 클라 전송 부담).
- recommendation `/recommendations/brands` 가 첫 적용(brandName like·normalizedKey like·searchVolume/sourceCount gte 등, 모듈 화이트리스트 소유). 다른 모듈은 자기 read API 에서 같은 프리미티브를 재사용한다(화면마다 안 짠다).

### ④ 검색 연산자(op)의 이중 소유 — "메타 선언 / 백엔드 소유" (협상불가)

검색 op 가 **두 곳에 존재**한다. 이 관계를 못박지 않으면 `search_rank` 처럼 "설정했는데 안 먹힌다" 가 op 에서 재발한다.

- ① **프론트 `menu_columns.search_oper`(선언)**: 검색 *위젯의 모양*과 *URL 키 인코딩*을 결정한다. 예: `between` → range 위젯 2칸 → `field_gte`/`field_lte` 두 키. 이건 프론트가 "어떤 입력을 그리고 어떤 파라미터로 보낼지"를 정하는 선언일 뿐이다.
- ② **백엔드 `filterable[field].op`(권위)**: 실제로 그 필드를 *어떤 연산자로 거를지*의 최종 권위다. 백엔드는 **클라이언트가 보낸 op 도, 메타가 선언한 op 도 신뢰하지 않고** 자기 화이트리스트의 op 로만 필터를 구성한다(필드명·연산자 둘 다 화이트리스트 통과분만).
- **일치 책임**: 두 곳의 op 는 일치해야 하며(같은 필드를 같은 의미로), **최종 권위는 항상 백엔드**다. 메타와 백엔드 화이트리스트의 동기화는 **그 모듈 소유자의 책임**이다(ADR 0021 ① "search_*/sort_* 는 선언일 뿐, 허용 필드는 백엔드 소유"의 op 버전). 메타가 백엔드 쿼리를 자동 생성하지 않는다 — 헥사고날 경계.

### ⑤ 버튼 메타 → 툴바/행 버튼 + 동작 없는 버튼 금지 (E)

- `menu_buttons`(이미 `ScreenMeta.buttons` 로 엔진에 옴)를 `DataGrid` 툴바(`target=toolbar`)·행(`target=row`)에 렌더한다. `action` 키(`export|add|delete|save|refresh|custom`)→**프론트 핸들러 레지스트리**(코드 한 곳) 매핑. `style`(primary|default|danger)·`icon`·`text` 메타 주도.
- **동작 없는 버튼 금지**(§7.5 즉각 피드백·CLAUDE 단순성): 버튼은 *실제 동작하는 핸들러가 있을 때만* 메타에 시드·렌더한다.
  - **Phase 2 활성**: `refresh`(RSC `router.refresh()` 서버 재조회)·`export`(현재 화면 데이터 내보내기) — **읽기 전용, 지금 바로 동작**. Phase 2 게이트는 이 둘로 *실제 눌러서 동작*을 증명한다.
  - **`save`·`delete`·`add`(쓰기)는 비활성·미시드**: `menus.save_url`(행 저장·삭제 계약)이 생기는 트리거 = **첫 도메인 쓰기 화면**이 설 때 그 화면에서 활성한다. 그 전엔 메타에 넣지 않아 "눌러도 아무것도 안 하는 버튼"을 만들지 않는다.

### ⑥ 메뉴 관리 빌더 — 손수 코딩, 메타 풀 CRUD, 첫 폼 (D)

- `/settings/menus` 손수 라우트(사이드바 "설정>메뉴 관리"). **메타를 편집하는 화면은 메타에 의존할 수 없으므로 손수 코딩**한다 — 빌더는 코드, 빌더의 산출물 화면은 config(ADR 0021 ⑥ 예외 그대로).
- **목록**(메뉴 그리드): 메뉴(트리)·메뉴명·아이콘·경로(=path/template)·정렬순서·숨김·작업(편집/삭제) + **메뉴추가**·**캐시초기화** 버튼.
- **편집 폼 탭**: `[메뉴 / 컬럼셋업 / 검색설정 / 그리드설정 / 버튼설정]`. 상세(master-detail)는 deferred.
  - 메뉴 탭: 부모·이름(label)·순위(rank)·메뉴타입(MENU|SCREEN)·template·resource_url·save_url·icon·visible·page_size·id_field.
  - 컬럼셋업: `menu_columns` 마스터(순위·name·term·col_type·size).
  - 검색설정: 검색 컬럼 부분집합(search_rank·variant·search_oper·search_init_val·ref_* — ref_* 는 Phase 4 입력).
  - 그리드설정: 표시 컬럼(grid_rank·grid_width·grid_align·grid_editor·grid_format).
  - 버튼설정: `menu_buttons`(action·text·icon·style·target·auth).
- **메타 풀 CRUD**(생성·수정·삭제): platform CRUD API(이미 존재)를 호출 → Redis 캐시 무효화 → 엔진 화면 즉시 반영. 폼 = **react-hook-form + zod**(리포 첫 폼 패턴, 재사용 자산). 문구는 `lib/messages.ts` 단일 출처.

### ⑦ 빌더에서 제외하는 참조-스키마 컬럼 (이유 명기)

사내 참조 스키마(vben 계열)의 일부 컬럼은 우리가 **제네릭 백엔드 CRUD 를 하지 않으므로 무의미**하다 — 빌더 폼·메타에서 제외한다:

- `resource_type=ENTITY`·`resource_name`(엔티티 이름): 참조는 "이 테이블을 제네릭으로 읽고 쓴다"는 바인딩인데, 우리는 `resource_url`(각 모듈 손수 계약 엔드포인트)이 곧 계약이라 엔티티 바인딩이 필요 없다.
- `routing_type`: 우리는 internal(Next 라우트) 고정.
- `fixed_columns`(고정 컬럼 수)·`title_field/desc_field`: 마스터-디테일/레이아웃 전용 → `menu_details` deferred 로 흡수.
- 멀티테넌트(`domain_id` 등): 단일 테넌트(ADR 0021 계승).

## 빌드 순서 (각 사이클 = /next 1회 + 실 브라우저 실측 게이트. Phase 정의는 서로 배타적 — 중복 없음)

### Phase 1 — 엔진/메타 고도화 (A + B + C)
- A: template 레지스트리 규약 명문화 + 커스텀 화면 규약(문서·타입 경계).
- B: 메타 주도 컬럼별 검색(`search_rank` 순 입력칸, `variant` 별 위젯[text·number·date·boolean], `search_oper`, 검색 대상 라벨 노출).
- C: 단일 q → query 필터 배열(공유 `applyGridQuery` 확장 + `filterable` 화이트리스트, recommendation 첫 적용, 컬럼별 URL 키).
- 곁다리: `data-grid` 고정 높이(`max-h-[calc(100vh-18rem)]` → 고정 `h-`, 행이 적어도 그리드가 안 쪼그라듦).
- **게이트(실 브라우저)**: `/brands` 가 컬럼별 검색을 실제 렌더·동작(검색창이 무엇을 검색하는지 보이고, 네트워크에 컬럼별 키가 나감)·정렬/페이징 유지·행 적어도 그리드 높이 고정 스크린샷.

### Phase 2 — 버튼 (E)
- `menu_buttons` → 툴바/행 버튼 렌더(action→핸들러). **`refresh`·`export` 만 시드·활성**(읽기 전용, 실제 동작). `save`·`delete`·`add` 는 미시드(쓰기 계약 트리거 전).
- **게이트**: 툴바의 새로고침이 서버 재조회를, 내보내기가 실제 다운로드를 *눌러서* 일으킴 스크린샷. (동작 없는 버튼 0개.)

### Phase 3 — 빌더 (D)
- `/settings/menus` 메타 풀 CRUD(목록+생성+수정+삭제, 컬럼/검색/그리드/버튼 탭, 첫 react-hook-form+zod 폼). 사이드바 "설정>메뉴 관리" 노출.
- **게이트**: 브라우저서 메뉴/컬럼/버튼 **생성·수정·삭제** → 캐시 무효화 → 엔진 화면(예: `/brands`)에 **즉시 반영** 실측(Phase1·2 로 설정한 메타가 실제 동작하므로 "설정 저장→화면 반영"이 측정 가능).

### Phase 4 — 룩업 + 마스터-디테일 (F)
- `ref_*`(ref_type·ref_url·ref_label_field·ref_value_field) → select(공통코드)·팝업(품목검색류 resource-popup)·tree 실제 위젯 + `common_code`(enum) 도입 + B 의 `select`/룩업 위젯 활성.
- `menu_details`/마스터-디테일 화면.
- **(별개 항목, 트리거 시) 도메인 데이터 행 쓰기**: `save_url` 로 행 저장·삭제하는 *도메인 데이터 CRUD* 는 **빌더의 메타 CRUD(Phase 3)와 명확히 다른 것**이다 — 별개 계약(각 모듈 손수 `save_url`)이고 첫 도메인 쓰기 화면이 설 때 트리거된다. 이때 E 의 `save`·`delete`·`add` 버튼도 활성한다. (Phase 4 의 필수 항목이 아니라 트리거-주도 항목.)

> **Phase 모순 해소**: 빌더의 메타 수정·삭제 = **Phase 3**(메타 풀 CRUD)에 단일 귀속. Phase 4 는 룩업 + 마스터-디테일만 필수로 갖고, "도메인 데이터 행 수정·삭제"는 빌더 메타 CRUD 와 구분된 **별개 계약·트리거 항목**으로 분리해 둔다. 어느 Phase 도 "수정·삭제"를 중복 소유하지 않는다.

**Deferred(트리거 충족 시)**: `common_code`/enum 룩업·`form` 템플릿(생성·수정 화면을 제네릭으로)·인증(`authority`/`auth` 강제 = H)·도메인 데이터 행 쓰기 계약(`save_url`).

## 결과

- 검색이 메타 주도 컬럼별로 동작(op 는 백엔드 권위), 화면 종류가 grid+커스텀으로 확장 가능(레지스트리 규약), 버튼·빌더가 실제 동작 → **"새 grid 화면=메타행 / 새 종류=컴포넌트1개+config" + 메타를 브라우저서 편집**이 완성된다.
- ADR 0021 **계승**(절대 경계·데이터 모델·엔진 그대로). 0021 의 단일 `q` 검색만 이 ADR 이 컬럼별 필터 배열로 진화. ADR 0019 의 서버사이드 쿼리 계약을 필터 배열로 확장.
- 헥사고날 경계 유지: 제네릭 백엔드 데이터접근 없음, op·필드 화이트리스트 백엔드 소유, platform 은 메타만.

## 대안 / 기각

- **단일 `query=[{field,op,value}]` JSON 파라미터(op 클라 전송)**: 브리프 문구에 가깝지만 URL 지저분·nuqs JSON 파싱·백엔드가 field+op 둘 다 검증 부담. 기각 — 컬럼별 URL 키(Kiranism 동형, op 는 백엔드 화이트리스트 소유)가 더 단순·안전.
- **`search_editor` 새 필드 추가**: 기존 `variant` 와 동일물 → §3.5 위반. 기각, `variant` 재사용.
- **버튼 전부(save/delete 포함) 즉시 시드**: 쓰기 계약(`save_url`)이 없어 "눌러도 안 되는 버튼" 발생. 기각 — read 버튼만 활성, write 버튼은 트리거 시.
- **빌더 생성 전용 먼저(수정·삭제 Phase 4)**: "설정 저장→화면 반영" 왕복 증명이 약함. 사용자 결정으로 Phase 3 메타 풀 CRUD.
- **ADR 0021 본문 직접 수정**: 0021 은 채택·구현 완료라 소급 수정은 기록을 흐린다. 기각 — 새 ADR 0022 가 계승·진화, 0021 의 단일 q 만 한 줄로 "0022 가 진화" 표기.

---

## 개정 1 (2026-06-06) — ⑤ 버튼 전면 메타화 + 4분면 위치 (사용자 확정)

⑤의 "버튼 메타 → 툴바/행 버튼"을 다음으로 대체한다(구현 완료):

- **그리드 레벨 버튼은 전부 `menu_buttons` 메타** — add(행추가)·delete(선택삭제)·save(커밋)·export·refresh 전부 프론트 핸들러 레지스트리(`web/lib/grid/buttons.ts`)에 연결되고, DraftGrid 의 내장 버튼(allowAdd/allowDelete 하드코딩·writeContract 자동 저장버튼)은 제거됐다. **메타에 버튼이 없으면 그 그리드는 버튼 0개**고 행추가/삭제/복제 능력도 같이 닫힌다(읽기 전용 그리드가 DB 행으로 표현됨).
- **위치 = 4분면**: `menu_buttons.target('toolbar'|'row')` 폐기 → **`position`('top-left'|'top-right'|'bottom-left'|'bottom-right')**. 그리드 묶음(검색폼·표·페이저) 기준 상단 바(top-*)는 검색폼과 표 사이, 하단 바(bottom-*)는 페이저 아래. 같은 위치는 rank 순. 위치 값은 공통코드 그룹 **BUTTON_POSITION**(빌더 드롭다운 DB 열거 — A2 패턴).
- **'row'(행 내 버튼) 제거(사용자 확정)**: 렌더러 0·시드 0·핸들러 0 인 죽은 설정값이라 폐기. 행 내 버튼이 실수요로 등장하면 별도 차원(예: 버튼 컬럼 타입)으로 재설계한다 — `position` 값을 늘리는 식으로 우겨넣지 않는다.
- **동작 없는 버튼 금지 유지**: 핸들러 미등록 action(custom)·조건 미충족 action(save=writeContract 없음·export/refresh=크롬 없음)은 액션별 노출 룩업(ACTION_UI)이 데이터로 거른다(분기 사다리 없음).
- **손수 화면(빌더 셋업 등)의 버튼도 같은 체계** — 코드 정의 스펙(`draftGridButtons('add','duplicate','delete','save')`)이 같은 4분면 바로 그려진다(§3.5 일원화). duplicate 는 메타 enum 이 아닌 코드 전용 액션.
- 영향: `버튼설정` 빌더 탭의 위치 드롭다운이 BUTTON_POSITION 코드(한국어 description)로 바뀌었고, 기존 화면 시드(brands·demo·test·codes)가 행추가/삭제(top-left)·저장(top-right)·내보내기(bottom-right) 메타 행으로 이전됐다(하드코딩 시절 보이던 버튼 회귀 0).

---

## 개정 2 (2026-06-06) — 빌더 선택지 전면 공통코드화 + cache-clear 액션 (구현 완료)

원칙을 못박는다: **"선택지 목록·표시 라벨 = DB 공통코드 / 실제 동작·렌더·컴포넌트 매핑 = 코드"**. 목록은 DB 가 권위고, 코드는 구현 게이트로 "동작/구현 없는 선택지"를 빌더에서 거른다(동작 없는 버튼 금지의 일반화).

- **버튼 동작 = 코드그룹 `BUTTON_ACTION`**(add·delete·save·refresh·export·cache-clear·custom): 빌더 action 드롭다운이 이 그룹을 열거하되 프론트 핸들러 레지스트리(`hasHandler`)를 통과한 코드값만 노출한다(custom 은 핸들러가 없어 미노출=의도). 백엔드/프론트의 action 닫힌 union 은 열린 문자열로 완화 — 목록 권위가 DB 로 옮겨졌으므로 코드의 enum 이중 정의를 없앤다. duplicate 는 코드 전용 액션 유지(개정 1).
- **버튼 스타일 = 코드그룹 `BUTTON_STYLE`**(primary·default·danger): 목록·한국어 라벨은 DB, 코드값→shadcn variant 시각 매핑은 코드(`STYLE_VARIANT` — 매핑 없는 키는 중립 폴백).
- **아이콘 = 코드그룹 `ICON`**(name=lucide 키·description=한국어): 빌더(메뉴 폼·버튼셋업)의 아이콘 선택이 `icon-combo`(옵션마다 lucide 미리보기+라벨)로 바뀌고, 렌더는 `DynamicIcon` 이 정적 매핑(자주 쓰는 키) → lucide 전체 지연 로드(kebab→PascalCase) 순으로 해석한다 — **새 아이콘 = ICON 행 추가만으로 선택·표시(코드 0)**. 못 찾는 키는 셸=기본 아이콘·버튼/콤보=생략·셀=원시값+title 안내. `icon-combo` 는 그리드 필드 타입으로도 등록(GRID_COLUMN_EDITOR 코드값 합류).
- **내장 템플릿 = 코드그룹 `SCREEN_TEMPLATE`**(grid): 목록·라벨은 DB, 노출은 template-registry 구현 게이트(클라 키 목록) 통과분만. **menuType(MENU/SCREEN)은 공통코드화하지 않는다(사용자 확정)** — 메타 시스템 자체의 구조 enum 이라 셋째 값이 데이터만으로 동작할 수 없다(zod·도메인 union·트리 로직 전제).
- **`cache-clear` 액션 신설**: `POST /platform/cache/clear`(ManagePlatform.clearCaches — 현재 테넌트의 메뉴/화면·용어·공통코드 캐시 전부 무효화, 기존 무효화 재사용)를 호출하고 화면을 재조회한다. DBeaver 등 **DB 직접 변경을 화면에 반영**시키는 운영 버튼 — `/settings/menus` 메뉴 메타(menu_buttons)로 노출(하드코딩 버튼 0). 이를 위해 버튼 컨텍스트의 `grid` 가 옵셔널이 됐다(그리드 없는 화면의 화면 버튼 — 그리드 전용 액션은 ACTION_UI 게이트가 닫는다).
- messages 의 actionLabels·스타일 라벨 하드코딩 제거(라벨 단일 출처=공통코드 description).

---

## 개정 3 (2026-06-06) — 아이콘 = lucide 전체 동적 검색 피커 (ICON 코드그룹 폐기)

개정 2의 "아이콘 = 코드그룹 `ICON`" 결정을 대체한다(사용자 확정). 고정 시드 방식은 아이콘을 늘릴 때마다
ICON 행 추가가 필요해 "코드 0"이 아니라 "시드 작업 0이 아님"이었다 — 카탈로그 자체를 데이터로 쓴다.

- **선택지 = lucide 전체(1,544키)**: 외부 사이트(flaticon/icons8) 의존 없이 이미 보유한 lucide-react 가
  곧 카탈로그다. 카탈로그는 lucide 전체 모듈을 지연 로드(1회·비동기 청크 ~504KB·초기 번들 미포함)한 뒤
  export 이름(PascalCase)→kebab 변환으로 만든다 — `dynamicIconImports` 모듈을 직접 import 하면 번들러가
  1,544개 마이크로 청크를 만들므로 쓰지 않는다(kebab 변환은 공식 키 목록과 전수 대조로 동치 확인).
- **피커 UI = 검색 + 미리보기 그리드 + 페이징**(`components/ui/icon-picker.tsx`): 검색창(kebab·하이픈 무시
  양쪽 매칭)·8×6 미리보기 그리드(48개/페이지)·페이저·해제 버튼. Popover 가 트리거(폼 칸·편집 셀)에 앵커
  고정으로 뜨고, 그리드 셀은 엑셀 2단계(1클릭=선택만·재클릭=피커 자동 오픈) 그대로다. 빌더 메뉴 폼과
  그리드 `icon-combo` 편집기가 같은 피커를 공유한다(기존 IconCombo/EditSelect 옵션 방식 대체).
- **렌더 = 같은 카탈로그**(`DynamicIcon`): 정적 별칭 맵(`lib/icons.ts`)은 삭제 — lucide 에 있는 키는 전부
  코드 0 으로 렌더되고, 별칭('dashboard'→'layout-dashboard' 류)은 시드·DB 데이터를 정식 kebab 키로 수렴했다.
  미등록·오타 키 = 셸은 기본 아이콘 폴백·셀은 폴백 아이콘+title 안내(§7.6 침묵 금지).
- **ICON 코드그룹 폐기**: 시드 정의에서 제거하고, 시드가 폐기 그룹(`RETIRED_CODE_GROUPS`)을 발견하면
  지운다(멱등). icon-combo 컬럼은 더 이상 options 메타가 필요 없다(카탈로그가 곧 선택지).
- 원칙 정합: 개정 2의 "선택지=DB/동작·렌더=코드"에서 아이콘만 "선택지=카탈로그(lucide 키 전체가 곧
  데이터)/렌더=코드"로 특수화 — 선택지가 코드그룹보다 큰 외부 카탈로그면 그 카탈로그가 권위다.
