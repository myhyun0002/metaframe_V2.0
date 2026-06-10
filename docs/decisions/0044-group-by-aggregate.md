# 0044 — group-by / 집계 (count·sum·avg·min·max · having)

> 상태: 채택(설계) · 날짜: 2026-06-09 · 관련 스펙: [2026-06-09-reference-join-and-aggregate](../specs/2026-06-09-reference-join-and-aggregate.md)
> 선행: 0041(선언적 쿼리 코어)·0042(연산자 16종·AND/OR 트리·타입드 빌더)

## 맥락

0041·0042 는 엔티티 행을 내는 쿼리(검색·정렬·페이징·CRUD)를 완성했다. 그러나 **집계**(그룹별 count·합계·평균·
최소·최대)는 결과 모델이 다르다 — 엔티티 행이 아니라 그룹키+집계값의 집계 행이다. 백엔드 개발자가 raw 문자열·
비교기호 없이 group-by 집계를 표현할 수단이 없다.

## 결정

**별도 `AggregateSpec` IR + `queryAggregate` 실행기 + 타입드 빌더 staged 집계 체인을 0041 코어 위에 순수 추가한다.
집계도 같은 QueryBuilder 실행기 위에서 풀어 새 엔진을 흩지 않는다. HTTP 는 이번에 노출하지 않는다.**

1. **별도 `AggregateSpec`** — `groupBy`(키 배열) + `aggregates`(`{fn,field?,as}` — count 는 field 생략) + `having` + `where`(0042 재사용) + `orderBy`(그룹키/집계별칭). 반환은 `AggregateRow[]`(= `Record<string,unknown>` — 그룹키+집계별칭, 엔티티 행 아님). QuerySpec 에 끼우지 않는다 — 반환 타입이 본질적으로 달라 한 스펙에 섞으면 의미가 흐려진다.

2. **`queryAggregate(repo, aggSpec, scope)`** 실행기 신설 — `.groupBy/.addGroupBy` + `.addSelect(집계함수, 별칭)` + `.having(...)`, scope 는 where 처럼 최상위 andWhere 병합, `getRawMany()` 반환. 집계 함수·별칭은 SAFE_IDENTIFIER, 값은 바인딩.

3. **having = 연산자 레지스트리 단일 출처** — having 은 집계식 조건(`HAVING SUM(amount) > :v`)이라 FindOperator 객체리터럴(컬럼명 기반)이 안 맞는다. operators 레지스트리의 **한 엔트리가 두 렌더를 갖게** 확장한다 — `토큰 → { findOperator, havingSql(lhs, paramName) }`. 비교 의미는 토큰 한 곳에 단일 정의(중복 정의 0), having SQL 단편도 별칭=SAFE_IDENTIFIER·값=바인딩, raw 비교기호는 레지스트리 내부에만(dev 0). `HavingNode` 는 집계 별칭 대상 WhereNode 동형(16연산자·and/or 재사용).

4. **타입드 빌더 staged 타입** — `.groupBy()` 가 반환 인터페이스를 `AggregateBuilder<T>` 로 진화시킨다(타입 레벨). 그 후 `.agg().having().rows()` 는 `AggregateRow[]` 를 낸다. `.groupBy` 안 한 기존 체인의 터미널 타입은 **불변**(`GridPage<T>`/`T` — 0041·0042 파리티 85). 잘못된 혼용은 `@ts-expect-error` 단위 테스트가 고정. 동적 엔티티 집계는 컴파일 타입이 없어 `AggregateSpec`(문자열 키) IR 직접 — 트리·실행기·having 레지스트리 공유.

5. **HTTP 미노출** — 집계는 URL 키 규약(빈 `?key=`=스킵)과 안 맞고, 소비 화면(group-by 피커·집계 컬럼·피벗 표시)이 아직 없다. 엔드포인트만 깔면 깡통 표면=死 메타 → 코드 API/빌더 전용. 집계 HTTP+화면은 별도 `/design` 사이클에서 **동시에 살려 낸다**(분리 확정).

### 死 메타 0
count/sum/avg/min/max·groupBy(단일·복합)·having(집계 별칭 16연산자·and/or)·집계 정렬·빌더 staged 타입(타입 레벨)
전부 단위+it 로 동작 증명(스펙 §8 매트릭스). 선언만 한 집계 함수·결합자 금지.

## 기각안

- **QuerySpec 확장(groupBy/aggregate 필드 추가)** — 반환 타입이 조건부로 갈리고(엔티티 행 vs 집계 행) 스펙 의미가 흐려진다. 별도 AggregateSpec 이 결과 모델을 명확히 분리 → 채택.
- **별도 `aggregateFor` 진입점** — 진입점이 둘로 갈려 일관성이 떨어진다. `queryFor` 한 진입점에서 `.groupBy` staged 전이로 집계에 도달하면 진입점 하나·타입 레벨 안전 양쪽을 얻는다 → queryFor 집계 체인 채택.
- **having 을 raw 문자열로 직접** — 비교기호·집계식을 문자열로 다뤄 "문자열 0" 목표와 충돌. 레지스트리 엔트리가 havingSql 렌더를 함께 갖게 해 의미는 단일 출처·dev 코드엔 raw 0 → 레지스트리 확장 채택.
- **집계 HTTP 엔드포인트 이번 출시** — 소비 화면이 0이라 깡통 표면=死 메타. 엔드포인트+화면 동시 출시(별도 사이클)가 死 메타 0 원칙에 맞음 → 미노출.

## 계약 영향 (§8.3)

- **순수 추가(비파괴)**: `AggregateSpec`·`AggregateItem`·`HavingNode`·`queryAggregate`·`AggregateBuilder` 신규 export. operators 엔트리에 havingSql 렌더 추가(기존 findOperator 렌더 불변). `QuerySpec`·`queryPage`·기존 빌더 체인 무변경.
- **와이어·시드·web·필드타입·메타 HTTP 형상 변경 0**(집계 HTTP 미노출). 0041·0042 파리티 85 불변.
- **호환 불가 변경 0** → 마이그레이션 가이드 불필요. 새 코드 API 표면이 늘어 **L2 통보 필요**(쿼리 계층 4종 완료 후 1회·발송 완료 2026-06-10).

### L2 통보 메모 초안 (도메인 중립 · 발송 완료 2026-06-10)

> metaframe 쿼리 코드 API 가 group-by 집계를 지원한다 — `queryFor(repo).groupBy(...)` 체인 또는 `AggregateSpec`
> 으로 그룹별 count·sum·avg·min·max 와 having 조건(기존 16연산자·AND/OR 재사용)을 표현한다. 반환은 엔티티 행이
> 아니라 그룹키+집계값의 집계 행이다. 타입드 빌더는 `.groupBy` 이후 반환 타입이 집계 행으로 진화한다(타입 레벨).
> **전부 순수 추가라 기존 쿼리·CRUD·체인은 변경 없이 그대로 동작**한다 — `.groupBy` 를 호출하지 않는 기존 체인의
> 결과 타입은 불변이다. 집계는 코드 API/빌더 전용이며 HTTP 엔드포인트·화면은 후속에서 함께 출시한다. 소비
> 서비스는 submodule 포인터를 올린 뒤 선택적으로 쓴다.

## 결과

- 백엔드 개발자가 raw 문자열·비교기호 없이 group-by 집계(5함수·having·집계 정렬)를 타입 안전하게 표현한다.
- 집계도 같은 QueryBuilder 실행기·연산자 레지스트리로 수렴 — 새 엔진 0, 비교 의미 단일 출처.
- 참조/조인(0043)과 함께 쿼리 계층의 "모든 쿼리"를 완성한다. 집계 HTTP+화면은 별도 사이클.

## 로컬 시퀀스

이 repo 추출 후 로컬 ADR 시퀀스에서 0043(참조/조인) 다음 **0044**(집계) — 다른 서브시스템이라 분리한다.
