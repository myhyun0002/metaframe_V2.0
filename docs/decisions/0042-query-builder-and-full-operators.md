# 0042 — 쿼리 계층 완성 (연산자 16종·AND/OR 트리·타입드 플루언트 빌더)

> 상태: 채택(설계) · 날짜: 2026-06-09 · 관련 스펙: [2026-06-09-query-builder-and-full-operators](../specs/2026-06-09-query-builder-and-full-operators.md)
> 선행: 0041(선언적 쿼리 코어)·0033(멀티테넌트 골격)·0037(엔티티 self-hosting)

## 맥락

0041 이 명명 연산자 9종·`QuerySpec` 코드 API·SQL 푸시다운 실행기를 깔았다. 그러나 (1) `gt·lt·notLike·notIlike·
notIn·notBetween·isNotNull` 이 없고, (2) `where` 가 **AND 결합 배열**뿐이라 OR·중첩을 표현하지 못하며, (3) 정적
엔티티에서 컬럼을 타입 안전하게 변수로 다루는 표면이 없어 `Condition` 리터럴을 손으로 쓴다. 백엔드 개발자가
컬럼을 변수로 "모든 쿼리"를 raw 문자열·비교기호 없이 표현하려면 이 셋을 0041 코어 위에 얹어야 한다.

## 결정

**0041 코어 위에 세 층을 순수 추가한다 — 새 실행 엔진을 흩지 않고 전부 `QuerySpec`(IR)으로 조립해 실행기 한 곳이 SQL을 만든다.**

1. **연산자 16종** — `operators.ts` 레지스트리에 7종(`gt→MoreThan·lt→LessThan·notLike→Not(Like)·notIlike→Not(ILike)·notIn→Not(In)·notBetween→Not(Between)·isNotNull→Not(IsNull)`)을 더한다. 전부 `FindOperator` — raw 비교기호 0, 분기 대신 맵 한 줄(§3.2). `notLike/notIlike` 는 `like/ilike` 와 동일하게 와일드카드 미부착(호출자 조립).
2. **AND/OR 조건 트리 IR** — `WhereNode<T> = Condition<T> | {and:WhereNode[]} | {or:WhereNode[]}`. `QuerySpec.where` 를 `Condition<T>[] | WhereNode<T>` 로 확장한다. **기존 `Condition[]` 는 암묵 AND 로 그대로 동작**(비파괴) — 0041 소비자·grid-to-spec·HTTP 와이어 무변경.
3. **타입드 플루언트 빌더(정적 전용)** — `queryFor(repo, scope)` + **Proxy** 컬럼 접근자 `c`(런타임 키 캡처) + `and()/or()` 자유함수 + 16 연산자 메서드(값 타입을 컬럼 타입으로 강제) + 복합 정렬 + 동일 진입점 CRUD(`one/insert/update/delete/upsert`, 기존 runner 함수에 위임 — 로직 중복 0).

**실행기는 QueryBuilder 한 경로로 통일한다.** `buildWhere` 를 재귀 트리 변환기로 교체해 모든 WHERE 해석(reads +
update/delete 기준)이 한 경로로 흐른다. TypeORM 0.3.x 의 `QueryBuilder.where/andWhere/orWhere` 가 **FindOperator
객체리터럴**을 받으므로(`.where({col: IsNull()})`), 통일된 실행기 안에서도 **연산자 레지스트리(FindOperator)를 그대로
재사용**한다 — SQL 프래그먼트 이원화·raw 비교기호 0. 컬럼은 엔티티 프로퍼티명 객체리터럴, 중첩은 `Brackets`.

테넌트 스코프(`domain_id`)는 0041 그대로 호출자가 주입하고 실행기가 최상위 andWhere 로 병합한다(실행기는
`TenantContext` 를 모른다 — 경계 보존). `applyGridQuery`(인메모리)는 계산 읽기모델용으로 잔존.

### 死 메타 0
16 연산자·and/or 그룹(중첩)·빈/단일자식 평탄화·복합 정렬·CRUD·값 타입 강제는 단위(타입레벨 포함)+it(`_test` DB)로
동작 경로가 증명돼야 한다(스펙 §8 매트릭스). 선언만 있고 안 쓰이는 연산자·결합자 금지 — 테스트가 liveness 증명.

## 기각안

- **실행기 하이브리드(순수 AND=FindOptions 유지 / OR-트리만 QueryBuilder)** — 두 경로가 결과를 동일하게 내는지
  계속 증명해야 하고(정렬 동률·NULL 순서·대소문자·바인딩 분기), 코드 경로가 둘로 갈린다(§3.2). QueryBuilder 한
  경로로 통일하면 추론할 경로가 하나뿐이고, FindOperator 재사용으로 연산자 정의도 단일하게 유지된다. 대가는
  0041 검증 경로의 전면 재작성 — **파리티 it 72개를 하드 게이트**로 두어 결과 동일을 재증명한다(차이=회귀로 멈춤).
- **컬럼 접근자 명시 생성(컬럼 사전열거)** — 런타임 메타가 필요하고 보일러플레이트가 큰데, Proxy 가 get 트랩으로
  프로퍼티명을 런타임 캡처하면 사전열거 없이 동작하고 타입은 `ColumnRef<T,K>` 로 컴파일타임 강제된다. Proxy 채택.
- **QueryBuilder 안에서 raw 조건 문자열(`"col >= :v"`)** — 컬럼·비교기호를 문자열로 다뤄 인젝션 표면이 넓고
  "문자열 0" 목표와 충돌. FindOperator 객체리터럴이 QueryBuilder 에서도 동작하므로 불필요.
- **`QuerySpec.where` 를 트리 전용으로 교체(`Condition[]` 폐기)** — 0041 소비자·매퍼·와이어를 깨는 호환 파괴.
  유니온 확장(`Condition[] | WhereNode`)으로 기존 호출을 그대로 두는 길이 계약 안정·회귀 0 양쪽에서 우월.
- **7종 신규 연산자의 그리드(URL키) 즉시 노출** — gt/lt/not*/isNotNull 은 URL키 규약과 모호(빈 `?key=`=스킵과
  충돌)하고 수요 없음(YAGNI). 코드 API/빌더에 두되 그리드 노출은 후속(gt/lt 범위 노출 검토).
- **동적 엔티티용 타입드 빌더** — 동적은 컴파일 타입이 없어 Proxy 타입 강제가 성립 안 함. 문자열 키 WhereNode IR
  경로 유지(SAFE_IDENTIFIER 검증) — 트리 IR·실행기는 공유.
- **조인/집계 포함** — 단일 테이블 코어 한정(0041 동일). 별도 설계 슬라이스.

## 계약 영향 (§8.3)

- **순수 추가(비파괴)**: `QueryOp` +7토큰·`WhereNode` 트리·`query-builder.ts`(`queryFor`·`ColumnRef`·`and`/`or`)
  신규 export(`index.ts` 추가). `QuerySpec.where` 유니온 확장(`Condition[]` 유지) = 기존 호출 무변경.
- **와이어·시드·web 컴포넌트·필드타입·메타 타입 변경 0**. `/data`·공통코드·엔티티정의 목록 동작 보존(회귀 0).
- **`applyGridQuery` 불변**(계산 읽기모델용 잔존).
- **호환 불가 변경 0** → 마이그레이션 가이드 불필요. 단 새 공개 표면이 늘어 **L2 통보**가 필요하다 — **통보 완료(2026-06-10·0041~0051 묶음)**.

### L2 통보 메모 (도메인 중립)

> metaframe 쿼리 코드 API 가 확장됐다 — 명명 연산자가 16종으로 늘고(gt·lt·notLike·notIlike·notIn·notBetween·
> isNotNull 추가), `where` 가 AND/OR 중첩 조건 트리를 받으며, 정적 엔티티용 타입드 플루언트 빌더(`queryFor`)가
> 추가됐다. 빌더·트리는 내부적으로 같은 `QuerySpec` 으로 모여 한 실행기가 SQL 을 만든다. **전부 순수 추가라
> 기존 코드는 변경 없이 그대로 동작**한다 — 기존 `Condition[]` 배열은 암묵 AND 로 동일하게 돌고, 목록 HTTP
> 와이어(검색·정렬·페이징 URL키·응답 형상)는 0 변경이다. 실행기를 QueryBuilder 한 경로로 통일했으나 결과는
> 동일하다(파리티 회귀 0). 소비 서비스는 submodule 포인터를 올린 뒤 새 연산자·트리·빌더를 선택적으로 쓸 수 있다.

## 결과

- 백엔드 개발자가 컬럼을 변수로, raw 문자열·비교기호 없이 **모든 쿼리**(16 연산자·AND/OR 중첩·복합 정렬·CRUD)를
  타입 안전하게 표현한다.
- 빌더·트리가 새 엔진을 흩지 않고 `QuerySpec`(IR)으로 수렴 → 실행기 한 곳이 SQL 을 만든다(단일 경로·단일 연산자 정의).
- 새 연산자는 분기 추가가 아니라 레지스트리 한 줄로 는다(§3.2). 조인/집계/표시명 해석의 후속 슬라이스가 이 위에 얹힌다.

## 로컬 시퀀스

이 repo 추출 후 로컬 ADR 시퀀스의 최신은 0041(선언적 쿼리 코어) — 이 결정은 그다음 **0042**다.
