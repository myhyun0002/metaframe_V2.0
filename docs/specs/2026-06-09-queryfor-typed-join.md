# 2026-06-09 · queryFor 타입드 join (단일 join·칼럼변수 ON)

> 관련 ADR: [0045](../decisions/0045-queryfor-typed-join.md) · 선행: 0041(쿼리 코어)·0042(연산자 16종·타입드 빌더)·0043(참조/조인 표시 인라인)·0044(집계)

## 1. 목적

`queryFor` 타입드 빌더가 **두 정적 엔티티를 칼럼 변수로 join** 하게 한다. raw 문자열·비교기호·테이블명·컬럼명을 dev 코드에 한 글자도 쓰지 않고, ON 조건·where·orderBy·select 를 전부 타입 안전한 컬럼 변수로 표현한다. 0043 이 메타 주도 참조 표시(`col__display` 인라인)를 풀었다면, 이건 백엔드 개발자가 **코드에서 직접** 두 엔티티를 묶어 한쪽의 컬럼을 결과에 싣는 수단이다.

실현성은 0043(leftJoin + getRawAndEntities 표시 인라인) 선례로 이미 입증됐다 — 같은 메커니즘에 innerJoin 추가 + 제네릭 빌더일 뿐이라 재검증이 필요 없다.

## 2. 범위

**포함**: 단일 join(A↔B 하나)·ON 등식(칼럼=칼럼, 복합 ON=`and`)·join 종류 inner/left(기본 left)·select 별칭 인라인·where/orderBy 양쪽 alias·결과 타입(A 엔티티 + select 별칭).

**제외**(YAGNI·범위 밖): 다중 join(체인 3+엔티티 — 단일이 선 뒤 후속)·부등식 join(ON 은 등식 고정)·right/full outer join(TypeORM QueryBuilder 미지원)·동적 엔티티 join(컴파일 타입 없음 — 후속)·join HTTP 노출(소비 화면 0 = 死 메타).

## 3. 설계 (확정)

### 3.1 API — 단일 join·where 동형

```ts
queryFor(repoA, scope)
  .join(repoB, (a, b) => on(a.fkCol, b.keyCol), { as: 'b', type: 'left' })  // type 'left'(기본)|'inner'
  .where((a, b) => and(a.status.eq('active'), b.region.ilike('%KR%')))       // 콜백이 양쪽 Columns 둘 받음
  .orderBy((a, b) => b.name.asc())
  .select((a, b) => ({ custName: b.name, custRegion: b.region }))            // B(또는 A) 컬럼→별칭, 결과 인라인
  .page(1, 20)                                                              // 또는 .one()
```

### 3.2 ON — 칼럼변수 등식

`on(leftCol, rightCol)` 자유함수 = 두 컬럼의 등식(`leftCol = rightCol`). 복합 ON 은 `and(on(...), on(...))`. 값이 아니라 **컬럼=컬럼**이라 실행기가 식별자로만 ON SQL 을 조립한다(SAFE_IDENTIFIER·dev 문자열 0). `on` 은 등식 고정 — 부등식 join 은 YAGNI·범위 밖.

### 3.3 join 종류

`'inner'`·`'left'` 둘만(TypeORM QueryBuilder 네이티브 `innerJoin`/`leftJoin`). right/full outer 는 TypeORM QueryBuilder 미지원이라 범위 밖(필요 시 별도 — 이번 안 함). 기본값 `'left'`.

### 3.4 select — 별칭 인라인

`(a, b) => Record<별칭, ColumnRef>` 로 결과에 실을 컬럼을 별칭에 매핑 → 응답 행에 그 별칭들 인라인(0043 `col__display` 와 **동형 메커니즘**·getRawAndEntities). select 미지정이면 A 엔티티 행만(B 는 필터/정렬 전용). 별칭 충돌은 호출자가 별칭으로 회피.

### 3.5 where / orderBy — 양쪽 alias

join 빌더에선 콜백이 `(Columns<A>, Columns<B>)` 둘을 받는다. 기존 단일 `queryFor`(`.where(c=>..)`·`.orderBy(c=>..)`)는 시그니처 불변(파리티).

### 3.6 결과 타입

A 엔티티 + select 별칭 인라인(타입드). select 가 `{ custName: b.name, custRegion: b.region }` 이면 결과 행은 `A & { custName: ...; custRegion: ... }`.

## 4. 모듈 구조 (헥사고날·경계)

- **빌더(`query-builder.ts` 순수 추가)**: `queryFor` 에 `.join()` 추가 → `TypedJoinQuery<A,B>` 반환(별도 인터페이스). `on()` 자유함수 export. 기존 `TypedQuery<T>` 체인·터미널 전부 불변. 양쪽 Columns 접근자는 기존 `makeColumns<A>()`·`makeColumns<B>()` 재사용.
- **IR(`query-spec.ts` 순수 추가)**: `on()` 이 만드는 `JoinSpec`(또는 `JoinOn` 등식 + join 메타) — 0043 `RefSpec` 류 범용 형태. 테이블명은 빌더가 repoB 메타데이터에서 뽑아 IR 에 싣는다.
- **실행기(`query-runner.ts` 단일 경로 확장)**: join 페이지 경로 — `repoA.createQueryBuilder(ALIAS)` + `innerJoin`/`leftJoin`(repoB 메타데이터 테이블명·ON=`on()` 들의 식별자 등식) + select 별칭 `addSelect` + 기존 `applyWhere`/`applyOrder` 가 양쪽 alias 를 인지 + `getRawAndEntities` 로 별칭 인라인 병합. 기존 `queryPage`/`queryAggregate` 경로는 **한 줄도 안 건드린다**(파리티).

> 데이터 주도: join 종류(inner/left)는 분기 사다리가 아니라 TypeORM 메서드 룩업(레지스트리)으로 가른다(§3.2 — 0043 `REF_KIND` 와 동형).

## 5. 메타 / 계약 (§8.3)

- **순수 추가(비파괴)**: `queryFor(...).join`·`on`·`TypedJoinQuery` 신규 export. 기존 체인 불변(=파리티). `shared→platform` 역의존 0(실행기는 repo 메타데이터만 읽고 platform 을 모른다).
- 와이어·시드·web·필드타입·메타 HTTP 형상 변경 0(join HTTP 미노출).
- 호환 불가 변경 0 → 마이그레이션 가이드 불필요. 새 코드 API 표면이 늘어 **L2 통보 필요** — 쿼리 계층 전체(0041~0045) 완료 후 1회. ADR 0045 에 도메인 중립 메모 초안만 두고 발송 보류.

## 6. 성공 기준 — 死 메타 0 기능×테스트 매트릭스

선언만 한 join 옵션 금지. 아래 전부 단위(타입레벨 `@ts-expect-error`)+it(`_test` DB·**범용 도메인 중립 두 엔티티**)로 동작 증명. **★0041~0044 파리티 it 110 기대값 불변**(join 없는 경로는 기존 결과 그대로).

| 기능 | 검증 |
|------|------|
| inner join | it: 매칭 없는 A 행 제외 |
| left join | it: 매칭 없는 A 행 유지·select 별칭 null |
| ON 등식 | it: 단일 `on(a.fk, b.key)` 결과 정확 |
| 복합 ON | it: `and(on(...), on(...))` 양 조건 충족 행만 |
| where 양쪽 | it: A 조건 + B 조건(ILIKE) 결합 결과 |
| orderBy 양쪽 | it: B 컬럼 asc/desc 정렬 |
| select 인라인 | it: B 컬럼이 응답 행 별칭에 실림(getRawAndEntities) |
| 결과 타입(타입드) | 단위(타입레벨): select 별칭이 결과 타입에 나타남·없는 컬럼 `@ts-expect-error` |
| 파리티 | it: 기존 110 기대값 불변(join 없는 경로) |

## 7. 구현 슬라이스 순서

- **s1**: `on()` + `JoinSpec` IR(query-spec) + 실행기 join 경로(query-runner) + it(범용 중립 두 엔티티·inner/left·ON 등식·복합 ON·where 양쪽·orderBy 양쪽·select 인라인). 파리티 110 게이트.
- **s2**: `queryFor.join` 타입드 빌더(query-builder) + 타입레벨 단위(`@ts-expect-error` — 결과 타입·없는 컬럼) + 위임 it. 파리티 110 게이트.

## 8. 리스크 / 다음 단계

- TypeORM 0.3.x `innerJoin`/`leftJoin` raw ON 조각 + `getRawAndEntities` 수용은 0043 에서 이미 실측·고정(leftJoin+addSelect 가상컬럼 raw 병합). innerJoin 은 같은 API 표면이라 재검증 불필요.
- **다음**: 단일 join 안정 후 다중 join(체인)·동적 엔티티 join·join HTTP+화면(별도 사이클)을 후속으로. 쿼리 계층 5종(0041~0045) 완료 후 L2 1회 통보.
</content>
</invoke>
