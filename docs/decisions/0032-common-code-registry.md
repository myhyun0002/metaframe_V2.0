# 0032 — 공통코드 레지스트리: 마스터+디테일 DB 관리 + code-combo 양방향 변환 + 관리 화면 = server×有 첫 실증

> 상태: 채택(**Phase A1+A2+A3 구현 완료 2026-06-06 = Phase A(공통코드 전부) 완료** — A1: 테이블+포트/어댑터+CodeMapProvider+HTTP CRUD/bulk · A2: 6그룹 33코드값 시드[구현분만]+`GET /common-codes/codes?groups=…` 일괄 읽기+빌더 드롭다운 5종 DB 열거 전환+하드코딩·sourceCount 제거[I-30] · A3[합본1]: §3 양방향=web `code-combo` def[표시 코드값→description·미등록 원시값+title·paste 양쪽 매칭·커밋 colType 역직렬화 `commitValue`/`toWireValues`]+§4 옵션 bake-in=`assembleScreenMeta` codeMap 인자·CommonCode 바인딩 컬럼 options[name·description·rank] 인라인+시드 STATUS 그룹·에디터 그룹 code-combo 코드값 합류[확장 경로 실증]·데모 status 실증) · 날짜: 2026-06-05 · 짝 ADR: [0031 메타 그리드 편집 모델](0031-meta-grid-edit-model.md) · 스펙: [2026-06-05 메타 그리드·공통코드](../specs/2026-06-05-meta-grid-and-common-code.md)
> 관계: **ADR 0022 Phase 4 의 `common_code`(F) deferred 를 해제·구체화**(트리거=편집기 코드그룹+code-combo 수요 도래). ADR 0023(terminology)의 Postgres 단일원천+Redis read-through+쓰기 시 메타 캐시 동반 무효화 패턴을 그대로 계승. **B9 구두 결정 ④ "실증 화면=새 데모 메타"를 대체**(실증=공통코드 관리 화면 — 일회용 데모 대신 진짜 필요한 화면으로 도그푸딩).
> **개정(2026-06-06 — /design 참조 정합·D1~D6 확정)**: ① `domain_id`·`creator_id`/`updater_id` 제외 **취소** → 도입([ADR 0033](0033-multi-tenancy-skeleton.md)) · ② 바인딩 선언 `"code-combo:{그룹명}"` 문자열 **폐기** → `ref_type='CommonCode'`+`ref_name` 구조화([ADR 0034](0034-meta-schema-reference-alignment-and-migrations.md) 정합·0031 ④ 개정 동기) · ③ 이행 "dev synchronize+재시드" → **정식 마이그레이션**(0034·§3.19) · ④ 캐시 키 테넌트 차원(0033) · ⑤ 관리 화면=메타 그리드 2화면은 **재확인·유지**(D5②). 시드 범위=구현분만(D4 — code-combo 행은 S5 에서 def 와 함께 추가=확장 경로 첫 실증).
> **개정 2(2026-06-06 후속 — near-solution 풀범위·[ADR 0035](0035-near-solution-reference-adoption.md)/[0036](0036-master-detail-engine.md))**: ① **시드 범위 대폭 확장** — 편집기 4종뿐 아니라 **빌더 전 하드코딩 드롭다운을 common_code 로 이관 + 빌더가 DB 열거**(하드코딩 제거): 정렬→`ALIGNMENT`·편집위젯→`GRID_COLUMN_EDITOR`·검색위젯→`SEARCH_FIELD_EDITOR`·값종류→`ENTITY_FIELD_TYPE`·boolean→`BOOLEAN`·검색연산자→`SEARCH_OPER`·배치→`VIEW_LAYOUT`·관계→`ASSOCIATION` 등(near solution 코드그룹 데이터 참조·구현된 값만). web `option-sets.ts` 하드코딩(sourceCount 등 [STATUS I-30] 포함) 정리. ② **관리 화면 §5 "2화면 v1" → master-detail dual 단일 화면**([ADR 0036] 엔진 위·코드그룹↔코드값 좌우/상하) — N4 master-detail 앞당김. ③ `domain_id` **bigint**(0035)·캐시 키 `platform:{정수 domainId}:codes:{group}`. ④ 이행 = **synchronize+재시드**(마이그레이션 0 — 0034 개정·§3.19). ⑤ 슬라이스 **Phase A/B/C** 재정의(스펙 권위). **`code-combo` 양방향(§3)·옵션 bake-in(§4)·스키마(§2)는 유효.**

## 1. 맥락

선택지(enum·상태값)가 프론트 `option-sets.ts` 하드코드뿐이라(공통코드 테이블·도메인·API·UI 전부 0), 코드값(정수 10·문자열 "SELLING")을 라벨로 렌더하고 저장 시 코드로 되돌리는 **양방향 변환**이 불가능하다. 한편 ADR 0031 이 편집기 타입을 "DB 코드 그룹"으로 관리하기로 해 첫 소비처가 생겼고(자기참조 부트스트랩), server×writeContract 그리드의 첫 실증 화면도 필요하다. 사용자 고정 요구 R5: (a) 마스터+디테일 2단계 DB 레지스트리+관리 UI (b) 그리드 셀·검색 필드 어디든 code-combo 바인딩 (c) 코드↔description 양방향 변환 자동화.

## 2. 결정 ① — 스키마 (참조 프레임워크 동형 − 우리 컨벤션)

사용자 제공 참조 DDL(common_codes/common_code_details)을 따르되, 프로젝트 컨벤션으로 조정한다:

- **`common_codes`**(마스터=그룹): `id`(uuid, 앱 생성) · `name`(varchar — 그룹 코드, 예: `GRID_COLUMN_EDITOR`) · `description`(varchar null — 그룹 설명) · `bundle`(varchar null — 그룹 분류 묶음) · **`domain_id`(uuid NOT NULL)·`creator_id`/`updater_id`(uuid null)**(2026-06-06 개정 — ADR 0033) · `BaseOrmEntity`(created_at·updated_at). **unique(domain_id, name)**.
- **`common_code_details`**(디테일=코드): `id`(uuid) · `parent_id`(uuid — 마스터 **ID 참조, FK 제약 없음**·기존 menu_columns.menu_id 와 동일 방식) · **`name`(varchar — 코드값. DB에 저장되는 값의 문자열 표현)** · **`description`(varchar — 표시명. 렌더되는 라벨)** · `rank`(int — 드롭다운 순서) · `data_1`~`data_5`(varchar null — 코드 부가 속성, 참조 동형) · **`domain_id`·`creator_id`/`updater_id`**(ADR 0033) · `BaseOrmEntity`. unique(parent_id, name) · index(parent_id, rank).
- 참조 대비 **제외**: ~~`domain_id`·`creator_id/updater_id`~~(2026-06-06 개정으로 도입 — ADR 0033) · `enabled` 류 사용여부 플래그(참조에도 없음 — 코드 폐기=행 삭제, 기존 데이터의 미매칭 코드값은 원시값 그대로 렌더+title 로 미등록 표시 = §7.6 침묵 금지).
- 스키마 생성·변경 = **정식 마이그레이션**(ADR 0034·§3.19 — synchronize 아님).

## 3. 결정 ② — 코드값 매칭·양방향 변환 (R5c 핵심)

- **저장되는 코드값 = `details.name`(varchar) 단독 매칭.** 렌더 = `String(셀값)` ↔ `name` 매칭 → `description` 표시(미매칭 → 원시값+title). 저장(역직렬화) = **컬럼 `colType` 이 직렬화 권위**: number 면 `Number(name)`, string 이면 그대로. → 정수 상태값(10)과 문자열 코드("SELLING")가 **단일 메커니즘**.
- 검색도 동일: code-combo 검색 위젯은 label 을 보여주고 **코드값을 URL/필터로 전송**(`?status=10`), 백엔드 filterable(eq/in)은 기존 그대로 — 검색 경로에 변환 로직 추가 없음.
- 기각: `value1`(=data_1) 매칭(코드와 저장값 분리 — 필드 2개가 같은 역할을 나눠 혼동) · rank 매칭(순서 변경이 데이터 의미를 깨뜨림).

## 4. 결정 ③ — platform 모듈 소유 + terminology 동형 캐시 + 옵션 bake-in

- **platform 모듈 소유**(menus/terminology 옆, 헥사고날): 순수 도메인 모델 + out-port `CommonCodeRepository`·`CommonCodeCache` + TypeORM/Redis 어댑터 + application `CodeMapProvider`(read-through) + HTTP 읽기/CRUD/bulk-save. 타 모듈 비의존·프론트는 HTTP 만 소비(§7.2).
- **캐시**: `platform:{domainId}:codes:{groupName}` read-through(2026-06-06 개정 — 테넌트 차원, ADR 0033; terminology 의 terms 키 동형). **공통코드 쓰기 → codes + screen + tree 동반 무효화**(옵션이 화면 메타에 baked-in 이므로 — ADR 0023 ⑥ 연장).
- **옵션 전달 = 화면 메타 bake-in**: `assembleScreenMeta` 가 code-combo 컬럼의 `options`(name·description·rank순)를 메타에 인라인 — **순수함수에 codeMap 인자 추가**(termMap 과 동형, SQL JOIN 아님·캐시 미스 때만 1회). 클라 워터폴 0·셀 렌더 동기. 기각: 별도 `GET /common-codes/{group}` 클라 fetch(렌더 전 비동기 로딩 깜빡임·클라 캐시 관리·RSC 그리드와 부정합).
- 프론트 field-type **`code-combo`** def 1개 등록(ADR 0028 레지스트리): 표시=코드→description / 편집=select 드롭다운(메타 options) / 검색=select / paste=label·코드값 양쪽 매칭 / 커밋=colType 역직렬화. 선언 = **`grid_editor`(또는 `search_editor`)=`'code-combo'` + `ref_type='CommonCode'` + `ref_name='{groupName}'`**(2026-06-06 개정 — ~~`"code-combo:{groupName}"` 문자열~~ 폐기, 0031 ④ 개정·0034 정합. 정적 select 옵션셋도 `ref_type='OptionSet'`+`ref_name` 으로 동일 구조).

## 5. 결정 ④ — 관리 UI = 메타 그리드 2화면 = server×有 첫 실증 (도그푸딩)

- **`/settings/codes`**(그룹)·**`/settings/code-details`**(코드) **두 화면을 메뉴 메타 행으로 시드**(화면 코드 0): `resource_url`=공통코드 읽기 API·`grid_save_url`=bulk save·버튼=save/add/refresh. 디테일 화면은 그룹명 검색(eq)으로 거른다 — v1 수준 UX, master-detail 템플릿(N4)이 서면 한 화면으로 승격.
- 이 화면이 곧 **ADR 0030 의 빈칸 `server×有` 첫 실증**이다: 편집(0031 ①)→저장 버튼→bulk POST→트랜잭션→재조회 반영을 실 브라우저로 증명. ADR 0022 ⑤ 의 write 버튼(save·add) 활성 트리거도 이때 발동.
- 자기참조 도그푸딩 2겹: ① 편집기 코드그룹 4종이 첫 시드 데이터(빌더 드롭다운이 DB 열거) ② 그룹 화면의 `bundle` 컬럼을 `code-combo:CODE_BUNDLE` 로 전환해 code-combo 를 공통코드 화면 자신에서 실증.
- 기각: 손코딩 master-detail 1화면(메타 화면 실증 가치 약화·N4 와 중복) · 디테일 화면만 두고 그룹 자동 upsert(그룹 description/bundle 관리 불가) · 별도 데모 화면(일회용 비용).

## 6. 트레이드오프

- 옵션 bake-in 으로 화면 메타 페이로드가 커진다(그룹당 수 개~수십 개 행) — 어드민 규모에서 무시 가능, 캐시로 상쇄. 코드 그룹이 수백 개·행 수천 개가 되면 그때 그룹별 lazy 전환(YAGNI).
- `data_1~5` 는 당장 소비처 없는 여분 컬럼(참조 동형 — 사용자 결정). nullable varchar 라 비용 0, 코드 부가속성이 필요할 때 마이그레이션 없이 사용.
- 디테일 화면의 그룹 필터가 text 검색(v1) — 그룹명을 알아야 한다. master-detail(N4)에서 해소.
- 미매칭 코드값을 에러가 아닌 원시값 렌더로 두므로 "조용한 미등록"이 가능 — title 안내로 보완하고, 관리 화면에서 코드 추가로 즉시 복구된다.

## 7. 슬라이스 (2026-06-06 재정의 — 스펙 §8 이 권위)

S3(공통코드 백엔드[마이그레이션·domain_id 포함]+에디터 그룹 시드[구현분만 — D4]+bulk save) → S4(관리 화면 메타 시드+server×有 실증+빌더 드롭다운 DB 전환) → S5(code-combo 필드타입+코드그룹 행 추가[확장 경로 실증]+양방향 변환 실증). 상세·게이트=스펙 §8.
