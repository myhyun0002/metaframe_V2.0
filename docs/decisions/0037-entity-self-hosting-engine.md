# 0037 — 엔티티 self-hosting 엔진: 화면에서 엔티티 정의 → DB 테이블 + 제네릭 REST + 화면 자동 (코드 0) [L1]

> 상태: 채택 — **S1~S4 전부 구현 완료(2026-06-06 합본1·합본2)** · 날짜: 2026-06-06 · 스펙: [2026-06-06 엔티티 self-hosting 엔진](../specs/2026-06-06-entity-self-hosting-engine.md)
> **개정 3(2026-06-07 — 타입 변경 = 값 변환 보존형 재작성)**:
> **§6 타입 변경 실동작 정정·게이트 보강**: TypeORM PG 는 컬럼 타입/길이 변경을 `ALTER TYPE` 이 아니라 **컬럼 재생성(drop+add — "To avoid data conversion")으로 계획**한다(실측). 그대로 실행하면 ① 데이터 전부 소실 ② 기존 분류가 drop+add 동시 출현을 rename 의심으로 오인해 confirm 으로도 영구 차단(안내도 "이름 바꾸기"로 오해 유발)이었다. 정정: 계획 SQL 을 **컬럼 이름으로 짝지어** 구분한다 — **같은 이름의 drop+add 쌍 = 타입 변경 → `ALTER COLUMN ... TYPE ... USING "col"::타입`(값 변환 보존) + SET/DROP NOT NULL 수렴으로 재작성**해 confirm 게이트로 실행, **서로 다른 이름의 짝 없는 drop·add 동시 = rename 의심**(기존대로 confirm 으로도 차단+절차 안내). 변환 불가 값(한글→numeric 등)은 PG 가 트랜잭션 전체를 되돌리므로(데이터 무사) 게이트가 데이터 예외(22xxx·캐스트 불가 42846/42804)를 잡아 §7.6 복구 안내("값 정리 후 재적용 또는 추가→이사→삭제")로 반환한다 — 침묵 실패·raw 500 금지. 분류·재작성은 `ddl-plan.ts` 순수 함수 단일 지점.
> ① **동기화 화면 위치 기본값**: 동기화가 만드는 메뉴 행은 path `/settings/{entities.name}`·parent=`/settings` 그룹(없으면 루트)·rank 10 으로 선다 — 기본값일 뿐이며 생성 후 빌더에서 자유 이동(빌더 편집 우선이라 재동기화가 안 덮음). S4 의 `/settings/terms` 는 엔티티 name=`terms` 로 충족.
> ② **동기화가 기본 CRUD 버튼도 생성**: 버튼 전면 메타화(0022 개정 1) 체계에서 메타 0=버튼 0=행 CRUD 능력 닫힘이므로, 동기화 화면이 바로 쓰이려면 행추가/삭제(좌상)·저장(우상) menu_buttons 행이 필요하다 — 메뉴 신규 생성 때만 만들고 기존 화면 재동기화는 버튼을 안 건드린다.
> ③ **라벨 기본값**: menu 라벨=entities.description(없으면 name)·컬럼 라벨=entity_columns.description(없으면 name)·문자열류(string/text) 컬럼은 like 텍스트 검색을 기본으로 연다(파생 화이트리스트와 같은 규칙). 라벨 용어 upsert 도 행 신규 생성 때만.
> **개정 1(2026-06-06 — S1+S2 구현 실측으로 3건 정정·보강)**:
> ① **§4 varchar 길이**: `varchar(col_size ?? 255)` → **col_size 미지정 = 길이 무제한 varchar**. 기존 메타 테이블이 전부 길이 없는 varchar 라(참조 동형) 편입(adopt) 테이블과의 스키마 diff 도 0 이 된다 — 255 기본값이면 terminologies 편입 때 전 컬럼 ALTER 가 계획돼 "편입 DDL 0"이 깨진다.
> ② **§6 rename 실동작 정정**: "rename=TypeORM 상 drop+add=소실"은 **복수 컬럼 동시 rename 에만** 해당(실측). **단일 컬럼 rename 은 TypeORM 스키마 빌더가 `RENAME COLUMN`(데이터 보존)으로 계획**한다 — 소실이 없으므로 파괴 게이트(confirm 2단계)로 실행을 허용한다(스키마 계약 변경이라 confirm 은 여전히 필요). 복수 동시 rename(drop+add 계획)은 원안대로 confirm 으로도 차단+"추가→이사→삭제" 절차 안내.
> ③ **§5 구현 노트 — 인덱스 미러링**: 이미 존재하는 테이블(편입·재부팅 재등록)을 등록할 때 그 테이블의 unique 제약·인덱스를 **실제 이름 그대로** EntitySchema 에 미러링한다(매핑된 컬럼을 참조하는 것만). 스키마 빌더는 "메타에 없는 인덱스"를 이름 매칭으로 drop 계획하므로, 미러링 없이는 편입 DDL 0·재적용 멱등이 성립하지 않는다(실측). 메타 uniq_rank 그룹은 같은 컬럼 조합이 이미 있으면 건너뛴다(중복 제약 방지). 부수 보강: 테이블·컬럼 이름은 PG 안전 식별자 패턴만 등록을 허용(주입 차단).
> 관련: [0021 메타 주도 어드민 플랫폼](0021-metadata-driven-admin-platform.md)(**① 일부 supersede** — 아래 §2)·[0033 멀티테넌트](0033-multi-tenancy-skeleton.md)(domain_id bigint)·[0035 near-solution 정합](0035-near-solution-reference-adoption.md)(참조 동형 원칙)·[0036 master-detail](0036-master-detail-engine.md)(화면 자동 생성의 그릇)·[0023 terminology](0023-terminology-registry.md)(첫 편입 대상·캐시 baked-in)·[0032 공통코드](0032-common-code-registry.md)(관리 화면 패턴)
> supersede: **ADR 0021 ① 중 "백엔드 제네릭 데이터접근 기각 · `resource_url`=손수 계약 엔드포인트만"** → 제네릭 백엔드 정식 채택(§2). 0021 의 나머지 — envelope `{items,total}` 고정·메타 주도 프론트 렌더·search/sort 화이트리스트 원칙 — 는 전부 유지(화이트리스트의 *출처*가 메타로 바뀔 뿐).

## 1. 맥락

사용자 비전(2026-06-06 확정·near-solution=Elidom 'Tool>엔티티' 참조): **화면에서 엔티티를 정의하면 코드 한 줄 없이 풀스택(DB 테이블·REST API·관리 화면)이 완성되는 엔진.** 지금까지 self-hosting 은 메타 테이블(menus·common_codes)의 화면만 메타로 세웠는데, 이제 **임의의 데이터 테이블 자체**를 화면에서 만들어 굴린다.

**STEP 0 기술 spike 통과(2026-06-06·커밋 0·잔재 0)** — 비전의 사활이던 "TypeORM 런타임 동적 엔티티+DDL"이 된다고 실측됨. 권장 = **방식 C 하이브리드**:
- **CRUD/조회 = `EntitySchema` 동적 등록**: 런타임 `new EntitySchema` + `dataSource.setOptions({entities})` + `buildMetadatas()` 재빌드 → `getRepository('테이블명')` 로 findAndCount·트랜잭션·transformer 를 그대로 사용(DataSource 재초기화 불필요).
- **DDL = 스코프 제어**: `schemaBuilder().log()` 로 계획 SQL 을 미리 뽑아 **해당 테이블 쿼리만** 골라 실행 — 전역 synchronize 부수효과 0.
- 실측: 정적 18테이블 공존 안전(미등록 테이블 불가침=I-28 류 0)·복합 unique·트랜잭션 롤백·스키마 진화(컬럼 추가=ALTER 데이터 보존) 전부 OK.
- 제약: `buildMetadatas()`=private API(어댑터 1곳 격리+버전업 감지 통합테스트)·메타 재빌드=DataSource 전역(→전용 DataSource 격리)·부팅 시 재등록 필요·컬럼 제거=DROP(소실)·rename=drop+add.

**Elidom 과의 차이(핵심)**: Elidom 은 Java 코드/컨트롤러 파일을 생성한다. **우리는 코드 파일을 생성하지 않는다** — 정의는 DB 메타에 저장하고, 런타임에 동적 구성하며, 제네릭 구현 1벌이 모든 엔티티를 처리한다(생성 코드의 드리프트·잔재 0).

## 2. 결정 ① — ADR 0021 ① 부분 supersede: 제네릭 백엔드 정식 채택

0021 이 "아무 테이블 읽고 쓰기(AdminJS 류)"를 기각한 근거는 **모듈 경계 침범·클라이언트 신뢰 보안**이었다. 이 엔진은 둘 다 해당하지 않는다:

- **메타가 곧 화이트리스트**: `/data/:entity` 는 `entities`/`entity_columns` 에 등록된 테이블·컬럼만 접근한다. 미등록 엔티티=404, 미등록 컬럼 filter/sort=무시. 0021 의 "백엔드 독립 화이트리스트" 요구를 메타 테이블이 충족한다(클라이언트가 보낸 필드명을 신뢰하는 게 아니라 서버 메타와 대조). 보안 우려는 오히려 해소.
- **모듈 경계 불침범**: 동적 엔티티 = **도메인 로직 0인 데이터 테이블**(설정·코드성·마스터 데이터)만이다. 로직 있는 테이블은 정적 헥사고날 모듈이 소유하고 제네릭 엔진은 건드리지 않는다(§9 경계 기준). 기존 손수 계약 엔드포인트(`/recommendations/brands`·`/common-codes/*` 등)는 전부 불변.
- 0021 의 **envelope `{items,total}` 고정·메타 주도 프론트 렌더**는 그대로 — `/data/:entity` 도 같은 그리드 계약을 따르므로 프론트 엔진 변경 0.

## 3. 결정 ② — 메타 스키마: `entities` + `entity_columns` + `entity_children`

**접미사 `def` 안 붙임** — menus/common_codes/terminologies 컨벤션 동형(테이블 이름=복수형 그대로). 전 테이블: `id` uuid 앱 생성·`domain_id` bigint NOT NULL(0033/0035)·`creator_id/updater_id` null·`BaseOrmEntity`·모듈 간/내 참조=**ID 참조만(FK 제약 0)**.

- **`entities`**(동적 엔티티 1건): `name`(엔티티 식별자, **unique(domain_id,name)**) · `table_name`(PG 테이블명, unique(domain_id,table_name)) · `description` · `resource_url`(기본 `/data/{name}` — 동기화가 menus 에 넣을 값) · `save_url`(기본 `/data/{name}/bulk`) · `id_field`(행 식별 컬럼, 기본 `id`) · `id_type`(`uuid`=앱 생성 | `bigint`=자동증가 — ID_TYPE 공통코드) · `ext_entity`(확장 엔티티 이름, null — 참조 동형 정의만) · **`clear_platform_cache_on_save`**(boolean 기본 false — true 면 bulk 쓰기 후 platform 메타 캐시 전체 무효화. terminology 같은 "캐시에 baked-in 되는 테이블" 편입용·데이터 주도 분기 0).
- **`entity_columns`**(컬럼 1건): `entity_id`(ID 참조) · `name` · `description` · `col_type`(ENTITY_FIELD_TYPE 공통코드 — `text` 코드값 추가) · `col_size`(int null) · `nullable`(boolean 기본 true) · `pk`(boolean — id_field 와 별개로 표시용) · `rank`(정의/그리드 순서) · `uniq_rank`(int null — 같은 값끼리 복합 unique 구성, spike 검증) · `term`(용어 키 null — 동기화 시 menu_columns.term 으로 전달). **unique(entity_id,name)**·index(entity_id,rank).
- **`entity_children`**(master-detail 관계 — **정의만, 소비는 후속 트리거**): `entity_id`(부모) · `child_entity_id`(자식 entities ID 참조) · `name`(데이터 prop) · `ref_fields`(자식의 논리 FK 컬럼명 — DB FK 제약이 아니라 **논리 참조 컬럼**, ARCHITECTURE "ID 참조만·FK 금지" 준수) · `association`(`1:N`|`1:1` — ASSOCIATION 공통코드) · `delete_strategy`(부모 삭제 시 자식 처리 — 공통코드). 골격은 지금(0035 참조 동형 원칙 — "정의는 지금, 빌드는 트리거"), findOne detail 포함·bulk cascade·detail 동기화는 첫 동적 master-detail 수요 때.

### 3.1 표준 기본 컬럼 세트 — 엔진 자동 합성 (동적 데이터 테이블)

동적 데이터 테이블 = **entity_columns 의 사용자 비즈니스 컬럼 + 프레임워크가 EntitySchema 구성·DDL 생성 시 자동 부착하는 표준 컬럼**. 사용자는 비즈니스 컬럼만 정의한다(메타 테이블의 BaseOrmEntity 컨벤션을 동적 테이블에도 엔진이 보장):

| 표준 컬럼 | 타입 | 역할 |
|---|---|---|
| `id` | `id_type` 따라 uuid(앱 생성) \| bigint(자동증가) | 행 식별(§4) |
| `domain_id` | bigint NOT NULL | 멀티테넌트 스코프(0033) |
| `created_at` · `updated_at` | timestamptz(TypeORM createDate/updateDate·UTC §3.18) | 생성/수정 시각 |
| `creator_id` · `updater_id` | uuid null(0033 감사 동형 — 기존 메타 4테이블과 타입 통일) | 감사·인증 H 도입 시 채움 |

- **표준 컬럼 이름 중복 정의 금지**: entity_columns 에 위 6개 이름을 정의하면 검증이 거부한다(§7.6 — "예약된 표준 컬럼입니다. 비즈니스 컬럼 이름을 바꿔주세요").
- 표준 세트 자동 부착은 **엔진이 생성하는(create) 테이블** 대상이다. **편입(adopt) 테이블은 강제 부착 대상 아님**(스키마 소유=기존 — §6) — 엔진은 실제 존재하는 컬럼만 매핑하고, 감사/테넌트 자동 처리(§7)는 해당 컬럼이 존재할 때만 동작한다(누락 무해).

## 4. 결정 ③ — col_type → PG 타입 매핑 (한 곳의 상수 맵)

dynamic-entity 어댑터 한 곳의 **이름 붙은 상수 맵**(§3.5·§3.6 — 우리가 정의하는 고정 계약):

| col_type | PG 타입 |
|---|---|
| string | `varchar(col_size ?? 255)` |
| text | `text` |
| number | `numeric` |
| boolean | `boolean` |
| date | `date` |
| datetime | `timestamptz`(UTC 저장 — §3.18) |

`id_type`: `uuid` → `uuid` PK(앱 `randomUUID()` 생성 — 기존 컨벤션) / `bigint` → `bigint` 자동증가(domains 동형). 새 col_type = 코드값 + 맵 1줄(분기 0).

## 5. 결정 ④ — 전용 DataSource (같은 DB·분리 풀)

- 동적 엔티티는 **전용 DataSource** 에만 등록한다(같은 PG DB·별도 커넥션 풀). 이유: `EntitySchema` 추가 시 `buildMetadatas()` 가 **DataSource 전역 메타 재빌드**라(spike 제약), 메인 DataSource(정적 18테이블·운영 쿼리)와의 경합·재빌드 부수효과를 원천 차단.
- 옵션은 기존 `src/shared/persistence/data-source-options.ts` 의 `buildDataSourceOptions` 재사용(§3.5). 풀 크기는 env(`DYNAMIC_DB_POOL_SIZE`, 기본 소형)로 외부화(§3.6).
- `buildMetadatas()`(private) 호출은 **동적 등록 어댑터 1곳에만** 둔다 + TypeORM 버전업 시 깨짐을 감지하는 통합테스트 동반.
- **부팅 부트스트랩**: 앱 시작 시 `entities`/`entity_columns` 를 읽어 전 동적 엔티티를 재등록한다(동적 등록은 프로세스 메모리 상태라 재시작이면 소실 — spike 제약). 등록 실패 엔티티는 부분 격리(§3.12 — 그 엔티티만 비활성+error 로그, 나머지 부팅 진행).

## 6. 결정 ⑤ — DDL 안전 게이트 (협상 불가)

- **`schemaBuilder().log()` 게이트 의무**: DDL 은 절대 직접 실행하지 않는다. 계획 SQL 을 먼저 뽑아 **대상 테이블 스코프 쿼리만** 골라낸 뒤 분류한다.
- **가산적 변경 = 자유 실행**: CREATE TABLE·ADD COLUMN·타입 확대(varchar 길이 증가 등)·unique/index 추가.
- **파괴적 변경 = 기본 차단**: DROP COLUMN(데이터 소실)·타입 축소·rename(TypeORM 상 drop+add=소실). 차단 시 계획 SQL+영향 행 수("데이터 N건 소실")를 반환하고, 사용자가 명시 확인(confirm 재호출)한 경우에만 실행. rename 은 confirm 으로도 자동 실행하지 않는다 — "새 컬럼 추가→데이터 이사→옛 컬럼 삭제" 절차를 §7.6 안내.
- **미등록(정적) 테이블 불가침**: 전용 DataSource 에는 동적 엔티티만 등록되므로 계획 SQL 에 정적 테이블이 나타나지 않는다(spike 실측 — I-28 류 0). 대상 테이블 스코프 필터가 2중 방어.
- **편입(adopt — 이미 존재하는 테이블 등록) 시 DDL 0 기대**: 계획 SQL 이 나오면(메타와 실 스키마 불일치) 실행하지 않고 차이를 보고한다 — 편입 테이블의 스키마 소유는 기존(정적 엔티티)이다.
- 동적 테이블에는 마이그레이션을 만들지 않는다(§3.19 동형) — 이 DDL 게이트가 그 역할이다.

## 7. 결정 ⑥ — 제네릭 REST `/data/:entity` (그리드 계약 동형)

| 라우트 | 동작 |
|---|---|
| `GET /data/:entity` | 그리드 계약(`q/filters/sort/dir/page/size` → `{items,total}`) — 공유 `applyGridQuery` 재사용, filterable/sortable=**entity_columns 파생**(메타=화이트리스트) |
| `GET /data/:entity/:id` | 단건(향후 entity_children detail 포함) |
| `PUT /data/:entity/:id` · `DELETE /data/:entity/:id` | 단건 수정/삭제 |
| `POST /data/:entity/bulk` | `{created,updated,deleted}` CUD 일괄 — common-codes bulk·commitGridRows 와이어 동형, **단일 트랜잭션 all-or-nothing·LWW**(0031) |

- `:entity` = `entities.name` 매칭(테넌트 스코프). 미등록 → 404 + §7.6 안내("엔티티 관리에서 등록하세요").
- 값 직렬화: `col_type` 이 역직렬화 권위(0032 §3 동형 — number→`Number()`, boolean 강제 등). datetime 은 ISO 8601 UTC(§3.18).
- **테넌트·감사 자동 = 서버 권위(§3.1 표준 컬럼)**: GET=현재 테넌트(`TenantContext`) `domain_id` 자동 필터 / create=`id`·`domain_id`·`created_at`·`creator_id` 자동 주입 / update=`updated_at`·`updater_id` 자동 — 단건·bulk 동일. **클라이언트가 표준 컬럼 값을 보내도 서버 값으로 덮는다**(위변조 차단 — 0021 ① "클라이언트 불신" 원칙의 쓰기 측 연장). 편입 테이블은 존재하는 표준 컬럼에만 적용.
- **쓰기 후 캐시 플래그**: `clear_platform_cache_on_save=true` 인 엔티티는 bulk/단건 쓰기 성공 후 기존 `ManagePlatform.clearCaches`(메뉴/화면·용어·공통코드 전부) 를 재사용해 무효화(§3.5 — 새 메커니즘 0). 일반 데이터 엔티티(false)는 무관(캐시 비용 0).
- menus 연결: `resource_url=/data/{name}` · `grid_save_url=/data/{name}/bulk` — 화면 엔진(0021/0022)·편집 모델(0031)·버튼 메타(0022 개정 1)가 **변경 0** 으로 그대로 동작한다.

## 8. 결정 ⑦ — 동기화·엔티티 관리 화면

- **[엔티티 생성/적용]** 버튼 = §6 DDL 게이트 실행(테이블 생성/진화). **[동기화]** 버튼 = 그 엔티티의 `menus`(SCREEN·resource/save_url)+`menu_columns`(name·col_type→기본 편집기 파생·term 키·rank) 행 자동 생성 — **master 단일 그리드 화면만**(detail 메타는 빌더/별도). 동기화는 **빌더 편집 우선**: 메뉴/컬럼 행이 없으면 생성, 있으면 새 컬럼 행만 추가(기존 행 안 덮음 — 시드 컨벤션 동형).
- **표준 기본 컬럼 노출 정책(기본값·멱등)**: 비즈니스 컬럼=그리드 컬럼 생성 / `id`·`domain_id`·`creator_id`·`updater_id`=그리드 숨김(gridRank null) / `created_at`·`updated_at`=읽기전용(readonly) 표시. 동기화가 만든 기본값일 뿐 — 이후 빌더에서 자유 조정(빌더 편집 우선이라 재동기화가 안 덮음).
- 두 버튼은 `menu_buttons` 메타(BUTTON_ACTION 코드값 추가+핸들러 레지스트리 — "선택지=DB·동작 매핑=코드 게이트" 원칙 그대로).
- **엔티티 관리 화면 = master-detail 메타 insert 화면**(`/settings/entities` — 좌 entities↔우 entity_columns·C1 `/settings/codes` 동형·화면 컴포넌트 신규 0). entities/entity_columns 자체의 읽기/bulk 는 **손수 계약**(common-codes 동형) — 엔티티 메타 쓰기에는 동적 재등록 트리거 로직이 딸리므로 §9 기준상 정적 소유가 맞다(자기 자신을 동적 등록하는 부트스트랩 역설 회피).

## 9. 결정 ⑧ — 동적/정적 경계 · 졸업 · 편입 (막다른 길 방지)

- **경계 기준 = 로직 유무**: 동적 = 데이터+제네릭 CRUD 까지(도메인 로직 0 — 설정·코드성·마스터 데이터에 적합). 쓰기에 도메인 규칙·이벤트 발행·교차 검증이 필요해지는 순간이 **정적 승격 신호**다. (유일한 범용 부수효과 = §7 캐시 플래그.)
- **졸업(동적→정적) 절차**: ① 정적 헥사고날 모듈(domain/application/adapter)을 작성해 같은 테이블에 매핑(테이블·데이터 이미 존재=보존) ② `entities` 행 **삭제**(동적 등록·`/data/:entity` 중단 — "정적 소유" 플래그 잔재 대신 행 제거·§3.9) ③ 화면 `resource_url/save_url` 을 정적 모듈 계약으로 교체(화면 메타·컬럼은 그대로). 정적/동적 한 DB 공존 안전(spike 검증).
- **편입(정적→동적·역방향)**: 이미 존재하는 테이블을 등록해 화면만 코드 0 으로 얻는다. DDL 불가침(§6)·데이터 경로만 제네릭. 기존 정적 쓰기 경로(예 `PUT /terminologies`)와 공존 — 어드민 단일 사용자 규모에서 LWW 수용.
- **테이블 공유 규칙**: 한 테이블의 **스키마 소유자는 항상 1곳**(동적=entities 메타 / 편입·졸업 후=정적 엔티티). 데이터 쓰기 경로는 겹칠 수 있으나 DDL 권한은 소유자만.

## 10. 결정 ⑨ — 첫 실증 = terminology 편입 (`/settings/terms` 코드 0)

- `terminologies` 에 **surrogate `id` uuid(앱 생성) PK 추가**, 기존 복합 PK(domain_id,category,name,locale)는 **unique 제약으로 강등**(사용자 확정) — 제네릭 엔진의 단일 `id_field` 전제 유지·타 메타 테이블 컨벤션 동형. dev 단계라 synchronize+재시드로 이행.
- **표준 세트 정합**: terminologies 는 `domain_id`·`created_at`/`updated_at` 을 이미 보유 — S1 의 id 추가(정적 엔티티 수정)로 편입 시점 DDL=0(기존 컬럼 보존·게이트 통과). `creator_id/updater_id` 부재는 무해(§3.1 — 감사 주입은 컬럼 존재 시에만).
- entities 에 terminology 행 시드(adopt·`clear_platform_cache_on_save=true`) → [동기화] → `/settings/terms` 화면이 **menus/menu_columns 행만으로** 선다. 라벨 편집→저장→캐시 자동 무효화→화면 라벨 즉시 반영(용어 빈 캐시 오염 함정 차단)이 실증 게이트.
- terminology 의 정적 쓰기 유스케이스(`setTerminology`·빌더 PUT)는 불변 — 편입은 화면 추가일 뿐 기존 경로를 대체하지 않는다.

## 11. 헥사고날 격리 (코어 불변)

- **`src/platform/dynamic-entity/`** 서브트리 신설(domain/application/adapter 동형): domain=엔티티 정의 순수 모델+col_type 매핑 순수 함수+DDL 계획 분류 순수 함수 / application=등록·DDL 적용·동기화·제네릭 CRUD 유스케이스 / adapter out=정적 메타 리포(entities 3테이블)+**전용 DataSource 제네릭 어댑터(buildMetadatas 격리 지점)** / adapter in=`/data/:entity`·`/entities` 컨트롤러.
- 타 도메인 모듈(sourcing·catalog·recommendation)은 이 엔진에 의존하지 않는다(프론트만 HTTP 소비 — platform 동형). dependency-cruiser 에 경계 규칙 추가: dynamic-entity 내부를 다른 모듈이 import 금지 + `buildMetadatas`/전용 DataSource 접근은 dynamic-entity 어댑터로 한정.

## 12. 트레이드오프

- private `buildMetadatas()` 의존 — TypeORM 버전업 시 깨질 수 있음. 어댑터 1곳 격리+버전업 감지 통합테스트로 상쇄(깨지면 그 1곳만 수선).
- 커넥션 풀 2개(메인+전용) — 로컬/어드민 규모에서 무시 가능, 풀 크기 env 로 제어.
- 동적 테이블엔 도메인 단위 테스트가 없다(로직 0이므로 테스트 대상도 제네릭 엔진 1벌) — 엔진 자체를 단위/통합으로 두껍게 검증하고 개별 엔티티는 검증 대상 아님.
- rename 불가(drop+add)·컬럼 제거=소실 — DDL 게이트가 §7.6 안내로 노출, 절차 우회 없음.
- 편입 테이블의 이중 쓰기 경로(정적+제네릭) — 단일 사용자 어드민에서 LWW 수용, 충돌이 실제 문제가 되면 그 테이블을 졸업(§9)으로 정리.

## 13. 대안 / 기각

- **코드 파일 생성(Elidom Java 방식)**: 생성된 컨트롤러/엔티티 파일의 드리프트·잔재·리뷰 부담. 기각 — 메타 저장+런타임 동적 구성+제네릭 1벌.
- **전역 synchronize 로 DDL**: 미등록 테이블까지 건드릴 위험(I-28 전례)·부수효과 통제 불능. 기각 — `schemaBuilder().log()` 스코프 실행.
- **DataSource 재초기화(destroy→initialize)**: 등록마다 전 커넥션 단절·요청 중단. 기각 — `setOptions`+`buildMetadatas` 핫 등록(spike 검증).
- **raw DDL + raw 쿼리 제네릭(QueryRunner 직접)**: 트랜잭션·transformer·findAndCount 를 수동 재구현. 기각 — EntitySchema 가 공짜로 제공.
- **외부 제네릭 백엔드(Hasura·PostgREST·AdminJS)**: L1 의존성 보수 원칙(§3.20)·헥사고날 격리 불가·기존 메타 화면 엔진과 이원화. 기각.
- **제네릭 엔진 복합키 지원**(terminologies 대응): 엔진·그리드·bulk 식별 전부 복합키 대응으로 복잡도 급증. 기각 — surrogate id(사용자 확정).
- **"정적 소유" 플래그로 졸업 표시**: 죽은 행 잔재(§3.9). 기각 — entities 행 삭제.
