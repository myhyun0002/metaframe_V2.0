# 2026-06-09 · 쿼리 계층 마무리 — 참조/조인(표시명 해석·검색·정렬) + group-by/집계

> 관련 결정: [ADR 0043](../decisions/0043-entity-reference-join.md)(참조/조인) · [ADR 0044](../decisions/0044-group-by-aggregate.md)(집계)
> 선행: 0041(선언적 쿼리 코어)·0042(연산자 16종·AND/OR 트리·타입드 빌더)·0037(엔티티 self-hosting)·0033(멀티테넌트 골격)
> 상태: 설계 확정(코드 0) — 구현은 합의 후 `/next` 슬라이스. **PART A(참조/조인) 전부 + PART B(집계) 코어가 이번 사이클**, 집계 HTTP+화면만 별도 사이클(§9).

---

## 1. 목적

0041·0042 가 단일 테이블 위의 "모든 쿼리"(연산자 16종·AND/OR 중첩·복합 정렬·CRUD)를 깔았다. 남은 두 능력을 0041 코어 위에 **순수 추가**해 쿼리 계층을 끝까지 올린다.

- **PART A — 참조/조인**: 컬럼이 식별자(uuid 또는 PK 아닌 unique 키)를 저장해 다른 엔티티를 참조할 때, 화면에 원본 식별자 대신 **표시명**을 띄우고 그 표시명으로 **검색·정렬**한다. 단일 참조와 배열(JSON 문자열 배열) 참조 둘 다.
- **PART B — group-by/집계**: 엔티티 행이 아니라 **집계 행**(그룹키+집계값)을 낸다 — count·sum·avg·min·max + groupBy + having(16연산자 재사용).

둘 다 **새 실행 엔진을 흩지 않는다.** 단일 QueryBuilder 실행기를 *확장*한다. 컬럼명·테이블명·비교기호·조인 ON·집계 함수 문자열은 전부 실행기 내부 + 메타/레지스트리에서만(파라미터 바인딩·SAFE_IDENTIFIER). dev 코드엔 raw 문자열 0.

---

## 2. 범위 (포함 / 제외)

### 포함
- entity_columns 참조 메타 3종(`ref_entity`·`ref_value_field`·`ref_display_field`) 신설 + sync 로 menu_columns 전파(term·0042 동형).
- 단일·배열 참조의 **표시·검색·정렬** 전부 — 메타 주도 SQL JOIN 단일 경로(참조 메타 있는 컬럼에만 조건부 조각).
- `/data` 응답에 표시값 **인라인 필드**(`col__display`) 추가(원본 컬럼 불변).
- 집계 코어: `AggregateSpec` IR + `queryAggregate` 실행기 + 타입드 빌더 staged 집계 체인. **코드 API/빌더 전용**(HTTP 노출 없음).

### 제외 (YAGNI / 별도 사이클)
- **정적 빌더 참조 관계 헬퍼** — 참조 해석은 동적 엔티티(/data) 경로 전용. 정적은 컴파일 타입이 있어 Proxy 강제가 성립하지만 정적 GRID_SPEC 2종(공통코드·엔티티정의)엔 참조 메타가 없어 수요 0 → 후속.
- **집계 HTTP 엔드포인트 + 집계 화면**(group-by 피커·집계 컬럼·피벗 표시) — 화면 UX 설계가 0인 상태에서 엔드포인트만 깔면 깡통 표면=死 메타가 된다. 엔드포인트와 화면을 **동시에 살려 내는 별도 `/design` 사이클**로 분리(§9).
- 마이그레이션(ADR 0034 보류 유지) — entity_columns +3컬럼은 ORM 엔티티 수정 + dev synchronize + 시드 정합으로 흡수(§3.19).

---

## 3. 실측으로 고정한 설계 사실 (추측 금지 — `_test` DB 일회성 스파이크로 증명, 스파이크 폐기)

PART A 의 실현 핵심 3종을 실제 Postgres 에서 검증해 아래를 **고정**한다(검증 안 되면 그 지점에서 멈춤 — 임의 후퇴 금지 규율). 검증 스파이크는 범용 중립 엔티티(주문→거래처)로 5케이스 전부 통과 후 폐기(영구 코드 0).

1. **getRawAndEntities 가 가상 컬럼을 싣는다** — `leftJoin(...)` + `addSelect('p.name', 'partner__display')` 후 `getRawAndEntities()` 의 `raw[i]['partner__display']` 가 `entities[i]` 와 **동일 순서**로 나란히 온다. 따라서 entity dto 에 표시값을 인라인 병합할 수 있다. 미매칭(참조 대상 부재·null 키)은 `null` 폴백. — `getMany()` 는 비-엔티티 가상 컬럼을 버리므로, **참조 메타 있는 쿼리만 `getRawAndEntities` 경로로 분기**한다(없으면 기존 `getMany` — 85 파리티 보존).
2. **단일 leftJoin 의 count 정확성** — `ref_value_field` 가 참조측 unique 면 `leftJoin` 이 본 테이블 행을 증식시키지 않아 `getCount()` + `skip/take` 가 정확하다. unique 제약이 중복 삽입을 막아 증식이 원천 불가 = 전제의 근거. **스펙 고정: `ref_value_field` = 참조측 unique 전제.** (배열은 상관 서브쿼리라 JOIN 아님 → count 영향 0.)
3. **JSON 배열 ::jsonb 캐스팅 가드** — 행 중 하나라도 invalid/null/빈 JSON 이면 `e.col::jsonb` 가 쿼리 전체를 깨뜨린다(런타임 폭발). 가드 `CASE WHEN col ~ '^\s*\[' THEN col::jsonb ELSE '[]'::jsonb END` 로 흡수하면 invalid 가 빈 배열로 떨어져 `string_agg` 표시·`EXISTS` 검색이 무오류로 돈다. **스펙 고정: 배열 참조 SQL 은 이 가드를 통과한다.**

TypeORM 0.3.x QueryBuilder 능력(context7 확인): `leftJoin/leftJoinAndSelect` 가 선언 relation 없이 임의 엔티티/테이블명+alias+조건을 받고, `addSelect`/`where`/`andWhere` 가 raw SQL 조각 + `setParameter` 를 받는다. → 단일=join, 배열=상관 서브쿼리 모두 QueryBuilder 한 위에서 표현 가능(SQL 프래그먼트 이원화 없이 메타 주도 조립).

---

## 4. PART A — 참조/조인

### 4.1 메타 형상 (entity_columns 순수 추가)

`entity_columns` 에 nullable 3컬럼 신설 — 셋 다 null 이면 참조 아님:

| 컬럼 | 타입 | 의미(운영) |
|------|------|-----------|
| `ref_entity` | varchar null | 참조 대상 엔티티명(dynamic-entity 레지스트리 name). 비면 참조 아님 |
| `ref_value_field` | varchar null | 참조측 매칭 컬럼(PK 아닐 수 있는 **unique** 키). 이 컬럼 = 본 컬럼 값으로 조인 |
| `ref_display_field` | varchar null | 참조측 표시 컬럼. 화면에 띄울 사람이 읽는 값 |

- 배열 참조 여부는 별도 플래그 없이 본 컬럼 `col_type` 으로 판별 — **JSON 배열 타입 = `col_type` 값 `'array'`**(PG `text` 저장·값은 JSON 문자열 배열 `["v1","v2"]`·§3-3 `::jsonb` 가드 전제). 판별 술어 `isArrayColType` 는 dynamic-schema 한 곳에 둔다(분기 흩지 않음). `ColType` 유니온 순수 추가(기존 6종·ENTITY_FIELD_TYPE 시드 불변=비파괴) — 빌더 드롭다운 노출·web 표시/편집 필드타입은 별도 web 슬라이스(§4.6, 지금 노출 시 핸들러 0=死메타라 보류). 단일/배열은 같은 3컬럼으로 선언하고 실행기가 col_type 으로 갈래를 고른다(§4.3).
- menu_columns 의 기존 `ref_type`/`ref_name`(OptionSet/CommonCode 옵션 바인딩)과 **의미 충돌 0** — 그건 편집기 옵션 소스, 이건 표시명 해석. 별도 필드라 어휘가 안 겹친다.

### 4.2 sync 전파 (term·0042 동형)

`composeSyncScreen`(screen-sync.ts)이 entity_columns→menu_columns 전파 시 참조 3컬럼을 SyncColumnSpec 에 실어 menu_columns 의 대응 컬럼으로 옮긴다. menu_columns 에도 동일 3컬럼(`ref_entity`·`ref_value_field`·`ref_display_field`)을 신설해 받는다. 재동기화 멱등(기존 화면은 새 컬럼만 추가 — 빌더 편집 우선) 그대로.

### 4.3 해석 — 단일 실행기, 메타 주도 조건부 조각

shared 는 entity_columns 를 모른다(경계). 호출자(동적 store)가 메타에서 **범용 `RefSpec[]`** 을 조립해 실행기에 주입한다:

```
RefSpec = {
  column: string          // 본 테이블 컬럼명
  kind: 'single' | 'array'
  refTable: string        // 참조 엔티티의 실 테이블명(SAFE_IDENTIFIER)
  valueField: string      // 참조측 매칭 컬럼
  displayField: string    // 참조측 표시 컬럼
  displayAlias: string     // 'col__display'
}
```

`queryPage(repo, spec, scope, refs?)` 로 시그니처 확장(기본값 `refs=[]`). `refs` 가 비면 **기존 getMany 경로 그대로**(85 파리티 보존). 비지 않으면:

- **단일**(`kind:'single'`): `leftJoin(refTable, alias, 'alias.valueField = e.column AND alias.domain_id = :dom')` + `addSelect('alias.displayField', displayAlias)`. 본 쿼리는 `getRawAndEntities()` 로 실행해 raw 의 displayAlias 를 entity 에 인라인 병합.
- **배열**(`kind:'array'` — 본 컬럼 `col_type='array'`): 상관 스칼라 서브쿼리를 `addSelect` —
  `(SELECT string_agg(p.displayField, ', ' ORDER BY p.displayField) FROM refTable p WHERE p.domain_id = :dom AND p.valueField = ANY(SELECT jsonb_array_elements_text(GUARD(e.column))))` (GUARD = §3-3 캐스팅 가드).
- 테이블·컬럼·alias·ON·집계함수는 전부 RefSpec(메타) + SAFE_IDENTIFIER, 값(`:dom`)만 바인딩 → 인젝션 0.
- ref.kind 로 조각을 고르는 **데이터 주도 분기 1개**(경로 둘로 쪼갬 아님 — 실행기는 하나, 참조 메타 있는 컬럼에만 조건부로 붙는다).

### 4.4 표시명 검색·정렬

`spec.where`/`spec.orderBy` 의 `field` 가 RefSpec 컬럼이면 실행기가 표시 표현식으로 치환:
- **단일**: 검색 `alias.displayField ILIKE :q`, 정렬 `alias.displayField`.
- **배열**: 검색 `EXISTS (SELECT 1 FROM refTable p WHERE p.domain_id=:dom AND p.valueField = ANY(SELECT jsonb_array_elements_text(GUARD(e.column))) AND p.displayField ILIKE :q)`. 정렬 기준 = `string_agg` 표시문자열(addSelect alias).
- 동적 그리드는 `deriveGridSpec`(entity_columns 파생)이 ref 컬럼을 검색 가능·정렬 가능으로 표시하고, `gridRawToSpec` 이 URL 키를 그 컬럼의 Condition/Sort 로 만든다. 실행기가 RefSpec 과 대조해 위 표현식으로 치환.

### 4.5 폴백·캐시
- 참조 대상 부재/삭제(미매칭) → `col__display = null`. 클라가 원본값을 표시(원본 컬럼은 응답에 그대로 있음).
- 별도 캐시 없음 — SQL JOIN/서브쿼리로 매 쿼리 해석, N+1 0.

### 4.6 와이어 (계약)
- `/data/:entity` 응답 items 에 `col__display` 인라인 추가. **기존 필드 전부 불변 + 필드 추가만** = 순수 추가·비파괴. 참조는 기존 그리드 경로에 자동 반영(URL 키 규약 무변경).
- 그리드 렌더는 같은 행에서 원본(col)·표시(col__display)를 둘 다 읽는다. web 컴포넌트는 표시 우선·없으면 원본 폴백(web 슬라이스는 PART A 구현 시 별도 — 이 스펙은 백엔드 계약까지).

---

## 5. PART B — group-by/집계

### 5.1 AggregateSpec (별도 IR — 결과 모델이 엔티티 행과 다름)

```
AggregateFn = 'count' | 'sum' | 'avg' | 'min' | 'max'
AggregateItem<T> = { fn: AggregateFn; field?: keyof T & string; as: string }  // count 는 field 생략(=count(*))
AggregateSpec<T> = {
  where?: Condition<T>[] | WhereNode<T>   // 0042 재사용
  groupBy: (keyof T & string)[]            // 그룹 키
  aggregates: AggregateItem<T>[]
  having?: HavingNode                       // 집계 별칭에 대한 조건(아래)
  orderBy?: { ref: string; dir: 'asc'|'desc' }[]  // 그룹키 또는 집계 별칭 기준
}
AggregateRow = Record<string, unknown>      // { 그룹키..., 집계별칭... } — 엔티티 행 아님
```

`queryAggregate(repo, aggSpec, scope): Promise<AggregateRow[]>` 신설(query-runner). `.groupBy/.addGroupBy` + `.addSelect(집계함수, 별칭)` + `.having(...)` + scope 는 where 처럼 최상위 andWhere 병합. `getRawMany()` 반환(집계 행은 엔티티가 아님).

### 5.2 having — 연산자 레지스트리 단일 출처

having 은 집계식 조건(`HAVING SUM(amount) > :v`)이라 FindOperator 객체리터럴(컬럼명 기반)이 안 맞는다. **operators 레지스트리의 한 엔트리가 두 렌더를 갖는 형태**로 확장:

```
연산자 토큰 → { findOperator: (v)=>FindOperator,  havingSql: (lhs, paramName)=>string }
// 예: gt → { findOperator: MoreThan,  havingSql: (lhs,p)=>`${lhs} > :${p}` }
```

- 의미(비교)는 토큰 한 곳에 단일 정의(중복 정의 0). having SQL 단편도 별칭(집계 alias)=SAFE_IDENTIFIER·값=바인딩. raw 비교기호는 레지스트리 내부에만, dev 코드엔 0.
- `HavingNode` = 집계 별칭 대상 Condition 트리(WhereNode 동형 — 16연산자·and/or 재사용, leaf 의 field 가 집계 별칭).

### 5.3 타입드 빌더 — staged 타입(런타임 아님·타입 레벨)

`.groupBy()` 호출이 **반환 인터페이스를 진화**시킨다 — 그 후 터미널은 엔티티 행이 아니라 집계 행을 낸다:

```
queryFor(repo, scope)          // TypedQuery<T> — .where/.orderBy/.page/.one/CRUD (엔티티 행, 0042 그대로·85 파리티)
  .where(...)
  .groupBy(c => [c.region])    // → AggregateBuilder<T> (별도 인터페이스)
  .agg(a => [a.count('n'), a.sum('amount','total')])
  .having(h => h.total.gt(100))
  .rows()                       // Promise<AggregateRow[]>
```

- `.groupBy` 안 한 기존 체인의 터미널 타입은 **불변**(`GridPage<T>`/`T` — 85 파리티). 집계 진입은 `.groupBy` 이후 별도 `AggregateBuilder<T>` 인터페이스로만 도달 — 타입 레벨에서 결과 모델 전이를 보장(`@ts-expect-error` 로 잘못된 혼용을 단위 테스트가 고정).
- 동적 엔티티 집계는 컴파일 타입이 없어 빌더 대신 `AggregateSpec`(문자열 키) IR 직접 — 트리·실행기·having 레지스트리는 공유.

### 5.4 HTTP — 미노출 (이번 사이클)
집계는 URL 키 규약(빈 `?key=`=스킵)과 안 맞고, 그리드 소비(group-by 피커 화면)가 아직 없다. 엔드포인트만 깔면 깡통 표면=死 메타 → **코드 API/빌더 전용**. 집계 HTTP+화면은 §9 별도 사이클에서 동시 출시.

---

## 6. 모듈 구조 (헥사고날·경계)

- `shared/query` 확장: `query-spec.ts`(RefSpec·AggregateSpec·AggregateItem·HavingNode 타입 추가)·`operators.ts`(엔트리에 havingSql 렌더 추가)·`query-runner.ts`(queryPage refs 인자·queryAggregate 신설)·`query-builder.ts`(AggregateBuilder staged 체인). 전부 순수 추가.
- shared 는 RefSpec/AggregateSpec(범용 구조)만 알고 entity_columns/menu_columns 를 모른다 — **shared→platform 역의존 0**(호출자가 메타→RefSpec 조립 주입).
- DB 접근은 out-어댑터(동적 store) 한 곳 — store.findPage 가 entry.columns 에서 RefSpec[] 조립 후 queryPage 에 주입. generic-data.service 는 시그니처 무변경(store 가 흡수).
- 새 케이스(연산자·집계 함수)는 분기 추가가 아니라 레지스트리 한 줄(§3.2).

---

## 7. 데이터 / 스키마
- entity_columns +3컬럼·menu_columns +3컬럼(ORM 엔티티 수정). 마이그레이션 없음(멱등 시드+synchronize, §3.19). `_test` DB 는 test:it 가 자동 동기화.
- 기존 행 영향 0(nullable·기본 null) — 참조 미선언 컬럼은 종전과 동일.

---

## 8. 성공 기준 — 死 메타 0 기능×테스트 매트릭스

선언만 한 메타·연산 금지. 아래 전부 단위+it(`_test` DB)로 동작 증명. **★0041·0042 파리티 it 85개 기대값 불변**(참조·집계는 추가 경로 — 참조 메타/집계 없는 쿼리는 기존 결과 그대로). 결과가 달라지면 회귀로 보고·멈춤.

| 기능 | 검증 |
|------|------|
| 단일 참조 표시 | it: leftJoin+getRawAndEntities, `col__display` 인라인·미매칭 null 폴백 |
| 단일 참조 검색 | it: `alias.display ILIKE` URL키→결과 |
| 단일 참조 정렬 | it: `alias.display` asc/desc |
| 단일 count 정확 | it: leftJoin(unique)+getCount = 본행수, 페이지네이션 정확 |
| 배열 참조 표시 | it: string_agg 다값 콤마, 가드로 invalid/null 흡수 |
| 배열 참조 검색 | it: EXISTS 배열 포함 매칭 |
| 배열 참조 정렬 | it: string_agg 표시문자열 기준 |
| ::jsonb 가드 | it: invalid('not-json')·null·빈 섞인 행 무오류 |
| sync 전파 | it: entity_columns 참조 3컬럼→menu_columns, 재동기화 멱등 |
| 집계 5함수 | it: count/sum/avg/min/max 그룹별 값 |
| groupBy | it: 단일·복합 그룹키 |
| having | it: 집계 별칭 16연산자(gt/between 등)·and/or |
| 집계 정렬 | it: 그룹키·집계별칭 기준 |
| 빌더 staged 타입 | 단위(타입레벨): `.groupBy` 후 집계행 반환·미혼용 `@ts-expect-error` |
| 파리티 | it: 기존 85 기대값 불변(참조/집계 없는 경로) |

## 9. 리스크 / 다음 단계
- **배열 정렬 의미 모호** — 다값이라 정렬 기준이 본질적으로 임의(string_agg 표시문자열로 고정). 화면에서 정렬 UX 가 혼동되면 후속 조정.
- **집계 HTTP+화면 = 별도 사이클(분리 확정)** — group-by 피커·집계 컬럼·피벗 표시 화면 UX 설계 + 전용 엔드포인트를 동시에 살려 낸다. 이번엔 코어(스펙·실행기·빌더)만.
- **정적 빌더 참조 헬퍼** — 수요 생기면 후속.
- L2 통보는 쿼리 계층 4종(0041·0042·0043·0044) 완료 후 1회(사용자 방침). ADR 에 도메인 중립 메모 초안만, 발송 보류.

## 10. 구현 슬라이스 순서 (합의 후 `/next`)
1. **메타+sync** — entity_columns/menu_columns +3컬럼, composeSyncScreen 전파, sync 멱등 it.
2. **단일 참조** — RefSpec, queryPage refs 인자·getRawAndEntities 분기, deriveGridSpec/gridRawToSpec ref 인지, 표시·검색·정렬 it. 파리티 it 85 게이트.
3. **배열 참조** — 캐스팅 가드·string_agg·EXISTS, 표시·검색·정렬 it.
4. **집계 코어** — AggregateSpec·queryAggregate·operators havingSql 확장, 5함수·groupBy·having it.
5. **타입드 빌더 집계 체인** — AggregateBuilder staged 타입, 타입레벨 단위 + 위임 it.
6. 완료 게이트 6종 + 데모 스모크(참조 표시·검색·정렬 — 사용자).
