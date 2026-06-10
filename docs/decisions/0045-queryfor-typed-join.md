# 0045 — queryFor 타입드 join (단일 join · 칼럼변수 ON)

> 상태: 채택(설계) · 날짜: 2026-06-09 · 관련 스펙: [2026-06-09-queryfor-typed-join](../specs/2026-06-09-queryfor-typed-join.md)
> 선행: 0041(선언적 쿼리 코어)·0042(연산자 16종·AND/OR 트리·타입드 빌더)·0043(참조/조인 표시 인라인)·0044(group-by/집계)

## 맥락

0041~0044 는 단일 테이블 쿼리(검색·정렬·페이징·CRUD)·메타 주도 참조 표시(`col__display`)·group-by 집계를 완성했다. 그러나 백엔드 개발자가 **코드에서 직접 두 정적 엔티티를 join** 해 한쪽 컬럼을 결과에 싣는 타입 안전한 수단은 아직 없다. 0043 의 참조 표시는 메타(entity_columns 3컬럼)가 주도하는 자동 해석이고, 코드 API 에서 임의의 두 엔티티를 칼럼 변수로 묶는 join 은 별개다.

## 결정

**`queryFor` 타입드 빌더에 단일 join 을 순수 추가한다 — ON·where·orderBy·select 를 전부 칼럼 변수로 표현하고, 실행기는 0043 과 동일한 leftJoin/innerJoin + getRawAndEntities 메커니즘으로 푼다. 새 엔진을 흩지 않고 기존 query-runner 한 경로를 확장한다. join HTTP 는 이번에 노출하지 않는다.**

1. **API(단일 join·where 동형)** — `queryFor(repoA, scope).join(repoB, (a,b)=>on(a.fkCol,b.keyCol), { as, type }).where((a,b)=>..).orderBy((a,b)=>..).select((a,b)=>({alias: b.col})).page(p,s)` 또는 `.one()`. join 콜백·where·orderBy 가 모두 양쪽 `Columns<A>`·`Columns<B>` 둘을 받는다.

2. **ON = 칼럼변수 등식** — `on(leftCol, rightCol)` 자유함수 = `leftCol = rightCol`. 복합 ON 은 `and(on(...), on(...))`. 값이 아니라 컬럼=컬럼이라 실행기가 식별자(SAFE_IDENTIFIER)로만 ON SQL 을 조립한다(dev 문자열 0). `on` 은 등식 고정 — 부등식 join 은 YAGNI·범위 밖.

3. **join 종류 = inner·left 둘만** — TypeORM QueryBuilder 네이티브(`innerJoin`/`leftJoin`). right/full outer 는 TypeORM QueryBuilder 미지원이라 범위 밖. 기본값 `'left'`. 분기 사다리가 아니라 메서드 룩업(0043 `REF_KIND` 동형 레지스트리)으로 가른다.

4. **select = 별칭 인라인** — `(a,b)=>Record<별칭,ColumnRef>` 로 결과에 실을 컬럼을 별칭에 매핑 → 응답 행에 인라인(0043 `col__display` 와 동형·getRawAndEntities). select 미지정이면 A 엔티티 행만(B 는 필터/정렬 전용). 별칭 충돌은 호출자가 회피.

5. **where/orderBy = 양쪽 alias** — join 빌더 콜백은 `(Columns<A>, Columns<B>)` 둘을 받는다. 기존 단일 `queryFor`(`.where(c=>..)`·`.orderBy(c=>..)`)는 시그니처 불변(파리티).

6. **결과 타입** — A 엔티티 + select 별칭 인라인(타입드).

7. **실행기 단일 경로 확장** — `repoA.createQueryBuilder(ALIAS)` + `innerJoin`/`leftJoin`(repoB 메타데이터 테이블명·ON=`on()` 등식들의 식별자) + select 별칭 `addSelect` + 기존 `applyWhere`/`applyOrder` 가 양쪽 alias 인지 + `getRawAndEntities` 별칭 인라인 병합. 기존 `queryPage`/`queryAggregate` 경로는 한 줄도 안 건드린다(파리티).

8. **빌더(query-builder.ts 순수 추가)** — `queryFor` 에 `.join()` 추가 → `TypedJoinQuery<A,B>` 반환(별도 인터페이스). `on()` 자유함수 export. 기존 `TypedQuery<T>` 체인·터미널 전부 불변.

9. **범위 = 단일 join(A↔B 하나)만** — 다중 join(체인 3+엔티티)은 단일이 선 뒤의 확장이라 이번 범위 밖(후속).

### 死 메타 0
inner/left·ON 등식·복합 ON·where 양쪽·orderBy 양쪽·select 인라인·결과 타입(타입레벨) 전부 단위(타입레벨 `@ts-expect-error`)+it(실 Postgres·범용 도메인 중립 두 엔티티)로 동작 증명(스펙 §6 매트릭스). **★0041~0044 파리티 it 110 기대값 불변**(join 없는 경로는 기존 결과 그대로). 결과가 달라지면 회귀로 보고·멈춘다.

### 구현 슬라이스
- **s1**: `on()`+`JoinSpec` IR + 실행기 join 경로 + it.
- **s2**: `queryFor.join` 타입드 빌더 + 타입레벨 단위 + 위임 it.

## 기각안

- **부등식 join(ON 에 비교 연산자)** — 범위 폭증·소비 사례 0. ON 등식 고정으로 칼럼=칼럼만 → 식별자 가드만으로 안전. 필요해지면 별도 ADR.
- **right/full outer join** — TypeORM QueryBuilder 가 네이티브로 지원하지 않아 raw SQL 로 떨어진다("문자열 0" 충돌). inner/left 로 충분(대부분의 join 은 left). 범위 밖.
- **다중 join 이번 출시** — 체인 3+엔티티는 타입 전이·별칭 관리가 단일보다 복잡. 단일 join 을 먼저 안정시킨 뒤 후속. YAGNI.
- **별도 `joinFor` 진입점** — 진입점이 둘로 갈린다. `queryFor` 한 진입점에서 `.join` 으로 도달하면 일관성 유지.
- **join HTTP 엔드포인트 이번 출시** — 소비 화면이 0이라 깡통 표면=死 메타. 코드 API/빌더 전용. HTTP+화면은 별도 사이클.

## 계약 영향 (§8.3)

- **순수 추가(비파괴)**: `queryFor(...).join`·`on`·`TypedJoinQuery`·`JoinSpec` 신규 export. 기존 `queryFor` 체인·`queryPage`·`queryAggregate`·빌더 터미널 무변경. `shared→platform` 역의존 0.
- 와이어·시드·web·필드타입·메타 HTTP 형상 변경 0(join HTTP 미노출). 0041~0044 파리티 110 불변.
- **호환 불가 변경 0** → 마이그레이션 가이드 불필요. 새 코드 API 표면이 늘어 **L2 통보 필요**(쿼리 계층 5종 0041~0045 완료 후 1회·발송 완료 2026-06-10).

### L2 통보 메모 초안 (도메인 중립 · 발송 완료 2026-06-10)

> metaframe 쿼리 코드 API 가 두 엔티티 join 을 지원한다 — `queryFor(repoA).join(repoB, (a,b)=>on(a.fk,b.key),
> { type })` 로 ON 등식·where·orderBy·select 를 전부 타입 안전한 컬럼 변수로 표현한다(raw 문자열·테이블명·
> 비교기호 0). join 종류는 inner·left(기본 left), select 별칭은 결과 행에 인라인된다. **전부 순수 추가라
> 기존 쿼리·CRUD·집계·체인은 변경 없이 그대로 동작**한다 — `.join` 을 호출하지 않는 기존 체인의 결과
> 타입·동작은 불변이다. join 은 코드 API/빌더 전용이며 HTTP·화면은 후속에서 함께 출시한다. 단일 join(두
> 엔티티)만 지원하고 다중 join·동적 엔티티 join 은 후속이다. 소비 서비스는 submodule 포인터를 올린 뒤
> 선택적으로 쓴다.

## 결과

- 백엔드 개발자가 raw 문자열·테이블명·비교기호 없이 두 정적 엔티티를 타입 안전하게 join(inner/left·복합 ON·select 인라인)한다.
- join 도 같은 QueryBuilder 실행기·0043 의 getRawAndEntities 인라인 메커니즘으로 수렴 — 새 엔진 0.
- 0041~0044 와 함께 쿼리 계층의 "모든 쿼리"(검색·정렬·페이징·CRUD·참조 표시·집계·join)를 완성한다. 다중 join·join HTTP+화면은 별도 사이클.

## 로컬 시퀀스

이 repo 추출 후 로컬 ADR 시퀀스에서 0044(집계) 다음 **0045**(queryFor 타입드 join) — 쿼리 계층 마무리.
</content>
