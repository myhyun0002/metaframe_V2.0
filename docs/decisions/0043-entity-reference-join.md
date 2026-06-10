# 0043 — 엔티티 참조/조인 (표시명 해석·검색·정렬)

> 상태: 채택(설계) · 날짜: 2026-06-09 · 관련 스펙: [2026-06-09-reference-join-and-aggregate](../specs/2026-06-09-reference-join-and-aggregate.md)
> 선행: 0041(선언적 쿼리 코어)·0042(연산자 16종·AND/OR 트리·타입드 빌더)·0037(엔티티 self-hosting)·0033(멀티테넌트 골격)

## 맥락

컬럼이 식별자(uuid 또는 PK 아닌 unique 키)를 저장해 다른 엔티티를 참조하면, 화면에 사람이 못 읽는 원본값이 뜬다.
단일 참조와 배열(JSON 문자열 배열) 참조 둘 다 실사용이다. 0041·0042 코어는 단일 테이블 한정이라 참조 컬럼을
표시명으로 해석·검색·정렬할 수단이 없다. ARCHITECTURE 의 **FK 금지**(TypeORM 관계/외래키 안 씀)는 유지해야 한다.

## 결정

**메타 주도 SQL JOIN 으로 표시명을 해석한다 — 단일 QueryBuilder 실행기를 조건부로 확장하고, 새 경로를 흩지 않는다.**

1. **참조 메타(entity_columns 순수 추가)** — `ref_entity`·`ref_value_field`·`ref_display_field` nullable 3컬럼. 셋 다 null 이면 참조 아님. 배열 여부는 본 컬럼 `col_type`(JSON 배열 타입)으로 판별 — 단일/배열 같은 3컬럼, 실행기가 갈래를 고른다. menu_columns 의 `ref_type`/`ref_name`(OptionSet/CommonCode 편집기 옵션 소스)과 의미 충돌 0(별도 필드). sync(composeSyncScreen)로 menu_columns 전파(term·0042 동형).

   - **배열 참조 판별 토큰 = `col_type` 값 `'array'`** — PG `text` 저장(`PG_TYPE_BY_COL_TYPE['array']='text'`), 값은 JSON 문자열 배열(`["v1","v2"]`)이며 §3-3 `::jsonb` 가드를 전제한다. 참조 메타 3컬럼이 다 채워진 `array` 컬럼이 배열 참조, 그 밖(`string` 등)은 단일 참조다. **이름 근거**: 가드·`string_agg`·`jsonb_array_elements_text`·`ANY`가 전부 *배열 전용* 연산이라 `'array'`가 의미 정합 — `'json'`은 객체까지 포함해 과대약속이라 기각. **계약 영향**: `ColType` 유니온에 `'array'` 순수 추가(기존 6종·시드 불변 = 비파괴). 판별은 dynamic-schema 의 `isArrayColType` 한 곳(분기 흩지 않음). **빌더 드롭다운(ENTITY_FIELD_TYPE 시드 노출)·web json-array 표시/편집 필드타입은 별도 web 슬라이스(§4.6)로 보류** — 지금 노출하면 web 핸들러가 0이라 선택만 되고 표시가 깨지는 死 메타가 된다. 백엔드 해석(표시·검색·정렬)은 it 로 liveness 증명.

2. **FK 금지 준수 — 메타 주도 값 매칭** — TypeORM 관계/FK 가 아니라, 같은 dynamic-entity 전용 DataSource 에 등록된 두 엔티티 테이블을 QueryBuilder `leftJoin(refTable, alias, 'alias.valueField = e.col AND alias.domain_id = :dom')` 으로 이름·메타로 조인한다. 테넌트(domain_id)는 양쪽 스코프. 테이블·컬럼·alias·ON 은 전부 메타 + SAFE_IDENTIFIER, 값만 바인딩 → 인젝션 0.

3. **단일 실행기 조건부 조각** — shared 는 entity_columns 를 모른다(경계). 호출자(동적 store)가 메타에서 범용 `RefSpec[]` 을 조립해 `queryPage(repo, spec, scope, refs?)` 로 주입한다. `refs` 가 비면 **기존 getMany 경로 그대로**(0041·0042 파리티 85 보존), 비지 않으면 ref.kind 로 조각을 고른다 — **참조 메타 유무로 갈리는 데이터 주도 분기 1개**(경로 둘로 쪼갬 아님).
   - **단일** = `leftJoin` + `addSelect('alias.display','col__display')`, 본 쿼리는 `getRawAndEntities()` 로 raw 의 표시값을 entity 에 인라인 병합. 검색 `alias.display ILIKE`, 정렬 `alias.display`.
   - **배열** = 상관 스칼라 서브쿼리(`string_agg`+`jsonb_array_elements_text`+`ANY`) addSelect 표시 / `EXISTS` 검색 / string_agg 표시문자열 정렬.

4. **표시값은 `/data` 응답에 인라인 필드(`col__display`)** — 원본 컬럼 불변 + 필드 추가만. 그리드는 같은 행에서 원본·표시 둘 다 읽고 표시 우선·없으면 원본 폴백.

### 실측으로 고정한 사실 (추측 금지 — `_test` DB 스파이크로 증명, 폐기)

0042 의 "FindOperator 객체리터럴 수용 확인"·동적 leftJoin 검증과 동일 규율로, PART A 실현 핵심을 실 Postgres 로 검증했다(범용 중립 엔티티 주문→거래처, 5케이스 통과 후 스파이크 폐기 — 영구 코드 0):

- **getRawAndEntities 가 가상 컬럼을 싣는다** — `addSelect` 한 비-엔티티 컬럼이 raw 에 entity 와 동일 순서로 실려 인라인 병합 가능. 미매칭은 null 폴백. (`getMany` 는 가상 컬럼을 버리므로 참조 쿼리만 `getRawAndEntities` 분기.)
- **단일 leftJoin count 정확** — `ref_value_field` 가 참조측 unique 면 행 증식 0, getCount+페이지네이션 정확. unique 제약이 증식을 원천 차단. **고정: ref_value_field = 참조측 unique 전제.** (배열은 서브쿼리라 count 영향 0.)
- **::jsonb 캐스팅 가드** — invalid/null/빈 JSON 이 섞여도 `CASE WHEN col ~ '^\s*\[' THEN col::jsonb ELSE '[]'::jsonb END` 가드로 흡수해 폭발 0. string_agg 표시·EXISTS 검색 무오류. **고정: 배열 SQL 은 이 가드를 통과한다.**

### 死 메타 0
단일/배열 × 표시·검색·정렬 + count 정확·가드·sync 전파 전부 단위+it 로 동작 증명(스펙 §8 매트릭스). 선언만 한 참조 메타 금지 — 테스트가 liveness 증명.

## 기각안

- **배치 lookup(IN 1쿼리 맵·표시 전용)** — N+1 은 막지만 표시명으로 검색·정렬이 불가하고, 단일=JOIN·배열=배치로 가르면 경로가 둘로 쪼개진다(§3.2). 사용자 요구(표시·검색·정렬 전부·단일 경로)와 충돌 → 기각. JOIN 단일 경로 채택.
- **혼합(단일=JOIN, 배열=배치)** — 경로 이원화 + 배열 검색이 SQL 밖으로 새어 일관성 깨짐. 배열도 상관 서브쿼리로 SQL 안에서 풀어 JOIN 정신(한 실행기)에 합류 → 기각.
- **TypeORM 관계/FK 선언** — ARCHITECTURE FK 금지 위배. 메타 주도 값 매칭(leftJoin by name+condition)이 FK 없이 같은 결과 → FK 불필요.
- **refType='Entity' 로 menu_columns ref_type/ref_name 재사용** — value/display 필드가 추가로 필요해 결국 필드가 늘고, 편집기 옵션 소스(OptionSet/CommonCode)와 표시명 해석이 한 어휘에 섞여 의미가 흐려진다. 별도 3컬럼이 자기설명적·충돌 0 → 별도 필드 채택.
- **표시값 사이드카 맵(별도 display 블록)** — items 형상은 보존하나 envelope 가 커지고 클라가 맵 조회를 해야 한다. 인라인 필드 추가가 같은 행에서 원본·표시를 읽게 해 렌더가 단순 → 인라인 채택(기존 필드 불변=비파괴).
- **정적 빌더 참조 헬퍼 포함** — 정적 GRID_SPEC 2종엔 참조 메타가 없어 수요 0(YAGNI). 참조 해석은 동적 경로 전용, 정적 헬퍼는 후속.

## 계약 영향 (§8.3)

- **순수 추가(비파괴)**: entity_columns/menu_columns +3컬럼(nullable·기본 null)·`/data` items 에 `col__display` 인라인 추가(기존 필드 불변)·`queryPage` refs 인자(기본값 빈 배열)·`RefSpec` 신규 export. 기존 호출 무변경.
- **와이어·시드 헬퍼 시그니처·web 공개 컴포넌트·필드타입·메타 HTTP 형상(URL 키·응답 골격) 변경 0**. 참조 미선언 컬럼은 종전과 동일.
- **호환 불가 변경 0** → 마이그레이션 가이드 불필요. 새 메타 컬럼 + 응답 필드가 늘어 **L2 통보 필요**(쿼리 계층 4종 완료 후 1회·발송 완료 2026-06-10).

### L2 통보 메모 초안 (도메인 중립 · 발송 완료 2026-06-10)

> metaframe 엔티티 메타가 컬럼 참조 해석을 지원한다 — 엔티티 컬럼에 참조 대상 엔티티·매칭 컬럼·표시 컬럼을
> 선언하면(`ref_entity`·`ref_value_field`·`ref_display_field`), 목록 조회가 식별자 원본값 대신 표시명을 함께 싣고
> (응답에 `<컬럼>__display` 필드 인라인 추가) 표시명으로 검색·정렬한다. 단일 참조와 JSON 배열 참조 둘 다 지원하며
> (배열은 다값 표시·포함 매칭), 외래키 없이 메타 주도 조인으로 해석한다. **전부 순수 추가라 기존 메타·응답·코드는
> 변경 없이 그대로 동작**한다 — 참조를 선언하지 않은 컬럼은 종전과 동일하고, 응답은 기존 필드를 그대로 두고
> `__display` 필드만 덧붙인다. 소비 서비스는 submodule 포인터를 올린 뒤 컬럼에 참조 메타를 선언해 선택적으로 쓴다.

## 결과

- 식별자 참조 컬럼이 화면에서 사람이 읽는 표시명으로 뜨고, 그 표시명으로 검색·정렬된다 — 단일·배열 모두.
- FK 없이 메타 주도 SQL JOIN 으로 풀려 N+1 0·인젝션 0. 실행기는 여전히 하나, 참조 메타 있는 컬럼에만 조각이 붙는다.
- 집계(0044)와 함께 쿼리 계층의 "모든 쿼리"를 완성한다.

## 로컬 시퀀스

이 repo 추출 후 로컬 ADR 최신은 0042(쿼리 계층 완성) — 이 결정은 그다음 **0043**(참조/조인). 집계는 0044 로 분리.
