# 0046 — 다중 join 체인 + 동적 엔티티 join

> 상태: 채택(설계) · 날짜: 2026-06-09 · 관련 스펙: [2026-06-09-multi-join-and-dynamic-join](../specs/2026-06-09-multi-join-and-dynamic-join.md)
> 선행: 0045(단일 join)·0043(참조 표시 인라인)·0041·0042(쿼리 코어·타입드 빌더)

## 맥락

0045 가 단일 join(A↔B 하나)을 칼럼 변수로 타입 안전하게 풀었다. 그러나 (1) 3개 이상 엔티티를 한 체인으로 묶는 다중 join, (2) 컴파일 타입이 없는 동적 엔티티끼리의 join 은 아직 없다. 둘 다 0045 의 `queryJoinPage` 실행기와 0043 의 leftJoin/getRawAndEntities 인라인 메커니즘을 재사용해 순수 추가할 수 있다.

핵심 미결 리스크는 **다중 join 의 가변 제네릭 TS 타입이 깔끔히 성립하는가**였다 — 누적 alias 튜플이 콜백 파라미터로 펼쳐지고, 체인이 N개로 누적되며, select 결과 타입 진화·값 타입 강제·잘못된 alias/컬럼 거부가 타입레벨에서 성립해야 한다. 추측 대신 **실측 빌드 스파이크(TS 5.9.3·strict)** 로 먼저 검증했다.

## 결정

**단일 join 위에 (A)다중 join 체인 (B)동적 엔티티 join 을 순수 추가한다. 다중 join 의 가변 제네릭 타입은 스파이크로 성립을 확인했으므로 N개 체인을 구현한다. 둘 다 0045 `queryJoinPage` 한 실행기로 수렴(join 배열 확장)하고, join HTTP·화면은 이번에 노출하지 않는다.**

### 스파이크 결과 (가변 제네릭 가부 — GO)
TS 5.9.3·strict 에서 다음 형식이 전부 성립함을 실측 확인(검증 후 스파이크 폐기·영구 코드 0):
- 누적 튜플 `AliasColsTuple<E> = { [I in keyof E]: AliasColumns<E[I]> }` + `(...cols: AliasColsTuple<E>) => R` spread → 콜백이 o,c,p… 를 각 정확한 타입으로 받는다(contextual typing 성립).
- `.join` 누적 `TypedJoinQuery<readonly [...E, N]>`(가변성 튜플 spread).
- select 결과 진화 `AnyAliasRefOf<E> = { [I in keyof E]: AliasColumns<E[I]>[keyof E[I] & string] }[number]` — **이 형식이 값 타입을 보존한다**. (`AliasColumnRef<E[I], keyof E[I]>` 로 K 를 통째 유니온화하면 값 타입이 `unknown` 으로 무너진다 — 스파이크가 잡아낸 함정.)
- negative 4종 전부 타입 에러: 콜백 인자 초과·ON 좌변 없는 컬럼·where 값 타입 위반·select 비-ref.
- 2엔티티 진입(`queryFor(a).join(b,(o,c)=>..)`)도 같은 가변 경로로 깨끗이 성립 → 0045 단일 join 호출 불변.

> 만약 스파이크가 실패했다면 단일 join 을 유지하고 "다중은 타입 한계로 보류"를 여기 적고 동적 join 만 진행했을 것이다. 성립했으므로 다중 join 을 구현한다.

### 결정 항목

1. **다중 join API** — `queryFor(repoA).join(repoB,(o,c)=>on(o.fk,c.key)).join(repoC,(o,c,p)=>on(c.fk,p.key))...` 누적 체인. where/orderBy/select/on 콜백이 누적된 **모든** alias 컬럼을 받는다. 콜백 순서 = 엔티티 추가 순서.

2. **ON alias 옵션(파리티 보존 확장)** — `JoinOn` leaf 에 `leftAlias?`/`rightAlias?` 를 추가한다. 미지정이면 실행기가 좌변=`ALIAS`('e')·우변=해당 join 의 `as` 로 기본 렌더 → **0045·s1 IR-직접 테스트와 글자 단위 동일(파리티)**. 체인에선 후속 join 의 ON 이 임의의 prior alias(예: `on(c.fk, p.key)`)를 가리킬 수 있게 alias 가 실린다. `on()` 자유함수가 `refParts` 로 alias 까지 추출해 채운다.

3. **실행기 한 경로 = join 배열 확장** — `queryJoinPage(repoA, JoinSpec | JoinSpec[], spec, scope)`. 배열로 정규화 후 각 join 을 `inner/leftJoin`(메서드 룩업 레지스트리)으로 걸고, 모든 join 의 select 를 평탄 병합해 `addSelect`, where/orderBy 는 기존 alias 한정 트리 그대로, `getRawAndEntities` 로 인라인. **단일 = 배열 길이 1** → 기존 SQL 동형(내부 파라미터 prefix 만 join 인덱스로 격리·결과 불변). `queryPage`/`queryAggregate` 무변경.

4. **빌더 가변 튜플** — `TypedJoinQuery<E extends readonly ObjectLiteral[], Inlined>`(0045 의 `<A,B,Inlined>` 를 가변 튜플로 일반화). `.join<N>` 이 `<readonly [...E,N]>` 로 누적. 2엔티티 호출 `(a,b)=>` 는 spread 로 그대로 성립.

5. **동적 엔티티 join** — `DynamicJoinSpec { entity; as; type; on; select }` + `DynamicEntityStore.findPageJoined(entityName, DynamicJoinSpec | DynamicJoinSpec[], spec)`. 구현이 `entity` 명을 등록 레지스트리로 실 테이블명으로 풀어 `JoinSpec[]` 조립 후 `queryJoinPage` 위임. 동적은 컴파일 타입이 없어 문자열 IR 직접 구성(타입드 빌더 비대상). 테넌트 스코프 자체 주입(join 대상이 domain_id 공유 전제 — 프레임워크 동적 엔티티는 보유).

6. **range = 코드 API/빌더 전용** — join HTTP·web 화면 미노출(소비 화면 0 → 깡통 표면=死메타). 후속 사이클.

### 死 메타 0
다중 join 가변 타입은 타입레벨(`@ts-expect-error` 4 negative + 3엔티티 positive), 실제 N-way join SQL 구동은 it(범용 도메인 중립 엔티티). 동적 join 은 entity→table 해석·실 join 을 it 로 증명. **★0041~0045 파리티 it 110 + 단일 join 11 기대값 불변** — 결과가 달라지면 회귀로 보고·멈춘다.

### 구현 슬라이스
- **s1**: `JoinOn` alias 옵션 + `renderJoinOn` 기본값 + `queryJoinPage` 배열 확장 + 다중 join it.
- **s2**: 빌더 `TypedJoinQuery` 가변 튜플 + `on()` alias 적재 + 타입레벨 단위 + 위임 it.
- **s3**: 동적 `findPageJoined` 포트+구현 + it.

## 기각안

- **다중 join 타입 보류(단일 유지)** — 스파이크가 가변 제네릭 성립을 입증해 불필요. 보류했다면 동적 join 만 진행.
- **다중 join 을 별도 실행기로** — `queryJoinPageN` 을 따로 두면 실행기가 둘로 갈린다. 배열 확장으로 한 경로 유지(단일=길이1). 0045 "새 엔진 0" 정신.
- **동적 join 타입드 빌더** — 동적 엔티티는 컴파일 타입이 없어 타입 안전 빌더가 무의미. 문자열 IR 직접 구성이 정직.
- **부등식 ON·right/full outer** — 0045 그대로 범위 밖.
- **join HTTP·화면 이번 출시** — 소비 화면 0 = 깡통 표면(死메타). 후속.

## 계약 영향 (§8.3)

- **순수 추가 위주**: `JoinOn` leaf alias 옵션(additive)·`queryJoinPage` 배열 오버로드(additive)·`DynamicJoinSpec`·`DynamicEntityStore.findPageJoined`(포트는 internal — index.ts 미노출이라 공개 표면 변화 아님).
- **`TypedJoinQuery` 타입 인자 arity 변경**(`<A,B,Inlined>` → `<E extends readonly ObjectLiteral[], Inlined>`): 호출은 `.join()` 추론 경유라 동작·결과 불변, **명시 타입 표기(`TypedJoinQuery<A,B>`)만 영향**. 쿼리 계층(0041~0046)은 **L2 통보 미발송 = 아직 라이브 계약이 아니다** — 이전 부담 0. 단일 join 호출·타입레벨 테스트는 불변(2엔티티가 가변 경로로 그대로 성립).
- 와이어·시드·web·필드타입·메타 HTTP 형상 변경 0. `shared→platform` 역의존 0. 0041~0045 파리티 110 불변.
- **호환 불가 변경 0(라이브 기준)** → 마이그레이션 가이드 불필요. L2 통보는 쿼리 계층 0041~0046 묶어 1회(발송 완료 2026-06-10 — 사용자 일괄).

### L2 통보 메모 초안 (도메인 중립 · 발송 완료 2026-06-10)

> metaframe 쿼리 코드 API 가 다중 join 체인과 동적 엔티티 join 을 지원한다 — `queryFor(repoA).join(repoB,..).join(repoC,..)` 로 N개 엔티티를 타입 안전한 칼럼 변수 ON·where·orderBy·select 로 묶는다(raw 문자열·테이블명·비교기호 0). 동적 엔티티끼리는 store 코드 API `findPageJoined(entityName, joinSpec)` 로 묶는다. **전부 순수 추가라 기존 쿼리·CRUD·집계·단일 join 체인은 변경 없이 그대로 동작**한다. join 은 코드 API/빌더 전용이며 HTTP·화면은 후속에서 함께 출시한다. 소비 서비스는 submodule 포인터를 올린 뒤 선택적으로 쓴다.

## 결과

- 백엔드 개발자가 raw 문자열·테이블명·비교기호 없이 3개 이상 정적 엔티티를 한 타입 안전한 체인으로 join 한다(누적 alias·inner/left 혼합·select 인라인).
- 동적 엔티티끼리도 같은 실행기로 join 한다(메타→테이블 해석·테넌트 격리).
- 단일·다중·정적·동적 join 이 0045 `queryJoinPage` 한 실행기로 수렴 — 새 엔진 0. join HTTP+화면은 별도 사이클.

## 로컬 시퀀스

이 repo 추출 후 로컬 ADR 시퀀스에서 0045(단일 join) 다음 **0046**(다중 join 체인 + 동적 엔티티 join) — 쿼리 계층 join 확장.
