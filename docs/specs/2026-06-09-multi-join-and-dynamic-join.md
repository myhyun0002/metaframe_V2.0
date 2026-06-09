# 2026-06-09 — 다중 join 체인 + 동적 엔티티 join

> 관련 ADR: [0046](../decisions/0046-multi-join-and-dynamic-join.md) · 선행: [0045](../decisions/0045-queryfor-typed-join.md)(단일 join)·0043(참조 표시 인라인)·0041·0042(쿼리 코어·빌더)

## 1. 목적

단일 join(0045) 위에 두 능력을 **순수 추가**한다.

- **(A) 다중 join 체인** — `queryFor(repoA).join(repoB,..).join(repoC,..)` 누적 체인. where/orderBy/select 콜백이 누적된 **모든 alias 컬럼**을 받는다. 가변 제네릭 TS 타입(누적 alias 튜플)으로 N개 엔티티를 타입 안전하게 묶는다.
- **(B) 동적 엔티티 join** — 동적 엔티티 store 에 두(또는 그 이상) 동적 엔티티를 묶는 코드 API `findPageJoined`. 0043 의 RefSpec/leftJoin 메커니즘·0045 의 `queryJoinPage` 를 재사용한다. HTTP·화면 미노출(코드 API 전용).

둘 다 raw 문자열·테이블명·비교기호가 dev 코드에 없다(식별자 가드+바인딩). join HTTP·화면은 범위 밖(후속).

## 2. 범위

### 포함
- `JoinOn` leaf 에 `leftAlias?`/`rightAlias?` 옵션 추가(미지정=기존 동작=파리티) — 체인 후속 join 이 임의의 prior alias 를 ON 좌·우변에 둘 수 있게.
- `queryJoinPage(repoA, JoinSpec | JoinSpec[], spec, scope)` — join 배열 확장(단일=배열 길이 1·파리티). 다중 left/inner 혼합, 모든 join 의 select 를 평탄 병합, where/orderBy 는 누적 alias 인지(기존 그대로).
- 빌더 `TypedJoinQuery` 를 가변 튜플 `<E extends readonly ObjectLiteral[], Inlined>` 로 전환 — `.join()` 이 `<readonly [...E, N]>` 로 엔티티를 누적, where/orderBy/select/on 콜백이 `(...cols: AliasColsTuple<E>)` 를 받는다. 2엔티티 `(a,b)=>` 호출은 spread 로 그대로 성립(파리티).
- `on()` 자유함수가 alias 를 함께 실어 보낸다(`leftAlias`/`rightAlias`) — 단일 join 에선 기존과 동일 SQL, 체인에선 임의 alias 등식 가능.
- 동적 store `findPageJoined(entityName, DynamicJoinSpec | DynamicJoinSpec[], spec)` — entity 명을 등록 레지스트리로 실 테이블명으로 풀어 `queryJoinPage` 에 위임. 테넌트 스코프 자체 주입.
- 死메타0: 타입레벨(`@ts-expect-error`) + it(범용 도메인 중립 엔티티) 매트릭스.

### 제외 (死메타 방지·YAGNI)
- join HTTP 엔드포인트·web 화면(소비 화면 0 → 깡통 표면=死메타). 후속 사이클.
- 부등식 ON·right/full outer(0045 그대로 — 범위 밖).
- 동적 join 의 빌더형 타입 안전 API(동적은 컴파일 타입 0 — 문자열 IR 직접 구성). 정적만 타입드 빌더.
- 집계+join 조합(별도).

## 3. 모듈/도메인 모델

- **shared/query** (L1 공유 인프라): `query-spec.ts`(IR)·`query-runner.ts`(실행기)·`query-builder.ts`(정적 타입드 빌더). 전부 도메인 무지(엔티티 메타를 모름) — 호출자가 메타→범용 IR 로 조립해 주입한다.
- **platform/dynamic-entity** (out-어댑터·포트): `DynamicEntityStore` 포트에 `findPageJoined` 추가, TypeORM 구현이 entity→table 해석 후 `queryJoinPage` 위임. `shared→platform` 역의존 0(store 가 shared 를 import, 반대 아님).

## 4. 포트와 어댑터

### 4.1 IR (query-spec.ts) — 순수 추가
```
JoinOn (leaf) = { leftField; rightField; leftAlias?; rightAlias? } | { and: JoinOn[] }
  // leftAlias/rightAlias 미지정 → 실행기가 left=ALIAS('e'), right=해당 join 의 as 로 기본(기존 동작=파리티)
```
`JoinSpec`·`JoinQuerySpec`·`JoinSelectItem`·`AliasCondition`·`JoinWhereNode`·`JoinSort` 형상 불변.

### 4.2 실행기 (query-runner.ts)
- `queryJoinPage(repoA, join: JoinSpec | JoinSpec[], spec, scope)` — `join` 을 배열로 정규화. 각 join 마다 `qb[JOIN_METHOD[type]](table, as, onSql, params)` (onSql = `renderJoinOn` + 그 join alias 의 스코프 등식, 파라미터 prefix 는 join 인덱스로 격리). 모든 join 의 `select` 평탄 병합해 `addSelect`. `applyJoinWhere`/`applyJoinOrder` 는 그대로(누적 alias 인지). `getRawAndEntities` 로 별칭 인라인.
- `renderJoinOn(on, joinAlias)` — leaf 좌변 `${on.leftAlias ?? ALIAS}.${leftField}`, 우변 `${on.rightAlias ?? joinAlias}.${rightField}`. alias 미지정이면 기존과 글자 단위 동일(파리티). 복합(`and`)은 괄호 결합.
- **파리티**: 단일 JoinSpec(배열 아님·alias 없는 IR) → 길이 1 배열·기존 SQL 동형. 내부 파라미터명만 prefix 가 바뀌나 결과 행/카운트 불변(it 가 결과로 게이트).

### 4.3 빌더 (query-builder.ts) — 가변 튜플
- `AliasColsTuple<E> = { [I in keyof E]: AliasColumns<E[I]> }` — 누적 엔티티 튜플 → alias 컬럼 튜플. 콜백 `(...cols: AliasColsTuple<E>)`.
- `AnyAliasRefOf<E> = { [I in keyof E]: AliasColumns<E[I]>[keyof E[I] & string] }[number]` — select 가 받는 ref 유니온(값 타입 보존 형식 — 스파이크로 확정).
- `TypedJoinQuery<E extends readonly ObjectLiteral[], Inlined = unknown>`:
  - `join<N>(repoN, on:(...cols: AliasColsTuple<readonly [...E,N]>)=>JoinOn, {as,type}): TypedJoinQuery<readonly [...E,N], Inlined>`
  - `where(build:(...cols)=>JoinWhereNode)` · `orderBy(...builders)` · `select<S extends Record<string,AnyAliasRefOf<E>>>(build)→TypedJoinQuery<E, InlineOf<S>>`
  - `page(p,s): Promise<GridPage<HeadOf<E> & Inlined>>` · `one()`
- `queryFor(repoA).join(repoB, on, {as,type})` → `TypedJoinQuery<readonly [A,B]>`. **2엔티티 `(a,b)=>` 호출은 spread 로 그대로 성립** → 0045 의 단일 join 호출·타입레벨 테스트 불변.
- `on(left,right)` 가 `refParts` 로 alias 까지 추출해 `{leftField,rightField,leftAlias,rightAlias}` 반환.

### 4.4 동적 join (포트+어댑터)
```
DynamicJoinSpec = { entity: string; as: string; type: JoinType; on: JoinOn; select: JoinSelectItem[] }
DynamicEntityStore.findPageJoined(entityName, join: DynamicJoinSpec | DynamicJoinSpec[], spec: JoinQuerySpec)
  : Promise<GridPage<Record<string, unknown>>>
```
구현: `repoA = getRepository(entityName)`, 각 `join.entity` 를 `require(entity).def.tableName` 로 해석해 `JoinSpec[]` 조립, `queryJoinPage(repoA, joins, spec, tenantScope(entryA))` 위임. 스코프는 A 최상위 where + 각 join alias 의 ON 에 병합(테넌트 격리) — **join 하는 동적 엔티티들이 domain_id 를 공유한다는 전제**(프레임워크 생성 동적 엔티티는 보유). 미등록 entity 는 `require` 가 행동 가능 에러로 던진다.

## 5. 성공 기준 (테스트)

### 타입레벨 (query-builder.spec.ts — 단위)
- positive: 3엔티티 체인(o,c,p) — join/where/orderBy/select 가 누적 alias 를 받고 select 결과 타입이 별칭 포함으로 진화.
- `@ts-expect-error`: ① 콜백 인자 초과(2튜플에 세 번째 alias 접근) ② ON 좌변 없는 컬럼 ③ where 값 타입 위반 ④ select 값이 ref 아님.
- 0045 단일 join 타입레벨 테스트 불변.

### it (실 Postgres·범용 도메인 중립 엔티티)
- **다중 join**(query-join.int-spec.ts 확장): 3엔티티 체인 — left+inner 혼합·where 세 alias 교집합·orderBy 다중 alias·select 인라인(A+B+C)·미매칭 null·count 무증식·식별자 가드.
- **동적 join**(dynamic-entity.int-spec.ts 확장): 두 동적 엔티티 등록→insert→`findPageJoined`→표시 인라인·where·orderBy·테넌트 격리. `findPageJoined` 가 死메타 아님 증명.
- **★파리티 불변**: 0041~0045 it 110 + 단일 join 11 기대값 그대로(다중·동적 경로가 단일 경로를 안 건드림).

## 6. 死 메타 0
다중 join 의 가변 타입은 타입레벨로, 실제 N-way join SQL 구동은 it 로 증명. 동적 join 은 entity→table 해석·실 join 을 it 로 증명. 설정만 하고 안 도는 표면 0.

## 7. 리스크
- **가변 제네릭 타입 한계**: 스파이크(TS 5.9.3·strict)로 누적 튜플·콜백 spread·select 값타입·negative 4종 전부 성립 확인 완료(GO). 형식: `AliasColsTuple`/`AnyAliasRefOf` 위 §4.3.
- **다중 left join 행 증식**: 각 join 키가 스코프 내 unique 전제(0045 단일 join 과 동일). 체인 many-to-one 이면 증식 0 — it 로 count 검증.
- **동적 join 스코프**: join 대상이 domain_id 미보유면 ON 스코프 등식이 깨질 수 있음 — 프레임워크 동적 엔티티는 보유(전제 명시·it 로 격리 증명).

## 8. 계약 영향 (§8.3)
- 순수 추가 위주: `JoinOn` leaf alias 옵션(additive)·`queryJoinPage` 배열 오버로드(additive)·`DynamicJoinSpec`·`findPageJoined`(포트는 internal — index.ts 미노출).
- `TypedJoinQuery` 타입 인자 arity 변경(`<A,B,Inlined>`→`<E,Inlined>`) — 호출은 추론 경유라 불변, 명시 타입 표기만 영향. **쿼리 계층(0041~0046) L2 통보 미발송 = 라이브 계약 아님**이라 이전 부담 0. ADR 에 명시.
- 와이어·시드·web·필드타입·메타 HTTP 0 변경. `shared→platform` 역의존 0. 파리티 110 불변.
- L2 통보: 쿼리 계층 0041~0046 묶어 1회(발송 보류 — 사용자가 일괄).

## 9. 다음 단계
`/next` 로 구현 — s1(IR alias 옵션 + 실행기 배열 확장 + 다중 join it) → s2(빌더 가변 튜플 + 타입레벨 + 위임 it) → s3(동적 findPageJoined + it). 각 단계 파리티 110 게이트. 이후 join HTTP+화면은 별도 /design 사이클.
