# ADR 0021 — 메타 주도 어드민 플랫폼 (menus/menu_columns DB 메타 + 단일 제네릭 화면 엔진)

> **개정(2026-06-06)**: ① 중 "백엔드 제네릭 데이터접근 기각 · `resource_url`=손수 계약 엔드포인트만"은 [ADR 0037 엔티티 self-hosting 엔진](0037-entity-self-hosting-engine.md)이 **supersede**(제네릭 백엔드 정식 채택 — 메타가 곧 화이트리스트라 본 ADR 의 보안·경계 우려 해소). envelope `{items,total}` 고정·메타 주도 프론트 렌더·화이트리스트 원칙 자체는 유지.

- 상태: 채택됨
- 날짜: 2026-06-03
- 관련: [0020 platform 메뉴 레지스트리(대체)](0020-platform-menu-registry.md), [0019 서버사이드 그리드 쿼리(흡수)](0019-server-side-grid-query.md), [0018 어드민 파운데이션](0018-admin-foundation-adoption.md), [어드민 역량 백로그](../specs/2026-06-03-admin-capabilities-backlog.md), [ARCHITECTURE §4·§5](../../ARCHITECTURE.md), [CLAUDE.md §3·§7](../../CLAUDE.md)
- 레퍼런스(실측 확인): [Kiranism next-shadcn-dashboard-starter](https://github.com/Kiranism/next-shadcn-dashboard-starter)(그리드=프론트 렌더 패턴), [vue-vben-admin](https://github.com/vbenjs/vue-vben-admin)(메뉴/스키마 메타 운영)

## 맥락

궁극 목표(백로그 C "화면 레지스트리/제네릭 화면 엔진")는 **새 표/목록 화면 = 코드가 아니라 메타(설정) 행 추가**다. ADR 0020 은 그 첫 기둥으로 메뉴만 DB 화하려 했으나(단순 menu 1테이블·3사이클), 사용자 결정으로 **검증된 메타 주도 어드민 스키마**(타 프로젝트의 `menus`/`menu_columns`/`menu_buttons`/`menu_details` 계열)를 우리 아키텍처에 맞게 적용해 **메뉴+화면(칼럼·버튼·디테일)을 통째로 메타로** 관리하고, **단일 제네릭 화면 엔진이 메타를 읽어 렌더**하는 플랫폼으로 격상한다. 사용자 추가 결정: **처음부터 catch-all 제네릭 엔진(코드 0) 직행** — 중간에 비제네릭 임시 단계를 두지 않는다.

두 레퍼런스를 소스까지 실측해 설계를 고도화했다(아래 §대안 아님, 채택 근거):
- **Kiranism**: 컬럼에 `meta`(`{label, placeholder, variant, options, range, unit, icon}`)를 붙여 필터 UI 를 데이터로 결정. `variant` 닫힌 enum(`text|number|range|date|dateRange|boolean|select|multiSelect`)이 필터 위젯 단일 분기점. URL=상태 단일원천(nuqs, 필터 키=컬럼 id), `manualPagination/Sorting/Filtering`=백엔드가 처리·`total`→pageCount. (우리 ADR 0019 와 정확히 동형.)
- **vben**: 풍부한 소스 메타(route `meta`)↔얇은 렌더 모델(`MenuRecordRaw`) 분리. **백엔드 주도 메뉴의 급소 = 컴포넌트를 문자열 키로 보내 프론트 레지스트리(`layoutMap`+glob `pageMap`)로 실제 컴포넌트에 매핑**(참조 스키마 `template`/`routing_type` 의 정체). 2축 권한(`authority`=role 메뉴단위 / `codes`=버튼·컬럼 세밀), `menuVisibleWithForbidden`. 전역 셀 렌더러 레지스트리(`CellTag`/`CellImage`/`CellOperation`). 폼 스키마(`fieldName/component/componentProps/rules(zod)/dependencies.triggerFields`), 원격 룩업 `ApiSelect`(`api/resultField/labelField/valueField`). 단일 CRUD 객체 없음 — grid+폼-in-drawer+액션을 조립.

## 결정

### ① 절대 경계 — 메타 주도 "프론트 렌더"는 채택, "백엔드 제네릭 데이터접근"은 기각 (헥사고날, 협상불가)

- `menus.resource_url`/`grid_save_url` 은 **각 도메인 모듈이 손수 만든 표준 계약 엔드포인트**를 가리킨다. **제네릭 엔티티 CRUD 엔진(아무 테이블 읽고 쓰기)은 만들지 않는다** — 모듈 경계(ARCHITECTURE §4.2) 위반. 모듈이 자기 데이터·유스케이스를 소유하고, 메타는 그 URL+응답형태를 **참조만** 한다.
- 리스트 계약 = ADR 0019 의 `GET …?q&sort&dir&page&size` → `{ items, total }`. 모든 `resource_url` 이 이 envelope 를 **고정**으로 따른다(참조의 `items_prop`/`total_prop`/`pagination` 가변 설정은 버린다 — 우리는 모든 엔드포인트를 소유하므로 형태를 맞출 필요가 없다; vben 이 이걸 설정 가능하게 둔 건 임의 백엔드 상대용).
- `menu_columns.search_*`/`sort_*` 는 **프론트가 보낼 쿼리 파라미터를 선언**할 뿐이다. **실제로 어느 필드로 검색·정렬 가능한지는 백엔드 모듈이 독립 화이트리스트로 소유**한다(클라이언트가 보낸 필드명을 그대로 신뢰해 쿼리에 박지 않는다 — 보안·경계). 메타와 백엔드 화이트리스트의 일치는 모듈 소유자 책임이며, **메타가 백엔드 쿼리를 자동 생성하지 않는다.**

### ② 새 `platform` 모듈 (헥사고날) — 앱 메타 레지스트리

- `src/platform/` 신설(ADR 0020 의 platform 모듈을 이 풍부한 메타로 구현). 앱 전역 설정 메타(메뉴·화면·칼럼·버튼)를 소유. 다른 도메인 모듈(sourcing/catalog/recommendation)은 platform 에 **의존하지 않는다**(프론트만 HTTP API 로 소비, §7.2).
- domain: `Menu`·`MenuColumn`·`MenuButton` 순수 모델 + 플랫 목록→트리 조립 순수 함수 + 화면 메타 조립(메뉴+칼럼+버튼→`ScreenMeta` view). application: in-port `ListMenus`(네비 트리)·`GetScreenMeta`(path/key→렌더 메타)·`ManageMenu`/`ManageColumn`/`ManageButton`(CRUD), 평문 view DTO 반환. adapter: TypeORM 리포(menu/menu_column/menu_button)·Redis 캐시·web 컨트롤러.

### ③ 데이터 모델 (참조 네이밍 유지 · 멀티테넌트 제거 · Kiranism·vben 고도화)

- **`menus`**(화면/그룹 1건 = vben route+meta 융합): `id`·`label`·`description`·`parent_id`·`rank`·`menu_type`(`MENU|SCREEN`)·`icon`·`path`(Next 라우트=네비/엔진 조회 키)·`template`(렌더러 키=vben 컴포넌트-문자열 트릭; 지금 `grid`, 향후 `grid-detail`·`form`·`dashboard`)·`resource_url`(리스트 계약 API, SCREEN)·`grid_save_url`(bulk 저장, nullable)·`id_field`(행 식별, 기본 `id`)·`page_size`(기본 20)·`authority`(role[], nullable, 강제 deferred=H)·`visible`. `BaseOrmEntity` 상속(ADR 0012).
- **`menu_columns`**(Kiranism `ColumnDef.meta` + vben 컬럼 통합): 공통 `menu_id`·`name`(필드)·`term`(라벨)·`col_type`(`string|number|boolean|date|datetime`)·`virtual_field`·`ignore_on_save`·`auth`(code, deferred); 그리드 `grid_rank`(null=숨김)·`grid_width`·`grid_align`(`left|center|right`)·`grid_format`(포맷터 키)·`grid_editor`(셀 렌더러 키=vben `cellRender.name`: `text|number|badge|image|link|tag`); 검색 `search_rank`(null=비검색)·`variant`(Kiranism enum)·`search_oper`·`search_init_val`; 정렬 `sort_rank`(null=비정렬)·`reverse_sort`; 폼 `form_rank`·`form_editor`·`form_validator`·`form_default`; 룩업(vben ApiSelect) `ref_type`(`select|tree`)·`ref_url`·`ref_label_field`·`ref_value_field`.
- **`menu_buttons`**(vben CellOperation/toolbar): `menu_id`·`rank`·`icon`·`text`·`action`(`export|add|delete|save|refresh|custom`)·`target`(`toolbar|row`)·`style`(`primary|default|danger`)·`auth`(code, deferred).
- **`menu_details` + `menu_detail_columns`/`menu_detail_buttons`**(마스터-디테일, vben FieldArray/ColPage 매핑): 북극성에 **정의만**, 빌드 **deferred**(트리거: 첫 마스터-디테일 화면).
- **`common_code`**(enum/룩업 레지스트리): 도메인 엔드포인트로 못 채우는 select 옵션용. **deferred**(트리거: 그런 첫 enum 필터). 지금 select 옵션은 `ref_url`(손수 엔드포인트)로.
- 참조에서 **버린 컬럼**(이유): `domain_id` 등 멀티테넌트(단일 테넌트), `routing_type`(internal 고정), `resource_type/name`(엔드포인트가 곧 계약), `title_field/desc_field`·`detail_form_id/layout`·`fixed_columns`(detail 은 `menu_details` 로 deferred), `items_prop/total_prop/pagination`(envelope 고정).

### ④ Postgres = 단일 원천, Redis = read-through 캐시

- 쓰기(CRUD)는 Postgres. 읽기(`GET /menus` 트리·`GET /menus/screen` 화면 메타)는 Redis read-through(키 예 `platform:menus:tree`·`platform:screen:{path}`), **CRUD 쓰기마다 무효화**(write-invalidate). 멱등·재실행 안전. out-port `MenuRepository`(Postgres)·`MenuCache`(Redis). env `REDIS_URL`(기본 `redis://localhost:6379`) — **로컬 네이티브**(도커 없음). 미가동이면 부팅 시 명확 실패(맥락 로그).

### ⑤ API — 읽기(엔진·셸용)·CRUD(빌더용)

- `GET /menus` → 네비 트리(캐시). 셸·⌘K·브레드크럼이 렌더(navigation.ts 대체).
- `GET /menus/screen?path=…`(또는 `/screens/:key`) → 화면 렌더 메타(메뉴+칼럼+버튼, 캐시). 제네릭 엔진이 소비.
- `POST /menus`·`PATCH /menus/:id`·`DELETE /menus/:id` + 칼럼·버튼 CRUD — 관리 UI 가 호출. DTO+class-validator.

### ⑥ 프론트 — 단일 catch-all 제네릭 화면 엔진 (A 직행)

- **`app/(dashboard)/[[...slug]]/page.tsx`**(RSC): slug→path 로 `GET /menus/screen` 호출(캐시) → `template` 키로 **프론트 템플릿 레지스트리**(`{ grid: <GridScreen/> }`)에서 컴포넌트 선택 → `searchParams` 읽어 `resource_url?q&sort&dir&page&size` 서버 fetch → `{items,total}` → **기존 재사용 `DataGrid`**(ADR 0018)에 `menu_columns`→ColumnDef+`meta` 매핑해 렌더. 알 수 없는 template → §7.6 친절 실패.
- 사이드바·⌘K·브레드크럼은 `GET /menus`(캐시)로 렌더 → `navigation.ts` 하드코딩 제거.
- **예외(하나)**: 메타를 편집하는 **메뉴/화면 관리 UI 는 손수 코딩**(부트스트랩 — 메타 편집 화면이 메타에 의존할 수 없음). 원칙: **빌더는 코드, 빌더의 산출물 화면은 config.** (form 템플릿이 생기면 관리 UI 도 나중에 제네릭으로 재표현 가능 — 지금은 코드.)

### ⑦ 범위(정직) — "메뉴 빌더" vs "화면 빌더"

- 메뉴 행 추가는 **네비 트리 + (SCREEN 이면) 어느 `template`·`resource_url` 을 쓸지**를 정의한다. `template` 레지스트리에 이미 등록된 종류(지금 `grid`)의 화면이면 **코드 0 으로 새 화면**이 선다. 레지스트리에 없는 *새 종류*의 화면(차트·다단계 폼·썸네일 에디터 등)은 그 `template` 컴포넌트를 **코드로 한 번** 만들어 레지스트리에 등록해야 한다 — 이후 같은 종류는 다시 config.
- **적용 범위(정직)**: 표/목록 계열(필터·정렬·페이징 데이터 그리드 = 어드민 대다수)에 강력. 구조가 다른 화면은 코드로 짜되 같은 셸·DataGrid·토큰 재사용(백로그 C 그대로).

## 빌드 순서 (아키텍처는 A 직행, 빌드만 단계화 — 중간 비제네릭 단계 없음. 각 사이클 = /next 1회 + 실측 게이트)

1. **platform 백엔드**: 모듈 + `menus`/`menu_columns`/`menu_buttons` Postgres + Redis(read-through·무효화) + `GET /menus`·`GET /menus/screen`·CRUD API + **브랜드 랭킹 화면 시드**(menus 1행 + menu_columns 4행: 순위·브랜드·검색량·출처수). 게이트: curl 트리·화면메타 반환·CRUD·Redis 캐시/무효화 실측(psql/redis-cli).
2. **제네릭 엔진 + 브랜드 랭킹 전환(A 완성)**: ① recommendation `/recommendations/brands` 를 **ADR 0019 표준 계약**(`q/sort/dir/page/size`→`{items,total}`, rank 전체 기준 고정, 공유 프리미티브 `applyGridQuery`)으로 업그레이드. ② catch-all 엔진 + `grid` 템플릿 `<GridScreen>` + `GET /menus` 셸 렌더, `navigation.ts`·손수 `/brands` 페이지 제거. 게이트: `/brands` 가 **DB 메타만으로** 전부 렌더 + 서버사이드 검색/정렬/페이징/3상태 실 브라우저 스크린샷. ← "새 화면=config 행" 증명.
3. **메뉴/화면 관리 UI(빌더, 손수 + 첫 폼)**: `/settings/menus`·`/settings/screens` 풀 CRUD(react-hook-form+zod = 첫 폼 패턴·재사용 자산). 게이트: 브라우저서 메뉴/컬럼 생성·수정→엔진 화면 즉시 반영(캐시 무효화).

**Deferred**(트리거 충족 시): `menu_details`/마스터-디테일, `common_code`/enum 룩업, `form` 템플릿(생성·수정 화면), 인증(`authority`/`auth` 강제 = H).

## 결과

- 메뉴·화면·칼럼·버튼이 DB+Redis 메타가 되고 단일 제네릭 엔진이 렌더 → **새 `grid` 화면 = `menus`+`menu_columns` 행 추가(코드 0)**. 브랜드 랭킹이 그 첫(현재 유일) 증명.
- ADR 0020(단순 menu 1테이블) **대체**, ADR 0019(서버사이드 쿼리) **흡수**(엔진이 소비하는 필수 표준 계약). 헥사고날 경계 유지(제네릭 백엔드 데이터접근 없음).
- 첫 폼/CRUD(관리 UI)가 서서 프레임워크 쓰기 역량 확보.

## 대안 / 기각

- **참조 스키마 그대로(멀티테넌트·가변 envelope·resource_type 엔티티 바인딩)**: 단일 테넌트엔 불필요, 우리는 모든 엔드포인트를 소유해 형태 가변 설정 불필요. 핵심 컬럼만 채택·고도화.
- **완전 제네릭 데이터 엔드포인트(아무 테이블 CRUD, AdminJS 류)**: 모듈 경계 가로지름(ARCHITECTURE §4.2). 기각 — `resource_url`=손수 계약 엔드포인트.
- **C: 계단식(재사용 `<GridScreen>`+얇은 page 먼저 → 나중 catch-all)**: YAGNI 안전하나 사용자가 **A 직행** 결정. 빌드만 단계화하고 아키텍처는 catch-all 직행.
- **메뉴/화면 분리 테이블(menu↔screen)**: 사용자가 참조 네이밍(`menus`/`menu_columns`) 유지 결정 → 융합 `menus`(MENU/SCREEN) + vben 식 소스/렌더 분리(저장은 풍부, 렌더는 얇게)로 흡수.
- **Redis 나중**: 사용자가 DB+Redis 패턴 선확립 원함(ADR 0020 계승) → 채택.
