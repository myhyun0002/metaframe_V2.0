# 쿼리 계층 완성 — 연산자 16종·AND/OR 조건 트리·타입드 플루언트 빌더

> 날짜: 2026-06-09 · 상태: 설계(코드 0) · 관련 ADR: [0042](../decisions/0042-query-builder-and-full-operators.md)
> 선행: ADR 0041(선언적 쿼리 코어 — 연산자 9종·QuerySpec·SQL 실행기)·0033(멀티테넌트 골격)·0037(엔티티 self-hosting)

## 1. 목적

0041 코어(명명 연산자 9종·`QuerySpec` 코드 API·SQL 푸시다운 실행기) 위에 세 층을 얹어, 백엔드 개발자(L1·L2)가
컬럼을 변수로 두고 **모든 쿼리**를 raw 문자열·비교기호 없이 표현하게 한다:

1. **연산자 완전 세트(16종)** — 9종에 `gt·lt·notLike·notIlike·notIn·notBetween·isNotNull` 7종을 더한다.
2. **AND/OR 중첩 조건 트리** — `QuerySpec.where` 를 조건 트리로 확장한다(기존 `Condition[]` = 암묵 AND, 비파괴).
3. **타입드 플루언트 빌더(정적 엔티티 전용)** — `queryFor(repo, scope).where(c => …).orderBy(…).page(…)`.

**핵심 원칙**: 빌더·트리는 **새 실행 엔진을 흩지 않는다**. 둘 다 `QuerySpec`(IR)으로 조립해 **실행기 한 곳**이
SQL을 만든다. 컬럼명·비교기호·Brackets 조립은 실행기 내부에만 존재하고(파라미터 바인딩·식별자는 엔티티
프로퍼티명/검증된 메타명), dev 코드에는 0이다. 어떤 사이트든 위에 올리는 L1 인프라 — L2 도메인 어휘 0.

## 2. 배경 — 코드로 확인된 현 상태 (0041 코어, 고정)

| 위치 | 현 형상 |
|------|---------|
| `shared/query/operators.ts` | `FACTORIES: Record<QueryOp, (v)=>FindOperator>` 단일 레지스트리 — 9종(eq·ne·gte·lte·like·ilike·in·between·isNull). `like/ilike` 는 값을 그대로 감싼다(와일드카드 자동부착 없음 — 호출자가 `%v%` 조립). raw 비교기호가 존재하는 유일한 곳. |
| `shared/query/query-spec.ts` | `QueryOp`(9토큰)·`Condition<T>{field:keyof T&string, op, value?}`·`Sort<T>`·`QuerySpec<T>{where?:Condition<T>[], orderBy?, page?, size?}`·`Scope=Record<string,unknown>`. `where` 는 **AND 결합 배열**. |
| `shared/query/query-runner.ts` | `buildWhere`(조건→`FindOptionsWhere`, scope 마지막 병합)·`buildOrder`·`queryPage`(count→clamp→find)·`queryOne`·`insertRows`(save batch)·`updateRows`(update)·`deleteRows`(delete)·`upsertRows`(upsert). 전부 `Repository<T>` 위 — 정적/동적 동일 경로. |
| `shared/query/grid-to-spec.ts` | URL키 화이트리스트(`GridSpec`)→`Condition[]`+`Sort[1]`+page. 텍스트 like→ilike·exact→ilike 무wildcard·숫자/날짜 네이티브. 단일 정렬 와이어 유지. |
| 소비자 3종 | generic-data·list-common-codes·manage-entity-defs 가 그리드 매퍼로 `QuerySpec` 만들어 포트 페이지 메서드(`findPage`/`findGroupsPage`/`findDefsPage`) 호출. |
| TypeORM | 0.3.30. `QueryBuilder.where/andWhere/orWhere` 는 **FindOperator 객체리터럴**을 받는다(`.where({col: IsNull()})` → `IS NULL`). `Brackets` 로 중첩 그룹 조립. → 실행기 통일 시에도 연산자 레지스트리(FindOperator)를 그대로 재사용한다. |

**한계(이번에 채움)**: `gt·lt·notLike·notIlike·notIn·notBetween·isNotNull` 부재. OR·중첩 조건 표현 불가(AND 배열만).
정적 엔티티에서 컬럼을 타입 안전하게 변수로 다루는 표면 부재(`Condition` 리터럴을 손으로 작성).

## 3. 범위

### 포함
- **연산자 7종 추가** → 16종. 전부 TypeORM `FindOperator`(`MoreThan·LessThan·Not(Like)·Not(ILike)·Not(In)·Not(Between)·Not(IsNull)`). raw 비교기호 0.
- **AND/OR 조건 트리 IR** — `WhereNode<T> = Condition<T> | {and:WhereNode[]} | {or:WhereNode[]}`. `QuerySpec.where` 를 `Condition<T>[] | WhereNode<T>` 로 확장(기존 배열 = 암묵 AND, 비파괴).
- **실행기 통일** — `buildWhere` 를 재귀 트리 변환기로 교체. 모든 WHERE 해석(reads + update/delete 기준)이 QueryBuilder 한 경로로 흐른다(연산자 레지스트리 FindOperator 재사용 — SQL 프래그먼트 이원화 0).
- **타입드 플루언트 빌더(정적 전용)** — `queryFor(repo, scope)` 진입점 + Proxy 컬럼 접근자 `c` + `and()/or()` 결합자 + 16 연산자 메서드 + 복합 정렬 + 동일 진입점 CRUD(`one/insert/update/delete/upsert`, 기존 함수 위임).
- **死 메타 0 증명** — 16 연산자·and/or 그룹(중첩)·빈/단일자식 평탄화·복합 정렬·CRUD·값타입 강제가 단위(타입레벨 포함)+it(`_test` DB)로 동작 경로 증명(§8).

### 제외(후속 슬라이스로 명시)
- **그리드(URL키)에 7종 노출** — gt/lt/not*/isNotNull 은 URL키 모델과 모호(빈 `?key=`=스킵과 충돌)하고 수요 없음(YAGNI). 코드 API/빌더 전용. 와이어 0 변경. 후속 그리드 슬라이스에서 gt/lt 범위 노출 검토.
- **복합 정렬의 HTTP 노출** — 코드 API/빌더에만. 그리드는 단일 정렬 와이어 유지.
- **조인(reference 해석)·group-by/집계·표시명 검색/정렬** — 별도 ADR(0041 코어 위). 이번 범위 밖.
- **동적 엔티티용 타입드 빌더** — 동적은 컴파일 타입이 없어 비대상. 문자열 키 WhereNode IR 경로 유지(SAFE_IDENTIFIER 검증).

## 4. 모듈/도메인 모델

전부 **공유 인프라**(`packages/backend/src/shared/query/`) — 0041 과 같은 자리. DB 접근(TypeORM `Repository`)을
다루므로 `shared/persistence` 와 같은 인프라 계층(§3.7 — DB 접근은 인프라/어댑터 한 곳).

| 파일 | 변경 | 책임 |
|------|------|------|
| `operators.ts` | 확장 | `FACTORIES` 에 7종 추가(16종). raw 비교기호의 유일한 곳. |
| `query-spec.ts` | 확장 | `QueryOp` 유니온 +7토큰. `WhereNode<T>` 트리 타입 신설. `QuerySpec.where` 를 `Condition<T>[] | WhereNode<T>` 로. |
| `query-runner.ts` | 교체 | `buildWhere` → 재귀 트리 변환기(QueryBuilder). reads·update/delete 가 한 경로. |
| `query-builder.ts` | **신규** | 타입드 플루언트 빌더 — `queryFor`·`ColumnRef`·`and`/`or`·터미널(page/one/CRUD). 기존 runner 함수에 위임. |
| `grid-to-spec.ts` | 불변 | AND-only `Condition[]` 생성 유지. 와이어 0 변경. |
| `grid-query.ts` | 불변 | `applyGridQuery`(계산 읽기모델용) 잔존. |

### 4.1 연산자 레지스트리 (16종 — 단일 정의)

```
토큰        → FindOperator(TypeORM)          비고
eq          → Equal(v)
ne          → Not(Equal(v))
gt          → MoreThan(v)                    ★신규
gte         → MoreThanOrEqual(v)
lt          → LessThan(v)                    ★신규
lte         → LessThanOrEqual(v)
like        → Like(v)                        값 그대로(와일드카드 미부착)
ilike       → ILike(v)                       값 그대로(무시·와일드카드 미부착)
notLike     → Not(Like(v))                   ★신규 · 값 그대로
notIlike    → Not(ILike(v))                  ★신규 · 값 그대로
in          → In(v[])
notIn       → Not(In(v[]))                   ★신규
between      → Between(lo, hi)               value=[lo,hi]
notBetween  → Not(Between(lo, hi))           ★신규 · value=[lo,hi]
isNull      → IsNull()                       무인자
isNotNull   → Not(IsNull())                  ★신규 · 무인자
```

- 새 연산자는 분기 추가가 아니라 맵에 한 줄(§3.2 데이터 주도). 값은 전부 FindOperator 가 파라미터 바인딩 → 인젝션 표면 0.
- `notLike/notIlike` 는 `like/ilike` 와 동일하게 와일드카드 자동부착 없음 — 부분일치는 호출자(매퍼·빌더 사용자)가 `%v%` 조립(일관성).

### 4.2 조건 트리 IR (형상)

```ts
type QueryOp =
  | 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte'
  | 'like' | 'ilike' | 'notLike' | 'notIlike'
  | 'in' | 'notIn' | 'between' | 'notBetween' | 'isNull' | 'isNotNull';

interface Condition<T> { field: keyof T & string; op: QueryOp; value?: unknown; }   // 불변(0041)

// ★신규 — 조건 트리(중첩 무제한)
type WhereNode<T> = Condition<T> | { and: WhereNode<T>[] } | { or: WhereNode<T>[] };

interface QuerySpec<T> {
  where?: Condition<T>[] | WhereNode<T>;   // ★ Condition[] = 암묵 AND(0041 그대로) · 비파괴
  orderBy?: Sort<T>[];                     // 불변
  page?: number; size?: number;            // 불변
}
```

- **하위호환**: `where: Condition[]` 는 "한 AND 그룹"으로 동일 처리 → 0041 소비자·grid-to-spec·HTTP 와이어 무변경.
- 정적: `field` 는 `keyof T`(컴파일 검증). 동적: `field` 는 검증된 메타 컬럼명(`SAFE_IDENTIFIER`).
- 빈 그룹(`{and:[]}`/`{or:[]}`)·단일 자식 그룹은 변환기가 평탄화(§4.3) — 무효 SQL 방지.

### 4.3 실행기 (통일 — QueryBuilder 한 경로)

`buildWhere` 를 **재귀 트리 변환기**로 교체한다. 모든 WHERE 해석(reads + update/delete 기준)이 한 경로로 흐른다:

| 단계 | 동작 |
|------|------|
| 정규화 | `Condition[]` → `{and: [...conditions]}` 로 승격(암묵 AND). 빈 그룹 드롭, 단일 자식 평탄화. |
| 노드 변환 | leaf `Condition` → 객체리터럴 `{ [field]: toFindOperator(op, value) }`. `{and:[…]}`/`{or:[…]}` → `new Brackets(qb => …)` 로 자식들을 andWhere/orWhere 체인. |
| 스코프 병합 | 트리 표현을 최상위 `qb.where(tree)` 로, 스코프(`{domain_id…}`)는 `qb.andWhere(scope객체리터럴)` 로 — 테넌트 격리(덮어쓰기 방지). |
| 페이지 | `queryPage`: `qb.getCount()` → `lastPage=max(1,ceil(total/size))` → `page` clamp `[1,lastPage]` → `qb.skip((page-1)*size).take(size).getMany()`. **clamp 보존**(0041 §5.2 동일). |
| 단건 | `queryOne`: `qb.getOne()`(id+scope 트리). |
| 정렬 | `buildOrder` 그대로 의미 — `qb.orderBy/addOrderBy`(배열 순서 = 복합 우선순위). |
| 쓰기 | `update/delete`: `qb.update()/delete().where(tree).andWhere(scope).execute()`(트리 가능). `insert/upsert`: WHERE 없음 — `repo.save`/`repo.upsert` 그대로(scope 행 병합). |

- QueryBuilder 안에서도 컬럼은 **엔티티 프로퍼티명 객체리터럴**, 비교는 **FindOperator** — raw 비교기호·컬럼 문자열 0. 연산자 레지스트리 단일 정의 유지.
- 정적 repo·동적 EntitySchema repo 모두 `Repository<T>` → `createQueryBuilder()` 동일 작동.
- 조건이 전무하면(`where` 빈·스코프 빈) `.where` 를 호출하지 않는다(전체 조회 — `WHERE ()` 방지).

### 4.4 타입드 플루언트 빌더 (정적 전용 — 신규 `query-builder.ts`)

```ts
queryFor(repo, scope)
  .where(c => or(c.status.eq('active'), and(c.price.gte(1000), c.price.lt(5000))))
  .orderBy(c => c.price.desc(), c => c.name.asc())
  .page(1, 20);                                   // → Promise<GridPage<T>>

queryFor(repo, scope).where(c => c.id.eq(7)).one();          // → Promise<T|null>
queryFor(repo, scope).insert(rows);                          // → Promise<T[]>
queryFor(repo, scope).where(c => c.id.in(ids)).update(vals); // → Promise<void>
queryFor(repo, scope).where(c => c.id.in(ids)).delete();     // → Promise<void>
queryFor(repo, scope).upsert(rows, c => [c.domainId, c.name]); // → Promise<void>
```

- **`queryFor<T>(repo: Repository<T>, scope: Scope = {})`** → 빌더 객체. `.where`·`.orderBy`·페이지/단건/CRUD 터미널.
- **`c` = Proxy 컬럼 접근자** `{ [K in keyof T]: ColumnRef<T,K> }`. get 트랩이 접근 프로퍼티명을 런타임 키로 캡처해 `ColumnRef` 반환 — 컬럼 사전열거 불필요(결정 2).
- **`ColumnRef<T,K>`** 메서드(16 연산자 + 정렬), **값 타입은 컬럼 타입으로 강제**:
  - 비교: `.eq/.ne/.gt/.gte/.lt/.lte(v: T[K])`
  - 패턴(문자열 컬럼 한정): `.like/.ilike/.notLike/.notIlike(v: string)` — 값 그대로(`%v%` 는 호출자가)
  - 집합: `.in/.notIn(vs: T[K][])`
  - 범위: `.between/.notBetween(range: [T[K], T[K]])`
  - 널: `.isNull()/.isNotNull()` — 무인자
  - 정렬: `.asc()/.desc()` → `Sort<T>`
  - 각 연산자 메서드는 leaf `Condition<T>`(=`WhereNode`)를 반환한다.
- **`and(...nodes)/or(...nodes)`** = export 자유함수 → `{and:[…]}`/`{or:[…]}` 노드 조립. `.where()` 콜백 내부에서 쓰는 것과 동일. 빈/단일 자식은 변환기가 평탄화(§4.3).
- **CRUD = 동일 진입점 + 기존 함수 위임**(결정 4): `.one()`→`queryOne`·`.insert(rows)`→`insertRows`·`.update(vals)`→`updateRows`(누적 where 트리)·`.delete()`→`deleteRows`(트리)·`.upsert(rows, c=>[…])`→`upsertRows`(conflictFn 이 받은 `ColumnRef[]`에서 필드명 추출). 로직 중복 0 — 빌더는 타입드 파사드.
- **정적 전용**: 동적 엔티티는 컴파일 타입이 없어 `c` 비대상. 동적 경로는 문자열 키 `WhereNode` IR 을 직접 구성(SAFE_IDENTIFIER 검증) — 트리 IR·실행기는 공유, Proxy 접근자만 정적 한정.

## 5. 동작 보존 결정 (회귀 0)

- **연산자 노출**: 코드 API/빌더=16종 전부. HTTP 그리드=0041 그대로(`like(→ilike)·eq·gte·lte·in`+`_gte/_lte` 범위). 7종 신규는 그리드 미노출(§3 제외).
- **대소문자**: 그리드 보존 매핑(텍스트 like→ilike·exact→ilike) 불변. 코드 API 엔 구분/무시 변종 모두 존재.
- **페이지 clamp**: `getCount→clamp→슬라이스` — 0041 산식과 동일(초과 page=마지막 페이지, 빈 결과 아님). 프론트 `safePage` 일치.
- **단일 정렬 와이어**: 매퍼는 `orderBy=[1]` 유지. 복합 정렬은 코드 API/빌더에만.
- **날짜·바인딩**: 매퍼의 `Date` 파싱 바인딩 불변(0041 §5.4). QueryBuilder 도 동일 FindOperator 바인딩.
- **와이어 계약 불변**: `GridQuery`/`GridFilter`/`GridPage`·URL키·응답 형상 0 변경. 확장은 새 코드 API 층(순수 추가).

## 6. 포트와 어댑터 · 경계

- 실행기·레지스트리·빌더는 **공유 인프라**(`shared/query`). `TenantContext`(platform 포트) import 0 — 호출자(각 소비자 out-어댑터)가 `scope` 주입. **shared→platform 역의존 0**(depcruise 유지).
- 빌더는 `Repository<T>`+`Scope` 만 받는다 — 모듈 결합 0. 정적/동적 repo 무관.
- 모듈 간 FK 0·조인 0(단일 테이블 코어). depcruise 0위반 유지.

## 7. 메타/계약 (공개 API §8.3 영향)

- **순수 추가(비파괴)**: `QueryOp` +7토큰·`WhereNode` 트리·`query-builder.ts`(`queryFor`·`ColumnRef`·`and`/`or`) 신규 export(`index.ts` 추가). `QuerySpec.where` 는 유니온 확장(`Condition[]` 유지) = 기존 호출 무변경.
- **와이어·시드·web 컴포넌트·필드타입·메타 타입 변경 0**. `/data`·공통코드·엔티티정의 목록 동작 보존(회귀 0).
- **호환 불가 변경 0** → 마이그레이션 가이드 불필요. 단 새 공개 표면이 늘어 **L2 통보**가 필요(ADR 0042 메모, 도메인 중립).

## 8. 성공 기준 — 연산자/그룹 × 테스트 매트릭스 (死 메타 0)

모든 칸이 **실측 통과**해야 "완료"다. 선언만 있고 안 쓰이는 연산자·결합자·CRUD 금지(테스트가 liveness 증명).

| 대상 | 단위(`npm test`) | 통합 it(`_test` DB) |
|------|------------------|---------------------|
| 16 연산자(eq·ne·gt·gte·lt·lte·like·ilike·notLike·notIlike·in·notIn·between·notBetween·isNull·isNotNull) | 각 토큰→`FindOperator` 매핑 형상 | 각 연산자 실 SQL 결과(픽스처 행) |
| AND 그룹(암묵·명시) | `Condition[]`·`{and}` → 동일 변환 형상 | AND 결과 |
| OR 그룹·중첩(AND∘OR∘AND) | 트리→Brackets 변환 형상 | OR·중첩 실 SQL 결과 |
| 빈/단일자식 평탄화 | `{and:[]}`/`{or:[]}`/단일자식 평탄화 산식 | 평탄화 후 정상 SQL(무효 `WHERE ()` 없음) |
| 복합 정렬 | orderBy→order 매핑 | 다중 컬럼 정렬 순서 |
| 페이징 clamp | clamp 산식 | 초과 page→마지막 페이지 |
| 테넌트 스코프 | scope andWhere 병합 형상 | 두 domain_id 격리(타 테넌트 불노출) |
| 빌더 컬럼 접근자(Proxy) | `c.x.op(v)`→`Condition` 캡처·`and/or` 노드 조립 | — |
| 값 타입 강제 | **타입레벨 테스트**(잘못된 값 타입이 컴파일 거부) | — |
| CRUD(one/insert/update/delete/upsert) | 빌더→runner 위임 호출 형상 | batch insert·트리 update/delete·upsert 멱등 |
| 인젝션 방어 | — | 악성 값(`'; DROP …`)이 바인딩돼 0행·무오류 |

**★0041 파리티 it 72개는 하드 게이트** — 실행기를 QueryBuilder 한 경로로 전면 재작성한 뒤에도 기존 그리드/리스트
it(공통코드·동적·entity-defs 페이지·query-runner 매트릭스)이 **기대값 그대로 통과**해야 한다. 결과가 달라지면
기대값 수정이 아니라 **회귀로 보고하고 멈춘다**(이번은 의도된 동작 변경이 아니므로). 빌더→`QuerySpec`→실행 결과는
0041 직접 호출과 동일하다.

완료 게이트(구현 시): build·test·test:it·depcruise·dist 실재·git. (이 스펙 단계는 문서만 — build·depcruise green
유지 + dist 실재.)

## 9. 리스크

- **파리티(최대 리스크)**: `repo.find` → QueryBuilder 전면 전환의 미세 동작 차(정렬 동률·NULL 순서·대소문자·바인딩). QB+객체리터럴은 `repo.find` 가 내부적으로 쓰는 메커니즘이라 의미상 동일 — §8 파리티 it 72개가 하드 게이트로 고정. 차이가 나면 회귀로 멈춘다.
- **타입 강제 복잡도**: `ColumnRef<T,K>` 의 값 타입·문자열 컬럼 한정(like 계열)을 조건/매핑 타입으로 표현 — 과도한 타입 곡예 금지(§3.2). 타입레벨 테스트로 강제 범위를 고정하고, 표현 못 하는 경계는 단순화한다.
- **빈 트리·무조건 조회**: 조건/스코프 전무 시 `.where` 미호출(전체 조회). 평탄화 누락이 무효 SQL 을 내지 않게 단위+it 로 고정.
- **화면 영향**: 와이어 보존이라 화면 변경 0 예상. 구현 후 데모(apps/demo) 그리드 스모크로 재확인(§5.2).

## 10. 다음 단계

`/next` 슬라이스(권장 순서): ① 연산자 7종 추가 + `WhereNode` 트리 IR + 실행기 통일(재귀 변환기) — 단위 + 파리티 it
(하드 게이트) → ② 타입드 빌더(`queryFor`·Proxy `ColumnRef`·`and`/`or`·복합 정렬) + 타입레벨 테스트 → ③ CRUD 진입점
위임 + it 매트릭스 → ④ 데모 스모크. 후속 설계: 조인/표시명 해석·집계(별도 ADR, 이 코어 위).
