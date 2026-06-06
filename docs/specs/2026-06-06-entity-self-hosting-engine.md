# 엔티티 self-hosting 엔진 — 화면에서 엔티티 정의 → DB·REST·화면 자동 (코드 0) [L1]

> 날짜: 2026-06-06 · ADR: [0037](../decisions/0037-entity-self-hosting-engine.md)(0021 ① 부분 supersede) · 단계: 1 (L1)
> 전제: STEP 0 spike 통과(방식 C 하이브리드 — EntitySchema 동적 등록 + schemaBuilder.log() 스코프 DDL, 실측 검증·커밋 0). 기술 리스크 해소 상태에서의 본 설계.

## 1. 목적

화면(엔티티 관리)에서 엔티티를 정의하면 ① DB 테이블 생성/진화 ② 제네릭 REST(`/data/:entity`) ③ 관리 화면(menus/menu_columns 자동 생성)이 **코드 0** 으로 완성된다. 코드 파일은 생성하지 않는다 — 정의=DB 메타, 처리=런타임 동적 구성+제네릭 1벌(ADR 0037 §1).

## 2. 범위

**포함**: 메타 3테이블(entities·entity_columns·entity_children[정의만])·전용 DataSource+부팅 재등록·DDL 안전 게이트·제네릭 REST 5라우트·엔티티→menus/menu_columns 동기화·엔티티 관리 화면(master-detail 메타 insert)·terminology 편입 실증(`/settings/terms`)·terminologies surrogate id 전환·dependency-cruiser 경계 규칙.
**제외(트리거 명시)**: entity_children 소비(findOne detail 포함·bulk cascade·detail 동기화 — 첫 동적 master-detail 수요)·ext_entity 동작(정의만)·동적 엔티티 위 비즈니스 로직(=정적 승격 신호, ADR 0037 §9)·운영 마이그레이션(§3.19 유지).

## 3. 데이터 (ADR 0037 §3~§4 — 여기서는 구현 관점 요약)

- `entities` / `entity_columns` / `entity_children` — 전부 id uuid 앱 생성·domain_id bigint·creator/updater null·BaseOrmEntity·ID 참조(FK 0). 컬럼 상세=ADR §3.
- 공통코드: `ENTITY_FIELD_TYPE` 에 `text` 코드값 추가 · `ID_TYPE`(uuid/bigint) 신설 · `ASSOCIATION`(1:N/1:1)·`DELETE_STRATEGY` 는 entity_children 소비 시점에 시드(정의만인 컬럼에 미리 시드 안 함 — 구현분만 원칙 D4).
- col_type→PG 매핑 = dynamic-entity 어댑터 한 곳의 상수 맵(ADR §4).
- **표준 기본 컬럼 세트 자동 합성(ADR §3.1)**: 동적 데이터 테이블 = 비즈니스 컬럼(entity_columns) + 엔진 자동 부착 `id`(id_type)·`domain_id`(bigint NOT NULL)·`created_at`/`updated_at`(timestamptz)·`creator_id`/`updater_id`(uuid null). entity_columns 에 표준 컬럼 이름 정의=검증 거부(§7.6). 편입 테이블은 강제 부착 아님(존재 컬럼만 매핑).
- **terminologies 전환**: surrogate `id` uuid PK + unique(domain_id,category,name,locale) 강등. 이행=dev synchronize+재시드(§3.19). 정적 리포·도메인·HTTP 계약 불변(키 조회 로직은 unique 로 동일 동작).

## 4. 모듈 / 포트와 어댑터 (`src/platform/dynamic-entity/`)

| 계층 | 내용 |
|---|---|
| domain | `EntityDef`/`EntityColumnDef` 순수 모델 · `pgTypeOf(colType,size)` 순수 함수 · **표준 기본 컬럼 합성+예약 이름 검증 순수 함수**(비즈니스 컬럼+표준 세트→EntitySchema 컬럼 정의·ADR §3.1) · DDL 계획 분류 순수 함수(`classifyDdl`: additive/destructive 판정) · 동기화 산출 순수 함수(entity→menus/menu_columns 행 — 표준 컬럼 노출 정책 포함) |
| application | in-port: `RegisterEntity`(등록/재등록)·`ApplyEntityDdl`(게이트+실행)·`SyncEntityScreen`(menus/columns 생성)·`GenericData`(grid/단건/bulk CRUD)·entities 메타 CRUD. out-port: `EntityDefRepository`(정적 메타)·`DynamicEntityStore`(동적 등록·repo 획득·DDL 계획/실행) |
| adapter out | TypeORM `EntityDefRepository`(메인 DataSource — entities 3테이블) · **`TypeOrmDynamicEntityStore`(전용 DataSource — `new EntitySchema`+`setOptions`+`buildMetadatas()` 유일 호출 지점·`schemaBuilder().log()` 게이트)** |
| adapter in | `DataController`(`/data/:entity` 5라우트) · `EntitiesController`(`/entities` 읽기 grid+bulk — 손수 계약·common-codes 동형) |

- 부팅: `OnApplicationBootstrap` 에서 entities 전체 재등록(엔티티별 부분 격리 §3.12).
- depcruise 규칙 추가: 타 모듈→`platform/dynamic-entity` 내부 import 금지·전용 DataSource/`buildMetadatas` 접근=해당 어댑터 한정.
- 캐시 플래그: bulk/단건 쓰기 성공 후 `clear_platform_cache_on_save=true` 면 기존 `ManagePlatform.clearCaches` 호출(platform 내부 재사용·새 메커니즘 0).

## 5. 계약 (HTTP)

- `GET /data/:entity` → `{items,total}`(공유 `applyGridQuery`·filterable/sortable=entity_columns 파생) · `GET/PUT/DELETE /data/:entity/:id` · `POST /data/:entity/bulk` `{created,updated,deleted}`(단일 트랜잭션·LWW — 0031 동형). 미등록 entity=404 §7.6.
- **테넌트·감사=서버 권위(ADR §7)**: GET=TenantContext `domain_id` 자동 필터 / create=`id`·`domain_id`·`created_at`·`creator_id` 자동 주입 / update=`updated_at`·`updater_id` 자동(단건·bulk 동일). 클라가 표준 컬럼을 보내도 서버 값으로 덮는다(위변조 차단).
- `POST /entities/:id/apply`(DDL): 응답=`{plan: sql[], destructive, lossEstimate}` — destructive 면 미실행, `?confirm=true` 재호출로 실행(rename 은 confirm 불가·절차 안내). 가산적=즉시 실행.
- `POST /entities/:id/sync`: menus/menu_columns 생성(없으면 생성·있으면 새 컬럼 행만 추가 — 빌더 편집 우선).
- `/entities`·`/entities/bulk`: 엔티티 메타 자체의 grid 읽기+CUD(손수 계약 — 관리 화면이 소비).
- 프론트: 변경 거의 0 — 화면 엔진·편집 모델·버튼이 기존 그대로 `/data/*` 를 소비. 신규=버튼 핸들러 2개(entity-apply·entity-sync — BUTTON_ACTION 코드값+buttons.ts 핸들러, destructive confirm 다이얼로그 포함).

## 6. 슬라이스 로드맵 (각 = /next 1회 + 게이트)

### S1 — 메타 테이블 + 전용 DataSource + 부팅 동적 등록 ✅ (2026-06-06 합본1 — S2 와 함께 완료)
entities/entity_columns/entity_children 엔티티·도메인·리포 + terminologies surrogate id 전환 + ENTITY_FIELD_TYPE `text`·ID_TYPE 시드 + 전용 DataSource(`DYNAMIC_DB_POOL_SIZE` env·`.env.example`) + `TypeOrmDynamicEntityStore`(등록만) + 부팅 부트스트랩 + buildMetadatas 버전업 감지 it.
**게이트**: it — 시드 엔티티 등록→`getRepository` CRUD 동작·**동적 테이블 생성 시 표준 기본 컬럼 6종 자동 부착 확인(psql `\d`)**·**entity_columns 에 표준 컬럼 이름 중복 정의 시 거부(§7.6 안내)**·정적 테이블 불가침·재시드 멱등·terminologies id 전환 후 기존 용어 경로(라벨 해석·PUT) 회귀 0.

### S2 — 제네릭 REST + DDL 게이트 ✅ (2026-06-06 합본1 — ADR 0037 개정 1: varchar 무제한 기본·단일 rename=RENAME COLUMN 보존 confirm·인덱스 미러링)
`/data/:entity` 5라우트(grid 계약·colType 역직렬화·bulk 트랜잭션·캐시 플래그) + `POST /entities/:id/apply`(log 게이트·additive/destructive 분류·confirm 2단계).
**게이트**: curl — 동적 엔티티 생성→apply(CREATE)→CRUD 왕복→컬럼 추가 apply(ALTER 보존)→destructive 차단+confirm 실행·미등록 404·grid filter/sort 메타 화이트리스트·it(트랜잭션 롤백).

### S3 — 엔티티 관리 화면 + [엔티티 생성]·[동기화] ✅ (2026-06-06 합본2 — ADR 0037 개정 2: sync 위치 /settings/{name}·기본 CRUD 버튼·라벨 기본값)
`/settings/entities` master-detail 메타 시드(entities↔entity_columns·화면 코드 0) + `/entities` grid/bulk 손수 계약 + sync 유스케이스/라우트 + BUTTON_ACTION 2코드+프론트 핸들러(confirm 다이얼로그).
**게이트 ✅**: 헤드리스 20체크 — 화면에서 새 엔티티+컬럼 정의→[엔티티 생성]→psql 테이블+표준 6종 실재→[동기화]→사이드바/화면 자동 생성→그 화면에서 행 CRUD 왕복 — **전 과정 코드 0**.

### S4 — ★terminology 편입 실증 (`/settings/terms` 코드 0) ✅ (2026-06-06 합본2)
entities 에 terminology 행 시드(adopt·캐시 플래그 true·DDL 0 확인) + sync → `/settings/terms`. 표준 세트 정합: terminologies 는 domain_id·created/updated_at 기보유 + S1 의 id 추가로 편입 DDL=0(기존 컬럼 보존·게이트 통과)·creator/updater 부재 무해(감사 주입=컬럼 존재 시에만).
**게이트 ✅**: 헤드리스 15체크 — 화면에서 용어 value 편집→저장→**캐시 자동 무효화→타 화면 라벨 즉시 반영**(재기동·수동 초기화 0)·기존 빌더 PUT 경로 회귀 0(it)·adopt 시 계획 SQL 0(curl).

## 7. 성공 기준

1. "화면에서 엔티티 정의→테이블→REST→화면→CRUD" 전 과정에 코드·시드 수정 0(S3 게이트).
2. terminology 화면이 메타 행만으로 서고, 저장 즉시 라벨 반영(S4 게이트).
3. 정적 테이블·기존 손수 계약·화면 엔진 전부 회귀 0(매 슬라이스 — unit/it/depcruise/build/웹 tsc/재시드 멱등/헤드리스).

## 8. 리스크

- private `buildMetadatas` — 버전업 감지 it 로 조기 발견(ADR §12).
- DDL 파괴 변경 — 게이트 기본 차단+lossEstimate confirm(ADR §6). 우회 경로 없음.
- 동적 엔진에 로직이 스며드는 것 — 경계 기준(로직 유무)·졸업 절차로 차단(ADR §9). 리뷰 시 "이 코드가 특정 엔티티를 아는가"를 안티패턴 신호로.

## 9. 다음 단계

~~`/next` = S1.~~ ~~S1+S2 완료(2026-06-06 합본1) → 합본2(S3+S4).~~ **S1~S4 전부 완료(2026-06-06 합본2)** → 다음 `/next` = 시스템 재분석 → N4(폼/액션/앱셸 메타화)와 합류 — 동기화가 만든 화면의 폼/액션 고도화는 N4 가 담당.
