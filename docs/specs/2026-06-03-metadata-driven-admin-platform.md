# 메타 주도 어드민 플랫폼 — menus/menu_columns DB 메타 + 단일 제네릭 화면 엔진

- 날짜: 2026-06-03
- 단계: 1단계 — 어드민 설정 레지스트리(I) 완성형 + 화면 레지스트리(capstone)
- 관련: [ADR 0021](../decisions/0021-metadata-driven-admin-platform.md), [ADR 0020 대체](../decisions/0020-platform-menu-registry.md), [ADR 0019 흡수](../decisions/0019-server-side-grid-query.md), [ADR 0018](../decisions/0018-admin-foundation-adoption.md), [어드민 역량 백로그](2026-06-03-admin-capabilities-backlog.md), [ARCHITECTURE](../../ARCHITECTURE.md), [CLAUDE.md §3·§7](../../CLAUDE.md)
- 상태: 🟡 설계 완료 / 구현 전 — **다음 `/next` = 사이클 1**

## 목적

메뉴·화면·칼럼·버튼을 코드(`web/lib/config/navigation.ts`·화면별 page·컬럼 config)가 아니라 **DB 메타(Postgres 단일원천 + Redis 캐시)**로 정의하고, **단일 제네릭 화면 엔진**이 메타를 읽어 렌더한다. → **새 표/목록 화면 = 코드가 아니라 `menus`+`menu_columns` 행 추가.** ADR 0020(단순 menu)을 대체, ADR 0019(서버사이드 쿼리)를 표준 계약으로 흡수. **처음부터 catch-all 제네릭 엔진(코드 0) 직행**(ADR 0021 사용자 결정).

## 절대 경계 (헥사고날 — 협상불가)

- 메타는 **프론트 렌더 + 어느 계약 API 를 부를지**만 정의. `resource_url`/`grid_save_url` = **각 도메인 모듈이 손수 만든 표준 계약 엔드포인트**. 제네릭 백엔드 CRUD 엔진 없음.
- 리스트 계약 envelope 고정: `GET …?q&sort&dir&page&size` → `{ items, total }`(ADR 0019).
- `menu_columns.search_*`/`sort_*` 는 프론트가 보낼 파라미터 선언일 뿐 — 실제 검색/정렬 허용 필드는 **백엔드 모듈이 독립 화이트리스트로 소유**(클라 필드명 불신). 메타↔화이트리스트 일치는 모듈 소유자 책임. 메타가 백엔드 쿼리를 자동생성하지 않음.
- 단일 테넌트: 멀티테넌트 컬럼 제거. `authority`(role)/`auth`(code)는 컬럼 **정의만**, 강제는 인증(H).

## 데이터 모델 (north-star — 정의는 지금 전부, 빌드는 순서대로)

> 모든 테이블 `BaseOrmEntity` 상속(created_at·updated_at, ADR 0012). 컬럼마다 운영 의미 주석(CLAUDE.md §3.1).

### `menus` — 화면/그룹 1건 (사이클 1)
| 컬럼 | 타입 | 의미(운영) |
|---|---|---|
| `id` | uuid/serial | PK |
| `label` | text | 메뉴·페이지 표시명 |
| `description` | text? | 설명(툴팁·관리 UI) |
| `parent_id` | fk-id? | 상위 메뉴(중첩 트리). null=루트 |
| `rank` | int | 형제 내 정렬 순서 |
| `menu_type` | enum `MENU\|SCREEN` | 그룹(렌더 없음) vs 화면 |
| `icon` | text? | lucide 아이콘 키 |
| `path` | text | Next 라우트 문자열. 네비 링크 + 엔진 조회 키(unique) |
| `template` | text? | 렌더러 키(SCREEN). 지금 `grid`. 프론트 템플릿 레지스트리에 매핑 |
| `resource_url` | text? | 리스트 계약 API(SCREEN+grid). GridQuery→GridPage |
| `grid_save_url` | text? | bulk 저장 API(쓰기 화면 때, nullable) |
| `id_field` | text | 행 식별 필드명(기본 `id`) |
| `page_size` | int | 기본 페이지 크기(기본 20) |
| `authority` | text[]? | 접근 role. **강제 deferred=H** |
| `visible` | bool | 메뉴 노출(false=숨김 라우트) |

### `menu_columns` — 화면별 컬럼 (사이클 1; 그리드 필드 먼저, 폼/룩업 필드는 정의만)
| 그룹 | 컬럼 | 의미 |
|---|---|---|
| 공통 | `menu_id`·`name`(필드)·`term`(라벨)·`col_type`(`string\|number\|boolean\|date\|datetime`)·`virtual_field`(계산 필드)·`ignore_on_save`·`auth`(code, deferred) | |
| 그리드 | `grid_rank`(null=숨김)·`grid_width`·`grid_align`(`left\|center\|right`)·`grid_format`(포맷터 키)·`grid_editor`(셀 렌더러 키: `text\|number\|badge\|image\|link\|tag`) | Kiranism/vben 셀 |
| 검색 | `search_rank`(null=비검색)·`variant`(`text\|number\|range\|date\|dateRange\|boolean\|select\|multiSelect`)·`search_oper`·`search_init_val` | Kiranism `meta.variant` |
| 정렬 | `sort_rank`(null=비정렬)·`reverse_sort` | |
| 폼(정의만) | `form_rank`·`form_editor`·`form_validator`·`form_default` | form 템플릿 때 |
| 룩업(정의만) | `ref_type`(`select\|tree`)·`ref_url`·`ref_label_field`·`ref_value_field` | vben ApiSelect |

### `menu_buttons` — 액션 버튼 (사이클 1)
`menu_id`·`rank`·`icon`·`text`·`action`(`export\|add\|delete\|save\|refresh\|custom`)·`target`(`toolbar\|row`)·`style`(`primary\|default\|danger`)·`auth`(code, deferred).

### `menu_details` + `menu_detail_columns`/`menu_detail_buttons` — 마스터-디테일 (정의만, 빌드 deferred)
참조 형태 유지(`view_section`·`association`·`search_url`·`save_url`). 트리거: 첫 마스터-디테일 화면.

### `common_code` — enum/룩업 레지스트리 (정의만, 빌드 deferred)
도메인 엔드포인트로 못 채우는 select 옵션용. 트리거: 그런 첫 enum 필터.

## 빌드 순서 (각 = /next 1회 + 실측 게이트)

### 사이클 1 — platform 백엔드 (← **이번 /next**)
1. 새 모듈 `src/platform/`(헥사고날). AppModule 에 `PlatformModule` 등록.
2. **도메인**: `Menu`·`MenuColumn`·`MenuButton` 순수 모델 + 플랫→트리 조립 순수 함수 + `ScreenMeta` 조립(메뉴+칼럼+버튼). 단위 테스트(트리·정렬·중첩·화면메타 조립).
3. **영속(Postgres)**: `MenuOrmEntity`·`MenuColumnOrmEntity`·`MenuButtonOrmEntity`(`BaseOrmEntity`, 컬럼별 주석) + TypeORM 리포(CRUD). `PLATFORM_ENTITIES` 옵션. 모듈 간 ID 참조만(FK 는 platform 내부 테이블 간만 허용 — 같은 모듈).
4. **캐시(Redis)**: out-port `MenuCache` + `RedisMenuCache`(read-through `platform:menus:tree`·`platform:screen:{path}`, 쓰기 무효화). env `REDIS_URL`. **로컬 네이티브 Redis 필요** — 미가동 시 부팅 명확 실패.
5. **API**(in/web `MenuController`): `GET /menus`(캐시 트리)·`GET /menus/screen?path=`(화면 메타)·`POST/PATCH/DELETE /menus/:id` + 칼럼·버튼 CRUD. DTO+class-validator. 유스케이스 `ListMenus`·`GetScreenMeta`·`ManageMenu`/`ManageColumn`/`ManageButton`.
6. **시드**: 브랜드 랭킹 화면 = `menus` 1행(`path=/brands`·`menu_type=SCREEN`·`template=grid`·`resource_url=/recommendations/brands`·`id_field=normalizedKey`) + `menu_columns` 4행(rank·brandName·searchVolume·sourceCount, 각 grid/search/sort 메타). 멱등 시드.
7. **게이트(사이클1)**: 단위(트리·화면메타·유스케이스)·통합(Postgres CRUD 왕복·Redis 캐시/무효화)·depcruise(platform 경계·shared 규칙·다른 모듈이 platform 미의존)·build green(`dist/main.js` 존재). 🔴 실측: 서버 띄워 `GET /menus` 트리·`GET /menus/screen?path=/brands` 화면메타 반환→`POST` 칼럼 추가→`GET` 반영(캐시 무효화, redis-cli/curl/psql).

### 사이클 2 — 제네릭 엔진 + 브랜드 랭킹 전환 (A 완성)
1. **recommendation 표준 계약화(ADR 0019)**: `/recommendations/brands` 가 `q/sort/dir/page/size`→`{items,total}` 반환. rank=denied 제외→검색량 desc 전체 기준 부여→공유 프리미티브 `applyGridQuery`(q→sort→total→page). `src/shared/` 에 `GridQuery`/`GridPage<T>`/`applyGridQuery` 신설(ADR 0019 ②). 단위(검색·정렬·페이지·총건수·rank 고정·denied 우선). 허용 search/sort 필드 백엔드 화이트리스트.
2. **catch-all 엔진**: `app/(dashboard)/[[...slug]]/page.tsx`(RSC) — path→`GET /menus/screen`→`template` 레지스트리→`<GridScreen>`. `<GridScreen>` 이 searchParams→`resource_url` 서버 fetch→`{items,total}`→기존 `DataGrid` 에 `menu_columns`→ColumnDef+meta 매핑. nuqs URL 상태(q/sort/dir/page/size, shallow:false→RSC 재조회). 알 수 없는 template/메타 없음→§7.6 친절 실패.
3. **셸이 API 소비**: 사이드바·⌘K·브레드크럼이 `GET /menus`(RSC fetch)로 렌더. `navigation.ts` 하드코딩·손수 `app/(dashboard)/brands/` 페이지 제거(엔진이 대체).
4. **게이트(사이클2)**: web build green·백엔드 회귀 0(단위·depcruise·dist)·스모크. 🔴 실측: `/brands` 가 **DB 메타만으로** 렌더 + 서버사이드 검색(네트워크에 q 나감)·정렬·페이징·3상태·새로고침 복원 실 브라우저 스크린샷. (mock green 은 증명 아님.)

### 사이클 3 — 메뉴/화면 관리 UI (빌더, 손수 + 첫 폼)
- `/settings/menus`·`/settings/screens`: 풀 CRUD — 메뉴 트리·생성/수정 폼(label·path·icon·parent·order·template·resource_url 등)·칼럼 편집(grid/search/sort 메타)·버튼·삭제·정렬. 폼=react-hook-form+zod(첫 폼 패턴, 재사용 자산). 문구 `lib/messages.ts`.
- 게이트: 브라우저서 메뉴/컬럼 생성·수정·삭제→엔진 화면 즉시 반영(캐시 무효화) 실측.

## 경계·원칙

- platform 은 프론트가 HTTP API 로만 소비(§7.2). 다른 백엔드 모듈은 platform 미의존. `resource_url` 은 문자열(해당 모듈의 공개 계약 URL) — 백엔드 모듈 간 코드 결합 0.
- 도메인 순수(Redis/TypeORM 은 어댑터). Redis 연결 비밀·값 로그 금지(§3.3/3.4). 메뉴 메타는 비밀 아님.
- 토큰·메시지 단일출처(프론트). 엔진/관리 UI 문구 전부 `lib/messages.ts`.
- 셀 렌더러·포맷터·템플릿·필터 variant 는 **프론트 레지스트리(코드, 한 곳)**에 정의 — 메타는 그 "키"만 참조(§3.5 일원화).

## 비범위 / 다음 (트리거 충족 시)
- `menu_details`/마스터-디테일 화면 — 첫 마스터-디테일 요구 시.
- `common_code`/enum 룩업 — 도메인 API 로 못 채우는 첫 enum 필터 시.
- `form` 템플릿(생성·수정 화면) — 첫 도메인 쓰기 화면 시(관리 UI 의 폼 패턴 재사용).
- 인증(`authority`/`auth` 강제, RBAC, `creator_id`/`updater_id`) = H, 멀티유저/배포 시.
- 차트·다단계 폼 등 비-그리드 화면 = 해당 `template` 코드로 한 번 만들어 레지스트리 등록(이후 config).
