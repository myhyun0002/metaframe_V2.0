# PROGRESS.md — 작업 로그 (맨 위가 최신)

> 형식: 날짜 · 무엇을 · 검증결과 · 관련 커밋 · 다음 할 일. 새 항목은 항상 맨 위에 추가한다.

---

## 2026-06-09 · 참조/조인 슬라이스2 — 단일 참조 해석(표시·검색·정렬) (/next)

- **무엇을**: 스펙(2026-06-09-reference-join-and-aggregate) §10 슬라이스2 구현. 슬라이스1에서 깐 참조 메타 3컬럼을 동적 `/data` 경로에서 실제 SQL 로 해석한다(순수 추가). **shared/query**: `query-spec.ts` 에 범용 `RefSpec`(column·kind·refTable·valueField·displayField·displayAlias) 타입 추가. `query-runner.ts`: `queryPage` 에 `refs: RefSpec[] = []` 인자 확장 — **refs 비면 기존 getMany 경로 그대로**(파리티 보존), 비면 ref 컬럼마다 `leftJoin(refTable, refN, 'refN.valueField = e.column AND refN.<scope키>=:param')` + `addSelect('refN.displayField', 'col__display')` 후 `getRawAndEntities()` 로 실행해 raw 가상 컬럼을 같은 순서 엔티티에 인라인 병합(미매칭=null 폴백). 참조 컬럼 검색은 `refN.displayField ILIKE :q`(표시명 부분일치), 정렬은 addSelect 표시 별칭 기준(조인 컬럼 직접 정렬은 페이징 distinct 래퍼와 충돌→별칭 정렬로 회피). raw SQL 식별자 경계 가드(`assertSafeIdentifier`)를 runner 에 신설(shared→platform 역의존 금지라 dynamic-schema 의 SAFE_IDENTIFIER 재사용 불가 — SQL 인터폴레이션 지점의 자체 가드, 값은 전부 바인딩). **store(out-어댑터)**: `buildRefSpecs(entry)` 신설 — entity_columns 참조 3컬럼이 다 채워진 단일 컬럼을 RefSpec 으로 조립, ref_entity 를 등록 레지스트리로 실 테이블명으로 푼다(미등록 대상=표시 생략·원본값 폴백). `findPage` 가 주입. **generic-data·포트 시그니처 무변경**(store 가 흡수). deriveGridSpec 무수정 — ref 컬럼은 string colType 이라 이미 검색(ilike)·정렬 화이트리스트에 포함되고 실행기가 표시 표현식으로 치환. **배열 참조는 슬라이스3**(kind 'array' 는 타입에만·store 미생성).
- **검증**: 완료 게이트 전종 green — ① build · ② test 173(불변) · ③ test:it 91(**★0041·0042 파리티 it 85 기대값 불변** + 슬라이스1 sync 86 + 신규 5: query-runner-ref it 4[표시 인라인·미매칭 null·테넌트 격리 조인·표시명 검색 ILIKE·표시명 정렬·unique 조인 count 정확] + dynamic-entity 참조 표시 해석 it 1[store→runner 전 경로: 값≠표시 조인·미매칭 null·원본 컬럼 보존·표시명 검색 — buildRefSpecs 死메타 아님 증명]) · ④ depcruise 0위반(backend 139+demo 58, shared→platform 역의존 0) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: 메타(ref 3컬럼)가 실제 조인·표시·검색·정렬을 구동함을 it 매트릭스로 증명. **화면(web) 미변경** — `/data` items 에 `col__display` 인라인 추가(비파괴)까지가 이번 범위, 표시 우선 렌더는 별도 web 슬라이스(스펙 §4.6).
- **다음 할 일**: 슬라이스3(배열 참조 — col_type JSON 배열 판별·::jsonb 캐스팅 가드·string_agg 표시·EXISTS 검색·표시문자열 정렬, 파리티 85 게이트) → 4(집계 코어 AggregateSpec·queryAggregate·operators havingSql) → 5(타입드 빌더 staged 집계 체인). 쿼리 4종 완료 후 L2 채널에 ADR 0041·0042·0043·0044 1회 통보.

## 2026-06-09 · 참조/조인 슬라이스1 — 참조 메타 + sync 전파 (/next)

- **무엇을**: 스펙(2026-06-09-reference-join-and-aggregate) §10 슬라이스1 구현. entity_columns·menu_columns·menu_detail_columns 에 참조 메타 3컬럼(ref_entity·ref_value_field·ref_display_field) 순수 추가(nullable) — ORM 엔티티 3종 + 도메인(EntityColumnDef·MenuColumn) + 매퍼(EntityDefMapper toColumn/fromNewColumn·menu.mapper columnFields/assignNewColumnFields) + 입력 타입(NewEntityColumnDef·NewMenuColumn) 전 경로. composeSyncScreen 이 비즈니스 컬럼의 참조 3필드를 SyncColumnSpec 으로 옮기고(표준 컬럼은 null), sync-entity-screen 의 createColumn 위임이 menu_columns 로 전파(term·0042 동형). menu_detail_columns 는 columnFields 동형 매퍼를 공유하므로 같은 3컬럼 추가(§3.10 — 빌드가 강제). **死 메타 아님**: web 빌더에 ref 입력 칸은 미생성(이번 범위 아님), 해석(표시·검색·정렬)은 슬라이스2·3에서 소비 — 진행 중. sync 전파 자체는 it 로 동작 증명.
- **검증**: 완료 게이트 전종 green — ① build · ② test 173(screen-sync 참조 전파 단위 +1: 참조 3컬럼 옮김·미선언 null·표준 null) · ③ test:it 86(**★0041·0042 파리티 it 85 기대값 불변** + sync 참조 전파 it +1: menu_columns ref 3컬럼 전파·미선언 null·재동기화 멱등) · ④ depcruise 0위반(backend 138+demo 58) · ⑤ dist 실재. 7개 spec 헬퍼(EntityColumnDef·MenuColumn 리터럴)에 ref 3필드 null 채움(컴파일 정합). **화면(브라우저) 미확인** — web 빌더 칸 미생성이라 이번 슬라이스는 화면 무변경.
- **다음 할 일**: 슬라이스2(단일 참조 — RefSpec·queryPage refs 인자·getRawAndEntities 분기·deriveGridSpec/gridRawToSpec ref 인지·표시·검색·정렬 it, 파리티 it 85 게이트) → 슬라이스3(배열) → 4(집계 코어) → 5(타입드 빌더). 쿼리 4종 완료 후 L2 통보.

## 2026-06-09 · 쿼리 계층 마무리 설계 — 참조/조인 + group-by/집계 (/design — 코드 0)

- **무엇을**: 0041·0042 코어 위에 두 능력을 순수 추가하는 설계 — 스펙(2026-06-09-reference-join-and-aggregate) + ADR 0043(참조/조인)·0044(집계, 분리). **PART A 참조/조인**: entity_columns 참조 3컬럼(ref_entity·ref_value_field·ref_display_field) 신설·sync 로 menu_columns 전파(term·0042 동형). FK 금지 준수 — TypeORM 관계 0, 메타 주도 SQL leftJoin(테이블·컬럼·ON=메타+SAFE_IDENTIFIER·값만 바인딩). shared→platform 역의존 0(호출자가 메타→범용 RefSpec[] 조립해 queryPage 에 주입). 실행기는 여전히 단일 경로 — refs 비면 기존 getMany(85 파리티), 있으면 ref.kind 데이터주도 분기 1개: 단일=leftJoin+addSelect+getRawAndEntities 인라인 병합(`col__display`)·배열=상관 스칼라 서브쿼리(string_agg·EXISTS·::jsonb 가드). 표시·검색(ILIKE)·정렬 전부 SQL. 미매칭=null 폴백(클라 원본값). `/data` items 에 `col__display` 인라인 추가(기존 필드 불변=비파괴). **PART B 집계 코어**: 별도 AggregateSpec(groupBy·count/sum/avg/min/max·having)·queryAggregate 실행기·타입드 빌더 staged 집계 체인(.groupBy 후 AggregateBuilder 로 타입 전이·집계행 반환, 기존 체인 터미널 타입 불변=85 파리티). having=operators 레지스트리 엔트리에 havingSql 렌더 추가(비교 의미 단일 출처·raw 비교기호 레지스트리 내부에만). HTTP 미노출(집계 엔드포인트+화면은 별도 사이클 — 화면 UX 0이라 깡통 표면=死메타 방지). 사용자 합의 갈림길 8: 해석=SQL JOIN 단일경로·단일+배열 둘 다·표시·검색·정렬 전부·메타=별도 3필드·와이어=인라인·집계=별도 AggregateSpec·빌더 staged·집계 HTTP 미노출. **★실측 고정 3종**(추측 금지·`_test` DB 일회성 스파이크 5케이스 통과 후 폐기·영구 코드 0): ① getRawAndEntities 가 addSelect 가상컬럼(`col__display`)을 raw 로 실어 entity 병합 가능(getMany 는 버림→참조 쿼리만 분기) ② 단일 leftJoin(value_field unique 전제) getCount 정확·행증식 0 ③ ::jsonb 가드(`CASE WHEN col ~ '^\s*\[' THEN col::jsonb ELSE '[]'::jsonb END`)로 invalid/null 흡수·string_agg/EXISTS 무오류. TypeORM 0.3.x leftJoin/addSelect raw 조각 수용은 context7 확인. **死메타0**: 단일/배열×표시·검색·정렬+집계 5함수·groupBy·having·빌더 staged(타입레벨)를 단위+it 매트릭스로 증명(스펙 §8)·★0041·0042 파리티 it 85 기대값 불변(참조/집계 없는 경로) 하드 게이트. **계약**: 순수 추가·entity_columns/menu_columns +3컬럼(nullable)·`col__display` 인라인·queryPage refs 인자·신규 export — 와이어/시드/web/필드타입/메타 HTTP 형상 0 변경·호환 불가 0. L2 통보 메모(도메인 중립) ADR 0043·0044 각각 수록·발송 보류(쿼리 4종 완료 후 1회).
- **검증**: 문서만이라 코드 영향 0 — 검증 스파이크는 돌린 뒤 삭제(working tree clean). `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §10 슬라이스 — 1메타+sync→2단일참조→3배열참조→4집계코어→5타입드 빌더, 각 단계 파리티 it 85 게이트) → 완료 게이트 + 데모 스모크(참조 표시·검색·정렬). 이후 집계 HTTP+화면 별도 /design 사이클. 쿼리 4종 완료 후 L2 채널에 ADR 0041·0042·0043·0044 1회 통보.

## 2026-06-09 · 쿼리 계층 완성 구현 — 연산자 16종·AND/OR 트리·타입드 빌더 (/next)

- **무엇을**: 스펙(2026-06-09-query-builder-and-full-operators)·ADR 0042 그대로 구현(재설계 없음). **슬라이스1**: `operators.ts` 에 7종 추가(gt→MoreThan·lt→LessThan·notLike→Not(Like)·notIlike→Not(ILike)·notIn→Not(In)·notBetween→Not(Between)·isNotNull→Not(IsNull)) — 16종·raw 비교기호 0·not* 와일드카드 미부착. `query-spec.ts`: QueryOp +7토큰·`WhereNode<T>=Condition|{and:[]}|{or:[]}` 신설·`QuerySpec.where` 를 `Condition[] | WhereNode` 유니온 확장(Condition[]=암묵 AND 비파괴). `query-runner.ts`: `buildWhere` 를 재귀 트리 변환기(`normalizeWhere`[Condition[]→{and}·빈/단일자식 평탄화] + `nodeToCriteria`[leaf→FindOperator 객체리터럴·and/or→Brackets])로 교체, reads·update·delete 를 **QueryBuilder 한 경로**로 통일(스코프=최상위 andWhere·조건 전무 시 .where 미호출). 소비자 3종은 시그니처 불변이라 무수정. **슬라이스2·3**: `query-builder.ts` 신설 — `queryFor(repo,scope)` + Proxy 컬럼 접근자 c(get 트랩 런타임 키 캡처) + `and()/or()` 자유함수 + ColumnRef 16 연산자 메서드(값 타입=T[K] 강제·like 계열 문자열 컬럼 한정·isNull/isNotNull 무인자) + 복합 orderBy + page/one/insert/update/delete/upsert 터미널(기존 runner 위임·로직 중복 0·upsert 충돌컬럼은 심볼 키로 추출). queryOne 시그니처를 트리 허용으로 확장. index.ts 에 query-builder export 추가(순수 추가). **계약**: 와이어/시드/web/필드타입/메타 0 변경·shared→platform 역의존 0.
- **검증**: 완료 게이트 전종 실측 green — ① build · ② test 172(operators 16종 형상·normalizeWhere 순수 정규화·가짜 QueryBuilder 메커니즘·빌더 위임·**값타입 강제 @ts-expect-error 타입레벨**) · ③ test:it 85(**★0041 파리티 72 기대값 불변** + 신규 13: 7종 연산자·AND/OR·중첩·평탄화·트리 update/delete·같은컬럼 양쪽범위) · ④ depcruise 0위반(backend 138+demo 58) · ⑤ dist 실재 · demo:check(web TS) green. **파리티 회귀 0**: 실행기를 repo.find→QueryBuilder 로 전면 재작성한 뒤에도 기존 통합 it 72개가 결과 그대로(update/delete QueryBuilder+FindOperator 객체리터럴 경로 실 SQL 동작 확인). **死 메타 0**: 스펙 §8 매트릭스 전 칸 실측 통과. **잠재버그 수정 1**: 같은 컬럼 양쪽범위(_gte+_lte)가 과거 last-wins(상한만)였으나 트리 andWhere 체인으로 둘 다 적용 — 기존 it 미핀 경로라 회귀 아님. **화면(브라우저) 미확인** — 데모 그리드 스모크는 사용자 몫. 관련 커밋 a22ea24·d24e7b0.
- **다음 할 일**: 사용자 데모 그리드 재확인(demo:seed→demo:service+demo:web→:4001 검색·정렬·페이징 그대로 — 실행기 재작성이 그리드 경로에 닿음) + L2 채널에 ADR 0042 통보 메모 전달(순수 추가·결과 동일·선택 채택). 이후 후속 슬라이스(조인/reference 해석·group-by 집계·표시명 검색/정렬·그리드 URL키에 gt/lt 범위·복합 정렬 노출 — 별도 ADR, 0041·0042 코어 위) 또는 STATUS §3 다른 후보.

## 2026-06-09 · 쿼리 계층 완성 설계 — 연산자 16종·AND/OR 트리·타입드 빌더 (/design — 코드 0)

- **무엇을**: 0041 코어 위에 세 층을 순수 추가하는 설계 — 스펙(2026-06-09-query-builder-and-full-operators) + ADR 0042. (A) **연산자 16종**: operators.ts 에 7종 추가(gt→MoreThan·lt→LessThan·notLike→Not(Like)·notIlike→Not(ILike)·notIn→Not(In)·notBetween→Not(Between)·isNotNull→Not(IsNull)) — 전부 FindOperator·raw 비교기호 0·not* 와일드카드 미부착. (B) **AND/OR 조건 트리 IR**: `WhereNode<T>=Condition|{and:[]}|{or:[]}`, `QuerySpec.where` 를 `Condition[] | WhereNode` 로 유니온 확장 — 기존 Condition[]=암묵 AND 비파괴(0041 소비자·grid-to-spec·와이어 무변경). (C) **타입드 플루언트 빌더(정적 전용)**: `queryFor(repo,scope)` + Proxy 컬럼 접근자 c(런타임 키 캡처) + and/or 자유함수 + 16 연산자 메서드(값 타입을 컬럼 타입으로 강제) + 복합 정렬 + 동일 진입점 CRUD(기존 runner 함수 위임·로직 중복 0). 사용자 합의 갈림길: **실행기=QueryBuilder 한 경로 통일**(context7로 TypeORM 0.3.x QueryBuilder.where 가 FindOperator 객체리터럴 수용 확인 → 통일해도 연산자 레지스트리 재사용·SQL 프래그먼트 이원화 0)·**Proxy 접근자**·**CRUD 빌더 진입점+위임**·**7종 코드 API 전용(그리드 와이어 보존)**·빈/단일자식 평탄화·중첩 무제한. **계약**: 순수 추가(비파괴) — QuerySpec.where 유니온 확장·신규 export(7토큰·WhereNode·query-builder.ts)·와이어/시드/web/필드타입/메타 0 변경·shared→platform 역의존 0. L2 통보 메모(도메인 중립) ADR 0042 수록. **死 메타 0**: 16 연산자·and/or 그룹(중첩)·평탄화·복합 정렬·CRUD·값타입 강제(타입레벨)가 단위+it 매트릭스로 동작 증명 — 성공 기준 명시. **★0041 파리티 it 72개는 하드 게이트** — 실행기 전면 재작성 후에도 기대값 그대로 통과해야 하며, 결과가 달라지면 기대값 수정이 아니라 회귀로 보고하고 멈춘다(이번은 의도된 동작 변경 아님).
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §10 슬라이스 — 연산자 7종+WhereNode+실행기 통일[파리티 it 게이트] → 타입드 빌더+타입레벨 테스트 → CRUD 위임+it 매트릭스 → 데모 스모크) → 완료 게이트 + 회귀 0 → L2 채널에 ADR 0042 통보. 이후 후속(조인/표시명 해석·집계·그리드 gt/lt 노출 — 별도 ADR).

## 2026-06-09 · 선언적 쿼리 계층 코어 구현 — 명명 연산자·SQL 푸시다운 (/next)

- **무엇을**: 스펙(2026-06-08-declarative-query-core)·ADR 0041 그대로 구현(I-44 소생). **슬라이스1**(shared/query): `operators.ts`=9종 토큰(eq·ne·gte·lte·like·ilike·in·between·isNull)→FindOperator 단일 레지스트리(raw 비교기호 0)·`query-spec.ts`=QueryOp/Condition/Sort/QuerySpec/Scope 코드 API 타입·`query-runner.ts`=SQL 실행기(queryPage[count→clamp→find]·queryOne·insert/update/delete/upsert, 정적/동적 repo 동일 경로, 스코프 마지막 병합으로 테넌트 격리). **슬라이스2**: `grid-to-spec.ts` 매퍼(URL키 화이트리스트→QuerySpec, contains=%v%·exact·number·date 값 변환으로 대소문자/날짜 보존)·`deriveGridSpec`(entity_columns 파생)·정적 GRID_SPEC 2종. generic-data·list-common-codes·manage-entity-defs 를 인메모리 load-all→저장소 SQL 페이지(findPage/findGroupsPage/findDefsPage)로 전환, 컨트롤러는 raw 위임. 인메모리 비교 기계(deriveGridOptions·normalizeFilterValues·comparableValue·store.findAll) 제거(死 코드 0). **슬라이스3**(死 메타 0 매트릭스): query-runner.int-spec 가 9연산자·복합정렬·clamp·테넌트격리·인젝션 방어·CRUD 멱등을 실 SQL 로 전수 증명. **계약**: 와이어(GridQuery/GridFilter/GridPage·URL키·응답) 0 변경·순수 추가·applyGridQuery 잔존·shared→platform 역의존 0(depcruise green). **스펙 1점 보정**: 레지스트리는 like/ilike 에 와일드카드 자동 부착 안 함(매퍼가 %v% 조립) — §4.1(자동 부착)과 §4.4(eq-on-text=ilike 무wildcard)를 동시 만족하는 유일 설계(회귀 0).
- **검증**: 완료 게이트 전종 실측 green — ① build · ② test 155(operators·query-runner·grid-to-spec 신규 + 3소비자 spec 위임 갱신) · ③ test:it 72(common-code/dynamic/entity-def 그리드 파리티 + query-runner 매트릭스 17) · ④ depcruise 0위반(backend 136모듈+demo 58) · ⑤ dist 실재 · demo:check(web TS) green. **파리티 회귀 0**: 기존 그리드 it(공통코드 name like 's'→SEARCH_OPER/STATUS·동적 title+price_gte 필터·정렬·defs.listPage)가 SQL 푸시다운으로 결과 그대로. **화면(브라우저) 미확인** — 데모 스모크는 사용자 몫.
- **다음 할 일**: 사용자 데모 스모크(demo:seed→service→web→:4001 그리드 필터·정렬·페이징 동작 그대로 재확인) + L2 채널에 ADR 0041 통보 메모 전달. 이후 후속 슬라이스(조인/reference 해석·group-by 집계·표시명 검색/정렬 — 별도 ADR, 0041 코어 위) 또는 STATUS §3 다른 후보.

## 2026-06-09 · 선언적 쿼리 계층 코어 설계 — 명명 연산자·SQL 푸시다운 (/design — 코드 0)

- **무엇을**: 인메모리 load-all 한계(I-44 신규 등록)를 SQL 푸시다운으로 전환하는 범용 쿼리 계층 설계 — 스펙(2026-06-08-declarative-query-core) + ADR 0041. 코드로 현 상태 전수 실측(3소비자 load-all·matchesFilter 명명 op·deriveGridOptions 화이트리스트·동적 스토어 getRepository/applyBulk/tenantScope·SAFE_IDENTIFIER). **2층 설계**: ①코드 API(QuerySpec — 연산자 9종 단일 레지스트리[토큰→FindOperator]·복합 정렬·select/page·insert/update/delete/upsert·컬럼=프로퍼티/메타 참조로 문자열 0) ②HTTP 그리드 매퍼(현 와이어 보존). 사용자 합의 갈림길: 대소문자=동작 보존(like→ILIKE·eq/in 무시 일치)·페이지 clamp 보존(count→clamp)·연산자=코드 API 풀세트/그리드 부분 노출·복합 정렬=코드 API에만. **계약**: GridQuery/GridFilter/GridPage 와이어 0 변경·applyGridQuery 잔존(계산 읽기모델)·shared→platform 역의존 0(스코프는 호출자 주입)·순수 추가(비파괴, L2 통보 메모 ADR 수록). **死 메타 0**: 연산자×테스트 매트릭스(단위+it)로 모든 연산자·정렬·CRUD 동작 경로 증명을 성공 기준에 명시. 조인/집계/표시명 해석은 후속 슬라이스로 제외.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §10 슬라이스 순서 — 연산자 레지스트리+QuerySpec+실행기 → 그리드 매퍼+3소비자 마이그레이션 → CRUD it 매트릭스 → 데모 스모크) → 완료 게이트 + 회귀 0 파리티 it → STATUS I-44 해결 표기 → L2 채널에 ADR 0041 통보.

## 2026-06-08 · 死 메타 소생 1차 구현 — I-40 ignore_on_save · I-41 search_init_val (/next)

- **무엇을**: 스펙(2026-06-07-dead-meta)·ADR 0040 그대로 구현. **I-40**: types.ts 에 `omitIgnoredOnSave(columns, values, idField?)` 순수 함수 + 통합 GridColumn `ignoreOnSave?` 추가, columns.tsx 읽기 GridColumn `ignoreOnSave`·toGridColumns 매핑·`toWireValues` 3번째 인자 `idField?`(직렬화 후 제외 호출), server-grid-controls·master-detail 호출이 idField 전달(마스터=menu.idField·자식=DETAIL_ID_FIELD). defs.tsx readonly 주석 사실형 정돈. **I-41**: 새 순수 모듈 search-init.ts(initialFilterValues·mergeInitValues·resetPatch·clearedPatchValue) — URL 권위>initValue, 적용 4지점(grid-screen collectFilters→mergeInitValues / server-grid-controls nuqs 키별 withDefault=keys[0] initValue·나머지 '' / search-filters 빈 드래프트→clearedPatchValue·리셋→resetPatch / master-detail initialQuery→initialFilterValues, 재시드 effect 는 직렬화 키로 identity 보존). 메타 타입·HTTP·스키마·시드·props·backend 변경 0(계약 비파괴 — no-op→유효 행동 활성화).
- **검증**: 완료 게이트 전종 green — ① build · ② test 136 · ③ test:it 55 · ④ depcruise 0위반(backend+demo) · ⑤ dist 실재 · demo:check(web TS) green. web 단위 신규 2종 실측: `node --experimental-strip-types --test lib/grid/{types,search-init}.test.mjs` → types 9 pass(omitIgnoredOnSave 4 케이스 포함)·search-init 6 pass, client-query 회귀 0. **nuqs 2.8.9 실측**: `clearOnDefault` 기본 true(value==default→키 제거)·빈 문자열 value 는 default 와 다르면 `?key=`로 보존 — 설계 가정대로라 파서 커스텀 불필요. **화면(브라우저)은 미확인** — 데모 스모크(스펙 §7 시나리오4 I-40·I-41)는 사용자 몫.
- **다음 할 일**: 사용자 데모 스모크로 I-40·I-41 "死→정상" 재확인 + L2 채널에 ADR 0040 통보 메모 전달. 이후 死 메타 2차(I-42 액션 프레임워크·I-43 예약 메타) 또는 STATUS §3 다른 후보.

## 2026-06-07 · 死 메타 정리 1차 설계 — I-40·I-41 구현해서 살림 (/design — 코드 0)

- **무엇을**: I-40(ignore_on_save)·I-41(search_init_val) 소생 설계 — 스펙(2026-06-07-dead-meta-ignore-on-save-search-init) + ADR 0040. 저장 경로 전수 실측: 마스터·자식 영속이 toWireValues(columns.tsx:191) 한 지점으로 수렴 → **I-40=클라 제외 채택**(서버 기각 — bulk 엔드포인트 분산 + 서버는 화면(menu) 컨텍스트를 몰라 화면별 메타 해석 불가), idField 면제. **I-41=URL 권위>initValue**(키 존재면 빈 값 포함 URL 승, 부재만 initValue), 명시 빈 `?key=`로 비우기 보장, 리셋=화면 기본 복귀(정렬 리셋과 동형 — 사용자 합의), 합성 규칙은 search-init 순수 모듈 한 곳·적용 4지점(RSC 조회·nuqs 기본값·검색폼 patch·자식 초기 쿼리). 계약 비파괴(타입/형상 변화 0 — no-op→유효 행동 활성화만, L2 통보 메모는 ADR 수록). STATUS I-40·I-41 "설계 완료(0040)"·OVERVIEW 인덱스 등록.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §4.3·§5.2 변경 + §7 테스트) → 완료 게이트 + 데모 스모크 I-40·I-41 "정상 동작" 재확인 → STATUS 해결 표기 → L2 채널에 ADR 0040 통보(사용자).

## 2026-06-07 · 화면 검증 하니스 마무리 — 스모크 통과 + CLAUDE.md §5.2 개정 (/next — 문서만)

- **무엇을**: 사용자가 데모 호스트(apps/demo)에서 브라우저 스모크 전 항목 통과 확인(셸·내비, self-hosting 1바퀴, 빌더, 死 메타 실증, 에러 UX). ADR 0038이 예고한 후속으로 CLAUDE.md §5.2 개정 — "코드 게이트 통과 + 화면 미확인" 일괄 꼬리표 폐지, "화면에 닿는 변경은 데모 호스트(demo:seed·demo:service·demo:web → :4001)에서 수동 확인 + 보고에 '데모에서 확인함/안 함' 명시" 체제로 전환(절차 출처 = 스펙 §7·ADR 0038, E2E 자동화는 별도 결정 유지). STATUS 하니스 줄 ✅·후보 줄 제거, OVERVIEW 데모 2줄 스모크 통과로 갱신.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인. 死 메타 I-40(ignore_on_save 저장 payload 포함)·I-41(search_init_val 미적용)·I-42(logic 무동작)는 스모크에서 **죽음이 화면으로 실증·확정**됐다 — 이슈 원장 그대로 유효.
- **다음 할 일**: 死 메타 정리 1차(I-40·I-41 구현/제거 — 공개 계약 §8.3 절차 포함, /design 먼저) 또는 STATUS §3 다른 후보.

## 2026-06-07 · 화면 검증 하니스 구현 — apps/demo 호스트 앱 (/next)

- **무엇을**: 스펙(2026-06-07 데모 호스트 앱 하니스) §12 ①~④ 구현. apps/demo/service(NestJS 컴포지션 루트만 — 모듈 3종 전부 import·비즈니스 코드 0·기본 :4000/metaframe_demo) + apps/demo/web(Next 호스트 :4001 — 캐치올 화면 엔진·pageMap codegen·셸 브랜딩 "metaframe demo"·404/에러/로딩 경계·빌더 라우트). 시드(seed-demo.ts)는 헬퍼 5종을 중립 메타(sample_status 공통코드·홈 커스텀 화면·설정 화면·동적 엔티티·빈 cleanup)로 조립 — 샘플 데이터 화면은 설계대로 시드하지 않음(스모크가 self-hosting UI 로 생성). 데모 DB 는 시드가 없으면 생성(멱등 CREATE DATABASE). depcruise 데모 규칙 2종(backend 루트 진입점만·web src 표면만) 신설 — 루트 depcruise 가 backend+demo 동시 스캔, 루트 스크립트 demo:service·demo:web·demo:seed·demo:check 추가. 새 실의존(next·react 등)은 ADR 0038 채택 범위라 추가 ADR 없음. .env.example 2개 신설.
- **검증**: 게이트 6종 green — build·test(136)·test:it(55)·depcruise(0위반 — 데모 규칙 2종은 위반 주입으로 실발화 확인 후 제거)·demo:check(양쪽 tsc --noEmit)·dist 실재. 데모 전체 L2 어휘 grep 0. **화면(브라우저)은 미확인 — 스모크는 사용자 실행 대기.**
- **다음 할 일**: 사용자 브라우저 스모크(스펙 §7 — self-hosting 1바퀴·死 메타 I-40~I-42 실증) → 통과 시 /next 로 CLAUDE.md §5.2 개정 + STATUS 하니스 줄 완료 처리.

## 2026-06-07 · ORM 표준 엔티티 베이스 구현 (/next)

- **무엇을**: StandardOrmEntity 신설(shared/persistence·index.ts 공개 표면 추가) + 정적 12종 상속 전환(불변 7=중복 제거만·+2 5=creator/updater nullable 추가) + api_credential surrogate id(uuid PK·DB default gen_random_uuid)+(provider,name) unique 강등 — 스펙 §12 순서 그대로. 표준 정합 단위 테스트(StandardOrmEntity+BaseOrmEntity 컬럼 집합 = STANDARD_COLUMN_NAMES) 신설, credential it 에 id-생략 INSERT 고정 추가. terminologies 가 표준 6컬럼 보유 테이블이 되면서 편입(adopt) it 2건의 "감사 컬럼 부재" 전제를 새 최종 상태(감사 컬럼=숨김 행)로 갱신 — 엔진 코드 변경 0. 부수효과: "감사 컬럼 없는 테이블 편입" 조건부 경로의 직접 it 커버리지가 사라짐(코드는 잔존 — 소비측 임의 테이블 편입용).
- **검증**: 완료 게이트 전종 green — build·test(136, 정합 테스트 포함)·test:it(55)·depcruise(0위반)·dist 실재. 12종 표준 컬럼 개별 선언 잔존 0(grep — 예외는 설계대로 api_credential·domains 둘). CredentialStore 포트 시그니처·시드 멱등 불변(it 실측).
- **관련 커밋**: a28e796(StandardOrmEntity+12종 전환), e8d5534(api_credential 전환).
- **다음 할 일**: L2 채널에 ADR 0039 통보 메모 전달(사용자) → 화면 검증 하니스 구현(/next — apps/demo) 또는 死 메타 정리 1차.

## 2026-06-07 · ORM 표준 엔티티 베이스 설계 (/design — 코드 0)

- **무엇을**: StandardOrmEntity 신설 설계 — 스펙(2026-06-07-standard-orm-entity-base) + ADR 0039. 정적 12개 전수 실측으로 델타 표 확정(불변 7·creator/updater nullable 추가 5), api_credential = surrogate id(DB default gen_random_uuid — 수동 INSERT 유지) + (provider,name) unique 강등·포트 불변. BaseOrmEntity·domains 불변 = 호환 불가 변경 0(exports 추가만). L2 통보 메모는 ADR 0039 수록.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §12 순서 — 표준 정합 단위 테스트 포함) → L2 채널에 ADR 0039 통보.

## 2026-06-07 · 화면 검증 하니스 설계 (/design — 코드 0)

- **무엇을**: 자체 데모 호스트 앱(apps/demo — service:4000·web:4001) 채택 설계. 스펙(2026-06-07-demo-host-app-harness) + ADR 0038(ⓑStorybook·ⓒL2 빌려쓰기 기각 근거·게이트 규칙) 작성, OVERVIEW 인덱스 등록·STATUS 하니스 줄 갱신. 핵심 결정: 시드 5종은 중립 메타로 전부 호출하되 샘플 데이터 화면은 시드하지 않고 self-hosting UI로 생성(엔진 검증을 건너뛰지 않기 위해). §5.2 개정은 구현 후로 유보.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 apps/demo 구현(스펙 §12 순서) → 스모크 → §5.2 개정.

## 2026-06-07 · metaframe 운영 문서 부트스트랩

- **무엇을**: CLAUDE.md 고정 진입점 신설(767df84)에 이어 운영 보드 3종(STATUS·OVERVIEW·PROGRESS) 신설 + 운영 슬래시 커맨드 3종(`.claude/commands/brief·design·next.md`) 이식·고도화. 보드는 backend·web 전수 재분석(실측)으로 채움 — 死 메타 4건 발견·이슈 원장 등록(I-40~I-43, 신규 번호는 I-40부터).
- **검증**: 문서·설정만이라 코드 영향 0 — 안전 확인으로 `npm run build`·`npm run depcruise` green 유지 확인. 화면 변경 없음.
- **다음 할 일**: STATUS §3 후보 중 택1 — 死 메타 정리 1차(I-40·I-41) 또는 폼/입력 엔진 설계(`/design`).

## ~2026-06-07 · metaframe 독립 repo 추출 완주 (main 시작점)

- 모노레포(ecommerce_copilot)에서 L1 프레임워크를 독립 repo로 추출 — 경계 3중 강제(exports 맵·depcruise 양방향), L1 docs 이동(ARCHITECTURE + ADR 23편 + 스펙 20편), README·CLAUDE.md 신설, lockfile 고정. (f777b14 → 767df84)
