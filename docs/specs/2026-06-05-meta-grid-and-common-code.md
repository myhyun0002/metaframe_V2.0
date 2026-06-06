# 메타 주도 그리드 편집 모델 + 공통코드 레지스트리 — 통합 스펙

- 날짜: 2026-06-05 · **개정: 2026-06-06**(참조 DDL 정합·멀티테넌트·마이그레이션 — D1~D6 사용자 확정) · 상태: S1 구현 완료·S2~S5 재정의(구현 전)
- 결정: [ADR 0031](../decisions/0031-meta-grid-edit-model.md)(편집 모델·개정)·[ADR 0032](../decisions/0032-common-code-registry.md)(공통코드·개정)·[ADR 0033](../decisions/0033-multi-tenancy-skeleton.md)(멀티테넌트 골격)·[ADR 0034](../decisions/0034-meta-schema-reference-alignment-and-migrations.md)(스키마 정합+마이그레이션)
- 관련: ADR 0030(단일 Grid — §2 편집성 파생만 0031 이 supersede)·0028(field-types 레지스트리)·0023(terminology 캐시 패턴·라벨 분리 예외)·0022(Phase 4 F 구체화)·0021(절대 경계 — ③ 단일테넌트만 0033 이 supersede)
- 층: **L1(범용 프레임워크)** — 메타·그리드·공통코드·테넌시에 L2 도메인 개념 0(§0·§8).

## 1. 목적

참고 어드민 프레임워크 수준으로 ① 모든 그리드가 기본 편집 가능(서버 소스 포함, 영속은 저장 버튼 게이트 — S1 완료) ② 메타 스키마가 참조 DDL 과 구조 정합(전 컬럼·고정 요구 네이밍) ③ 멀티테넌트 골격(domain_id·TenantContext) ④ 편집기 타입이 컨텍스트별 코드 그룹(DB)으로 관리 ⑤ 공통코드(code-combo) 코드↔라벨 양방향 변환이 동작하게 한다. 스키마 변경은 전부 정식 마이그레이션(§3.19)으로.

## 2. 범위

**포함**: ~~Grid 편집 게이트 제거·colType 파생 기본 편집기·WriteContract 의미 축소~~(S1 완료)·bulk save 계약·**TypeORM 마이그레이션 체계 도입**·**멀티테넌트 골격(domains·domain_id·TenantContext·캐시 키 테넌트 차원·감사 컬럼)**·**menu_columns 참조 전 컬럼 정합**(`variant`→`search_editor`·`form_default`→`def_val` 개명, ref_name 등 추가, ref_label/value_field·form_rank 드롭)·readonly/key 편집기·공통코드 백엔드(테이블 2·도메인·포트·어댑터·API·Redis)·관리 화면 메타 2개·code-combo 필드타입·에디터 코드그룹 시드(구현분만).
**제외(deferred)**: 폼엔진(FORM_FIELD_EDITOR 값 채움 — N4)·master-detail 템플릿(N4 — `detail_form_id` 류 컬럼도 그때)·resource-*/image-* 편집기(미구현 — 시드도 안 함, D4)·dirty 페이지 간 오버레이·공통코드 enabled 플래그·**감사 컬럼 채우기**(스키마만 지금, 값은 인증 H 때)·**테넌트 실해석**(서브도메인/헤더 — TenantContext 어댑터 교체 확장 지점)·ADR 0021/0022 기각 컬럼(envelope·제네릭 CRUD·routing_type — 기각 유지)·인라인 라벨 term/text(terminology 가 단일 출처 — 의도된 구조 예외).

## 3. 데이터 모델 (전부 정식 마이그레이션 — §3.4)

### 3.0 신규 — domains + 테넌트·감사 컬럼 (ADR 0033)

```
domains   id(uuid PK) · name(unique) · description? · created_at · updated_at   — 기본 테넌트 1행 시드
```

- `domain_id`(uuid **NOT NULL**, domains.id ID 참조·FK 없음): `menus`·`menu_columns`·`menu_buttons`·`terminologies`·`common_codes`·`common_code_details` 전부.
- `creator_id`/`updater_id`(uuid **null**): `menus`·`common_codes`·`common_code_details`(참조가 가진 테이블만). 인증(H) 전까지 null.
- 인덱스 전환: menus **unique(domain_id,name)**·**unique(domain_id,path)** / terminologies PK **(domain_id,category,name,locale)** / common_codes **unique(domain_id,name)**. 자식 테이블 unique 는 부모 키 스코프 유지.

### 3.1 신규 — 공통코드 (platform 모듈, ADR 0032 §2 개정)

```
common_codes         id(uuid PK) · name · description? · bundle? · domain_id · creator_id? · updater_id?
                     · created_at · updated_at          unique(domain_id, name)
common_code_details  id(uuid PK) · parent_id(ID 참조·FK 없음) · name(=코드값) · description(=표시명)
                     · rank(int) · data_1~data_5? · domain_id · creator_id? · updater_id?
                     · created_at · updated_at          unique(parent_id, name) · index(parent_id, rank)
```

### 3.2 변경 — menu_columns (참조 전 컬럼 정합, ADR 0034 §3)

| 구분 | 내용 |
|---|---|
| 개명 | `variant`→**`search_editor`**(SearchVariant enum 폐기→자유 문자열) · `form_default`→**`def_val`** |
| 추가 | `description?`·`rank`(컬럼 정의 순서 — 빌더 마스터 탭 정렬·idx(menu_id,rank))·**`ref_name?`**(바인딩 — §6)·`col_size?`·`nullable`·`ref_params?`·`ref_related?`·`ext_field`·`search_name?`·`uniq_rank?`·`form_format?`·`range_val?` + **unique(menu_id,name)** — ref_name·rank·description 외엔 "정의만(소비처 없음)" 컬럼 주석 명시·빌더 미노출 |
| 드롭 | `ref_label_field`·`ref_value_field`(→향후 `ref_params`)·`form_rank`(→`rank`) — 셋 다 미사용·동작 변경 0 |
| 존치 | **`ignore_on_save`**(D2 — 저장 payload 제외 단독 권위·0031 ⑤ 병합 폐기)·`auth` |

**menus**: `category?` 추가(정의만)+idx(category,menu_type,rank). 개명 보류(icon·path·visible·page_size 유지 — ADR 0034 §2 원칙 2). **menu_buttons**: 변경 없음(domain_id 외 — logic/button_type 은 action/target 과 동역할이라 미추가).

### 3.3 시드 — 에디터 코드그룹 (부트스트랩, D4=구현분만)

- `ENTITY_FIELD_TYPE`(string·number·boolean·date·datetime) · `GRID_COLUMN_EDITOR`(**readonly·key**·text·number·boolean·date·datetime·textarea·select — 9종, S2 시점 def 전부 구현) · `SEARCH_FIELD_EDITOR`(text·number·range·date·dateRange·boolean·select·multiSelect — 8종) · `FORM_FIELD_EDITOR`(빈 그룹 — N4) · `CODE_BUNDLE`(S5 실증용 그룹 분류 값).
- **`code-combo` 행은 S5 에서 def 구현과 함께 추가** — "새 편집기 = 코드 데이터 한 줄 + 레지스트리 등록 1곳"(§3.2·§8 확장 지점) 경로의 첫 실증. 미구현 편집기(resource-*·image-*·code-column·view-field)는 시드하지 않는다(빌더 드롭다운에 노출되면 전부 동작 보장).
- 시드는 멱등(name 키 upsert·기본 도메인 스코프, 기존 seedScreen 패턴) — 단 스키마 생성은 시드가 아니라 마이그레이션(§3.4).

### 3.4 마이그레이션 — **보류**(2026-06-06 사용자 결정·ADR 0034 개정·§3.19)

- 운영 데이터 없음·곧 스키마 전면 변경 단계 → **마이그레이션 도입 보류**(YAGNI). **dev `synchronize` + 재시드 유지**(스키마 변경=엔티티 수정→dev DB 재생성/synchronize + `seed:platform`). 마이그레이션·베이스라인은 운영 근접 시점에.

## 4. 모듈/도메인 모델 (platform — terminology 동형)

- **테넌시(ADR 0033)**: out-port `TenantContext`(현재 요청의 domainId) + `StaticTenantContext` 어댑터(부팅 시 기본 도메인 해석·고정 반환). **모든 platform 리포지토리·캐시가 domainId 로 필터/키 스코프.** 실해석=어댑터 교체 확장 지점(코어 불변·분기 0). 소유=platform(2번째 소비 모듈 등장 시 shared 승격).
- **domain**: `CommonCode`(그룹)·`CommonCodeDetail`(코드) 순수 모델 + 순수 함수(그룹별 옵션 정렬 등). out-port `CommonCodeRepository`(그룹/디테일 CRUD·그룹명으로 디테일 일괄 로드)·`CommonCodeCache`(getGroup/setGroup/invalidate).
- **application**: `CodeMapProvider`(read-through: 캐시 미스 → repo → 캐시) · `ManagePlatformService` 확장(공통코드 CRUD + bulk save + 캐시 무효화 오케스트레이션).
- **adapter/out**: `CommonCodeOrmEntity`·`CommonCodeDetailOrmEntity`(BaseOrmEntity)·`TypeOrmCommonCodeRepository`·`RedisCommonCodeCache`.
- **adapter/in**: platform 컨트롤러 확장 — 읽기(그리드 envelope)·CRUD·bulk save.
- `assembleScreenMeta(meta, termMap, **codeMap**)`: code-combo 컬럼(`grid_editor`/`search_editor`='code-combo'+`ref_name`)의 `options: {value,label}[]` 를 메타에 인라인(순수함수 인자 추가 — SQL JOIN 아님). 메타 캐시 미스 때만 로드.
- **캐시 키(테넌트 차원·ADR 0033)**: `platform:{domainId}:menus:tree`·`platform:{domainId}:screen:{path}`·`platform:{domainId}:terms:{locale}`·`platform:{domainId}:codes:{group}`. **공통코드 쓰기 → codes + screen + tree 동반 무효화**(ADR 0023 ⑥ 동형). S2 전환 시 구키 전체 flush(잔존 오염 방지 — 용어 캐시 오염 전례).

## 5. HTTP 계약

테넌트는 서버측 해석 — **API shape 에 domain_id 없음**(클라 불변·프론트 엔진 변경 0).

### 5.1 공통코드 읽기 (메타 화면 resource_url)

- `GET /common-codes` → `{items,total}`(공유 applyGridQuery·filterable: name like·bundle eq 등 — platform 소유 화이트리스트).
- `GET /common-codes/details?parentName=...` → `{items,total}`(parentName eq 로 그룹명→id 해석 후 디테일 조회. filterable: parentName eq·name like).

### 5.2 bulk save (grid_save_url 계약 — 첫 구현)

```
POST /common-codes/bulk            (그룹 화면)
POST /common-codes/details/bulk    (디테일 화면)
body: { created: RowValues[], updated: RowValues[], deleted: string[] }   // deleted = idField 값 배열
→ 200 { created: n, updated: n, deleted: n }   // 단일 트랜잭션 all-or-nothing·LWW
→ 4xx/5xx { message }                          // 전체 롤백 — §7.6 원인 메시지(어느 행이 왜)
```

- payload 행에서 **`ignore_on_save`=true·virtual 필드는 제외**(D2 — readonly 편집기는 표시·편집만 관장, payload 권위는 ignore_on_save), `key`·idField 는 포함(식별).
- 디테일 created 는 `parentName` 으로 그룹을 지정(백엔드가 name→parent_id 해석, 미존재 그룹 → 행동 가능 메시지). domain_id 는 서버가 TenantContext 로 채운다.
- `grid_save_url` 은 모듈 손수 계약(제네릭 백엔드 금지 — ADR 0021 경계). 다른 화면이 저장을 가지려면 그 모듈이 자기 bulk 엔드포인트를 만든다.

### 5.3 공통코드 단건 CRUD

빌더/관리 보조용 `POST/PATCH/DELETE /common-codes(/details)/:id` — 기존 메뉴/컬럼 CRUD 와 동일 패턴(쓰기 시 캐시 무효화).

## 6. 프론트 계약 (web/)

- **Grid 편집 기본화**: ✅ S1 완료 — DraftGrid=단일 표 본체(`displayMode='read'`·`renderHeaderCell` 주입·`typeKey()` colType 파생)·ServerGridControls=크롬·WriteContract `{commit,newRow,reorder}` 축소·allow*=props·dirty 이동 다이얼로그·`commitGridRows` 휴면 골격. *(상세는 S1 항목·PROGRESS — 이 절의 구계약 서술은 S1 정정으로 대체됨.)*
- **WriteContract = 영속 계약**: 서버 소스 화면은 `menus.grid_save_url` 존재 시 grid-screen 이 bulk 엔벨로프 어댑터(toEnvelope→POST→성공 시 `router.refresh()`+드래프트 클리어+토스트 "N건 저장")를 자동 배선.
- **readonly/key def**(S2): field-types 에 def 추가 — readonly=display 전용+muted(기존 locked 스타일 재사용) / key=신규행 text 편집·serverId 행 잠금. `GridColumn.readonly`·`lockWhenSaved` boolean prop 제거(editor 키로 전환). **저장 payload 제외는 `ignoreOnSave` 메타 필드가 단독 결정**(D2 — commit 분류에서 제외·coerceCellWrite 의 readonly 가드는 def.readonly 그대로).
- **datetime def**(S2): S1 의 별칭(date def 해석) → 전용 def.
- **바인딩 = ref_name**(D5①): 편집기 컬럼 값=순수 키, `ref_type`('CommonCode'|'OptionSet')+`ref_name` 으로 옵션 소스 지정. `"select:{셋}"`·`"code-combo:{그룹}"` 문자열 파싱 폐기 — 기존 시드의 `:` 문법은 S2 마이그레이션·시드에서 컬럼 분해로 이관.
- **code-combo def**(S5): 표시=options 매칭 description(미매칭=원시값+title §7.6) / 편집=select / 검색=select(라벨 표시·코드값 전송) / paste=코드값·label 양쪽 매칭 / 커밋=colType 역직렬화(`Number()` for number).
- **dirty 이동 경고**: ✅ S1 완료(미저장 이탈 다이얼로그→계속하면 드래프트 폐기).
- **빌더**(S2~S4): 그리드셋업=`ignoreOnSave` 열 **유지** + 편집기 select 에 readonly/key 포함(D2 — S1 기구현 2열 위에 편집기 열 보강), 조회셋업 variant→search_editor, 컬럼셋업 마스터 탭 정렬=`rank`, 메뉴 폼에 `gridSaveUrl` 입력칸, 바인딩 입력=편집기 드롭다운+참조(ref_type/ref_name) 칸, 편집기 드롭다운=DB 코드그룹 열거(S4부터).

## 7. 성공 기준 (게이트)

1. ✅ /demo(서버 소스·계약 없음) 편집·복붙·행추가·undo + 저장 버튼 없음(휘발) + 회귀 green(S1 26체크).
2. **grep 게이트(S2)**: `variant`(menu_columns 맥락)·`lockWhenSaved`·`form_default|formDefault`·`form_rank|formRank`·`refLabelField|ref_label_field`·`refValueField|ref_value_field`·에디터 `"{editor}:{인자}"` 문법 잔존 0. (~~ignore_on_save 0~~ — D2 로 존치.)
3. **마이그레이션 게이트(S2)**: 빈 DB → `migration:run` → `seed:platform` 으로 전체 기동 + `migration:revert` down 동작 + dev synchronize off 확인 + 구 캐시 키 flush·신 키(`platform:{domainId}:*`) 실측.
4. **테넌트 게이트(S2)**: 전 platform 쿼리가 domainId 필터(통합테스트로 타 도메인 행 비가시 실증)·HTTP shape 불변.
5. 공통코드 라이브 curl(S3): CRUD→codes+screen+tree 캐시 무효화 즉시 반영·시드 멱등·bulk 트랜잭션(고의 실패 행 포함 시 전체 롤백).
6. 실 브라우저(S4): /settings/codes 에서 편집→저장→재조회 반영(server×有 왕복)·빌더 편집기 드롭다운=DB 열거.
7. code-combo(S5): 정수 코드값 10 → "판매중" 렌더 → 수정 저장 시 number 10 왕복(콘솔 0·§7.6 미매칭 title) + code-combo 행 추가=데이터 한 줄+def 1곳 실증.
8. 도메인 단위 테스트 DB 없이 ms(§2.2)·depcruise 0.

## 8. 슬라이스 로드맵 (각각 /next 1회·독립검증·기존 동작 보존 게이트)

| # | 내용 | 핵심 산출물 | 회귀 게이트 |
|---|---|---|---|
| **S1** | ✅ **완료** — 편집 기본화+저장 게이트 골격(웹 only) | 두 렌더 본체 통일(DraftGrid·ServerGridControls)+startEdit 게이트 제거·colType 파생 편집기·WriteContract 축소·dirty 이동 경고·commitGridRows 휴면 골격 (+후속 3건: in-place 룩·선택/dirty 색 분리·단일 셀 복붙/fill Ctrl 전용) | ✅ 헤드리스 26(+후속 23/18/24)체크 green·tsc·lint·백엔드 test/depcruise |
| **S2** | **멀티테넌트 골격+스키마 정합·개명**(백+웹+빌더 — ADR 0033/0034·**마이그레이션 보류**: synchronize+재시드). 2단계 green 체크포인트: ⓐ domains+domain_id 전 테이블+TenantContext+전 쿼리 필터+캐시 키 테넌트 차원·구키 flush ⓑ 컬럼 정합(개명 variant→search_editor·form_default→def_val / 추가 ref_name 외 / 드롭 ref_label/value_field·form_rank)+readonly/key/datetime def+`:` 문법→ref_* 이관+빌더(조회셋업 개명·그리드셋업 편집기 열·gridSaveUrl 입력칸) | 테넌트 게이트(§7-4)·grep 게이트(§7-2)·재시드 멱등·검색폼/빌더/전 화면 회귀 0·tsc/lint/test/depcruise |
| **S3** | 공통코드 백엔드 | 마이그레이션(테이블 2)·도메인·포트·어댑터·읽기/CRUD/bulk API·Redis·에디터 그룹 시드(구현분만 §3.3)+CODE_BUNDLE | lint/unit/it/depcruise·라이브 curl(§7-5) |
| **S4** | 관리 화면+실증 | /settings/codes·/settings/code-details 메타 시드(D5② 2화면)·save/add 버튼 활성·빌더 편집기 드롭다운 DB 그룹 전환 | 실 브라우저 server×有 왕복(§7-6) |
| **S5** | code-combo 바인딩 | code-combo def+코드그룹 행 추가(확장 실증)·assembleScreenMeta codeMap bake-in·bundle 컬럼=CommonCode:CODE_BUNDLE 실증 | 코드↔라벨 왕복(§7-7)·기존 select 화면 회귀 0 |

## 9. 리스크

- **S2 비대**: 마이그레이션 인프라+테넌트+정합이 한 슬라이스 — 내부 ⓐⓑⓒ 단계화·각 단계 green 후 진행(사용자 지시로 한 슬라이스 유지).
- **개명·드롭 누락**: 도메인~프론트 관통 — grep 게이트(§7-2)로 통제.
- **캐시 키 전환**: 구키 잔존 시 빈/구 메타 오염(용어 캐시 오염 전례) — S2 에서 전체 flush+신 키 실측, STATUS 의 캐시 복구 명령 갱신.
- **bulk all-or-nothing 대량 저장**: PASTE_MAX_ROWS=200 상한 내라 무해. 대량 import 는 별도 설계.
- **공통코드 캐시 오염**: 쓰기 경로에서 codes+screen+tree 셋 다 지우는 단위 테스트 필수.
- **"정의만" 컬럼 오해**: 컬럼 주석 "정의만(소비처 없음)" 명시+빌더 미노출(ADR 0034 §6).

## 10. 다음 단계

**다음 /next = S2.** S5 이후 = N4(폼 엔진→액션 프레임워크→앱셸 메타화, ADR 0030 §5 로드맵 유지 — FORM_FIELD_EDITOR·master-detail 템플릿·menu_details 가 그때).
