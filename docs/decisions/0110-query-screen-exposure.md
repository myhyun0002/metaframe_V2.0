# 0110 — 쿼리 화면 노출 (등록 쿼리 → 표준 그리드 읽기 화면)

> 상태: 채택(설계) · 날짜: 2026-06-21 · 관련 스펙: [2026-06-21-query-screen-exposure](../specs/2026-06-21-query-screen-exposure.md)
> 선행: 0041(선언적 쿼리 코어)·0042(연산자 16종·AND/OR 트리·타입드 빌더)·0043(참조/조인 표시 인라인 `col__display`)·0045(queryFor 타입드 단일 join)·0046(다중/동적 join)·0109(@Schedulable 화이트리스트 보안 모델)

## 맥락

쿼리 계층(0041~0046)은 **이미 구현 완료**다 — 실측 확인:
- `queryFor(repoA).join(repoB, (a,b)=>on(a.fk,b.key), {as,type})` 타입드 join 빌더 = 구현(`packages/backend/src/shared/query/query-builder.ts:344-489`).
- `queryJoinPage(repoA, JoinSpec|JoinSpec[], spec, scope)` 실행기 = 구현(`query-runner.ts:656-693` — 다중 join·SAFE_IDENTIFIER 가드·스코프 격리·getRawAndEntities 별칭 인라인).
- 동적 엔티티 join `DynamicEntityStore.findPageJoined` = 구현(`typeorm-dynamic-entity-store.ts:234`·포트 out:80).
- ADR 0045/0046 헤더는 "채택(설계)"로 남아있으나 코드는 그 후(2026-06-09~10) 들어왔다.

그러나 0045 가 명시적으로 미뤘다(§45 기각안):
> "join HTTP 엔드포인트 이번 출시 — 소비 화면이 0이라 깡통 표면=死 메타. 코드 API/빌더 전용. HTTP+화면은 별도 사이클."

따라서 **백엔드 타입드 join 결과를 HTTP·화면으로 내보내는 길이 없다**. 백엔드 개발자가 두 엔티티를 join 한 결과를 표준 그리드 화면으로 보여주려면 지금은 커스텀 컨트롤러·커스텀 화면을 손으로 짜야 한다 — 프레임워크 정체성(코드 0·메타 insert)에 어긋난다. 이 ADR 이 그 노출 층이다.

## 결정

**등록된 타입드 쿼리(join 포함)를 `GET /query/:name` 으로 노출하고, 표준 그리드 화면이 `menu.resourceUrl=/query/:name` 으로 그대로 렌더한다 — 새 엔진 0·새 커스텀 화면 0. "조인 결과 화면 하나 추가"가 코드가 아니라 (소비측) 쿼리 등록 1개 + menu/menu_columns 메타 insert 가 된다. 쿼리 구조(조인·ON·select)는 코드 등록 고정(화이트리스트=SQLi/RCE 경계·0109 @Schedulable 동형), 사용자 입력은 검색·정렬·페이징 파라미터만(0042 연산자 레지스트리 통과).**

### K1 — 쿼리 정의 위치: 코드 레지스트리(구조) + 기존 menu 메타(컬럼 표시)

쿼리 정의를 둘로 가른다:

1. **쿼리 *구조*(조인·ON·select·필터/정렬 가능 컬럼) = 코드 등록 레지스트리.** 소비 서비스가 `queryFor(repoA).join(repoB, ...)` 타입드 빌더로 쿼리를 정의해 이름으로 등록한다. 등록 단위 = `ExposedQuery` 디스크립터:
   - `name` — `/query/:name` 노출 키(SAFE_IDENTIFIER).
   - `factory(scope) → TypedJoinQuery` — 0045 빌더로 만든 join 쿼리(테넌트 스코프 주입).
   - `columns` — 노출 컬럼 디스크립터 배열: `{ key(=select 별칭), alias, field, filterable?, sortable?, ops? }`. 검색·정렬 어댑터가 이 맵으로 GridQuery 를 alias 한정 `JoinQuerySpec` 으로 변환한다(분기 0·데이터 주도).
   - 등록형 — `@Schedulable` 와 동형. **등록 안 된 name 은 404**(화이트리스트 = SQLi/RCE 경계). dev 문자열 SQL 0(전부 타입드 빌더·SAFE_IDENTIFIER).

2. **쿼리 *컬럼 표현*(라벨·필드타입·검색/정렬 위젯) = 기존 menu/menu_columns 메타 재사용.** 표준 그리드는 menu_columns 에서 컬럼(라벨·필드타입·검색가능·정렬가능)을 읽어 렌더한다. 쿼리 화면도 메뉴를 통해 노출되므로 그 메뉴의 menu_columns 가 select 별칭(=디스크립터 `key`)에 매핑된다 — entity 화면과 같은 패턴. **새 메타 테이블 0**.

**`queries` 메타 테이블 신설은 기각**한다(§기각안): 타입드 빌더의 강점은 컴파일 타임 타입 안전인데, 조인 구조를 DB 문자열로 옮기면 그 강점을 잃고 SQLi 표면이 열린다. 동적 join(`findPageJoined`)은 이미 문자열 IR 경로가 있으나 그것도 entity→table 해석을 코드(레지스트리)가 한다. 구조는 코드, 표시는 menu 메타가 정답이다(§3.5 단일 출처).

> jobs(0109)와의 차이: jobs 는 실 테이블이라 메타 adopt(`seedAdoptEntity`)로 `/data/jobs` 에 얹었다. 쿼리는 실 테이블이 아니라 조인 뷰라 adopt 불가 — 그래서 `/data` 가 아니라 신규 `/query/:name`, 화면은 순수 menu/menu_columns 메타.

### K2 — HTTP 노출: `GET /query/:name` (읽기 전용)

- 신규 컨트롤러 `GET /query/:name?<검색·정렬·페이징>`. 레지스트리에서 name 으로 `ExposedQuery` 조회(미등록 404·행동 가능 안내).
- raw 쿼리스트링 → `GridQuery`(0019/grid-query 형상) → 디스크립터 `columns` 로 alias 한정 `JoinQuerySpec`(where/orderBy) 변환 → `factory(scope)` 빌더에 얹어 `queryJoinPage` 실행 → `GridPage<Record>` 반환.
- **응답 형상은 `/data/:entity` 와 동형**(`{ items, total }`) — web 표준 그리드가 차이 없이 소비.
- 읽기 전용(쓰기 없음 — 조인 결과 화면은 read). CRUD 가 필요하면 단일 엔티티 `/data/:entity` 를 쓴다.
- 검색·정렬을 join 결과 위에 얹기 = 0042 연산자 레지스트리 + SAFE_IDENTIFIER 재사용(분기 0). 디스크립터에 선언된 별칭만 필터·정렬 허용(임의 컬럼 차단).

### K3 — 화면 바인딩: 표준 그리드 그대로 (커스텀 0)

- menu 행: `template='grid'`, `resource_url='/query/:name'`.
- menu_columns: 별칭(=디스크립터 `key`) → 라벨(term)·필드타입·검색/정렬 메타.
- 표준 `grid-screen.tsx` 가 그대로 렌더 — **신규 커스텀 화면 0**.
- ref-display(`col__display`·0043/0106) 인라인은 join `select` 가 이미 별칭으로 싣고, web 표시 폴백 로직(표시명 우선·원본 폴백·ADR 0049)을 그대로 재사용.

### K4 — 슬라이스 경계: 엔진 제외, 순수 노출 층만

0045/0046 엔진은 이미 구현돼 있으므로 **이번 묶음은 엔진 구현을 포함하지 않는다 — 순수 노출 층**. 게이트(it)로 판정되는 최대 단위로 묶는다:

- **s1 — 백엔드 노출 층 전체**: `ExposedQuery` 레지스트리(등록형·화이트리스트)·노출 컬럼 디스크립터·GridQuery→JoinQuerySpec 어댑터(검색·정렬·페이징·0042 재사용)·`GET /query/:name` 컨트롤러+application use-case(미등록 404)·헥사고날 배선. it(실 Postgres·중립 두 엔티티 join: 검색·정렬·페이징·미등록 거부·임의 컬럼 정렬 거부·테넌트 스코프 격리).
- **s2 — 화면 바인딩 + 데모 시드**: menu(`template='grid'`·`resource_url=/query/:name`)+menu_columns(별칭 매핑) 시드·데모 등록 쿼리 1건(도메인 중립 두 엔티티 join)·표준 그리드 렌더 경로 검증.
- **s3 — 데모 시각 검증**(사용자·§5.2): `/query` 화면 그리드 렌더·검색·정렬·페이징·ref-display 라벨.

### K5 — 보안·경계

- 사용자 입력 = 검색·정렬·페이징 파라미터만. 전부 0042 연산자 레지스트리를 통과해 파라미터 바인딩(인젝션 0).
- 쿼리 구조(조인·ON·select) = 코드 등록 고정. 미등록 name = 404(화이트리스트 = 0109 @Schedulable 동형 RCE 경계).
- dev 문자열 SQL 0 — 전부 타입드 빌더·SAFE_IDENTIFIER. 정렬·검색 컬럼도 디스크립터 선언 별칭만 허용.

### K6 — L1/L2 경계

- 쿼리 정의는 **도메인 중립 등록 표면** — 소비 서비스(L2)가 자기 엔티티 join 을 `registerExposedQuery` 로 등록한다(확장 지점 §8.2). L1 코드·이름·예시에 도메인 색 0(데모 등록은 sample_* 중립).
- L1 은 노출 메커니즘(레지스트리·HTTP·어댑터)만 소유하고 구체 쿼리는 0건 — 소비측이 채운다.

## 死 메타 0

검색·정렬·페이징이 join 결과 위에서 실제로 작동해야 하고(설정만 있고 안 먹힘 금지), menu_columns 의 라벨·필드타입이 실제로 그리드에 반영돼야 하며, 미등록 name 이 실제로 404 를 내야 한다. it(s1)로 못박고 데모 시각(s3)으로 최종 확인한다.

## 기각안

- **`queries` 메타 테이블(DB 문자열 쿼리)** — 타입드 빌더 컴파일 타입안전 상실 + SQLi 표면 확대. 구조는 코드 레지스트리, 표시는 menu 메타가 단일 출처(§3.5).
- **`/data/:entity` 에 쿼리 얹기(adopt)** — 쿼리는 실 테이블이 아니라 조인 뷰라 adopt 불가. 신규 `/query/:name` 이 의미상 정확하고 컨트롤러도 분리(읽기 전용).
- **쓰기(CRUD) 노출** — 조인 결과는 read. 쓰기는 단일 엔티티 `/data/:entity`. YAGNI.
- **서브쿼리 래핑(`FROM (join) AS q`)으로 평면 grid-query 재사용** — 기존 `queryJoinPage` 는 `createQueryBuilder(ALIAS)` 기반이라 래핑은 추가 엔진 작업. 디스크립터 별칭→(alias,field) 매핑 어댑터가 기존 실행기를 그대로 재사용해 더 단순(엔진 0). s1 스파이크가 어댑터 경로 성립을 실측 고정한다.
- **집계(group-by) HTTP 노출 동시 출시** — 별도 사이클(0044 집계도 HTTP 미노출). 이번은 join 노출에 집중. 필요해지면 같은 레지스트리 패턴으로 후속.

## 계약 영향 (§8.3)

- **전부 순수 추가(additive·비파괴)**:
  - 새 HTTP 표면 `GET /query/:name`(신규 라우트·기존 라우트 무변경).
  - 새 등록 표면 `registerExposedQuery`/`ExposedQuery` 디스크립터(신규 export·소비측이 opt-in 으로 등록·등록 0이면 화이트리스트 빔).
  - menu `resource_url` 값이 `/query/:name` 을 가리킴 = **기존 메타 타입**(menus·menu_columns 스키마 변경 0).
- **기존 시드 헬퍼 5종·exports 맵·web 공개 컴포넌트·필드타입 레지스트리·`/data` HTTP 형상 전부 불변.** `shared→platform` 역의존 0.
- **호환 불가 변경 0** → 마이그레이션 가이드 불필요. 새 표면(HTTP·등록 API)이 늘어 **L2 통보 필요**(쿼리 노출 출시 후 1회·발송은 사용자 지시 후).

### L2 통보 메모 초안 (도메인 중립 · 발송 사용자 지시 후)

> metaframe 이 등록한 타입드 쿼리(join 포함)를 표준 그리드 읽기 화면으로 노출한다 — 소비 서비스가
> `registerExposedQuery({ name, factory: (scope)=>queryFor(repoA).join(repoB, ...), columns })` 로 쿼리를
> 등록하면 `GET /query/:name` 이 검색·정렬·페이징을 얹어 그리드 행을 반환한다. 화면은 menu 행
> (`template='grid'`·`resource_url='/query/:name'`)+menu_columns(별칭→라벨·필드타입) 메타만 insert 하면
> 표준 그리드가 그대로 렌더한다(커스텀 컨트롤러·커스텀 화면 0). 쿼리 *구조*(조인·select)는 코드 등록 고정,
> 사용자 입력은 검색·정렬·페이징 파라미터만(등록 안 된 쿼리·디스크립터 밖 컬럼은 거부). 전부 순수 추가라
> 기존 쿼리·CRUD·`/data` 화면은 변경 없이 그대로 동작한다.

## 결과

- 백엔드 개발자가 두 엔티티를 join 한 결과를 커스텀 코드 없이 표준 그리드 화면으로 노출한다 — 쿼리 등록 1개 + 메타 insert.
- 0045/0046 이 미룬 "join HTTP+화면" 갭을 닫는다. 같은 query-runner 실행기·grid-query 검색/정렬/페이징·0042 연산자 레지스트리로 수렴(새 엔진 0).
- 화이트리스트(코드 등록) + 연산자 레지스트리(파라미터 바인딩)로 SQLi/RCE 경계를 0109 잡 화이트리스트와 동형으로 유지한다.

## 구현 노트 (s1 — 백엔드 노출 층, 2026-06-21)

- **모듈**: 신규 `platform/query-exposure/`(dynamic-entity 영역 형제). 헥사고날 — `domain/model/exposed-query.ts`(ExposedQuery·ExposedColumn·RunnableJoinQuery 순수 형상 + `exposedRawToJoinSpec` 순수 변환), `exposed-query-registry.ts`(ActionRegistry 동형 순수 클래스·NestJS 의존 0), `application/run-exposed-query.service.ts`(레지스트리 조회→테넌트 스코프 factory→변환→`pageWith` 위임), `adapter/in/web/query.controller.ts`(GET /query/:name·미등록 404), `adapter/query-exposure.module.ts`(PlatformModule 의 TENANT_CONTEXT 공유·ExposedQueryRegistry export).
- **변환은 grid-to-spec(0042) 재사용**: ExposedColumn 의 `key` 를 URL 키=GridSpec field 로 두고 `gridRawToSpec` 로 평면 QuerySpec(값 변환·연산자 화이트리스트·page clamp 전부 재사용)을 푼 뒤, 각 조건/정렬의 key 를 디스크립터 `(alias, field)` 로 되돌려 alias 한정 `JoinWhereNode`/`JoinSort` 로 옮긴다(분기 0·중복 0). 디스크립터 밖 검색 키는 grid-to-spec 가 버리고, 밖 정렬 키는 기본 정렬로 떨어진다(임의 컬럼 차단).
- **실행기 재사용 — 어댑터 경로 성립(리스크 해소)**: 빌더(`queryFor(...).join(...).select(...)`)에 새 터미널 `pageWith(spec: JoinQuerySpec)` 1개를 additive 로 더했다(누적 select·join·scope 에 외부가 준 where/정렬/페이징을 얹어 기존 `queryJoinPage` 에 위임). 서브쿼리 래핑 불요 — §기각안의 단순 경로가 성립함을 it 가 실측 고정.
- **factory 반환 = `RunnableJoinQuery`(구조적 `pageWith` 최소 표면)**: 이종 레지스트리가 구체 `TypedJoinQuery<Entity, Inlined>` 를 받으려면 공통 상한이 필요하다(클래스 인스턴스는 인덱스 시그니처가 없어 `Record` 와 직접 호환 안 됨) — 행 타입을 `object` 로 두고 서비스가 경계에서 `{items,total}` 로 좁힌다.
- **registerExposedQuery = `ExposedQueryRegistry.register`**(ActionRegistry 선례 동형) — 소비측이 모듈을 import 해 레지스트리를 주입받아 부팅 시 등록한다. 스코프 = `{ domain_id }`(본 테이블 where + 각 join ON 병합 → 같은 테넌트만·격리 it 증명).
- **검증(s1)**: 단위 8(변환 매트릭스)·it 10(join 페이지·검색[본/조인/숫자]·정렬[조인 desc]·페이징·미등록 404·디스크립터 밖 검색/정렬 거부·테넌트 격리). 전체 test:it 291·test 310·depcruise·dist green.

## 로컬 시퀀스

쿼리 계열 0041~0046 의 노출 층 — 0109(잡 스케줄러) 다음 **0110**. 구현은 /next s1 부터.
