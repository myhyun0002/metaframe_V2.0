# STATUS.md — 저토큰 현황 보드

> **마지막 갱신: 2026-06-10** · 갱신 규칙: **바뀐 줄만 델타 갱신**(전체 재작성 금지). 항목은 줄 단위로 독립.
> 이슈 번호는 **I-40부터** — I-39 이하는 추출 전 모노레포 원장 번호라 ADR·스펙 본문 인용(I-28·I-30 등)과의 충돌을 피해 재사용하지 않는다.

## 1. 능력 매트릭스 (2026-06-07 전수 실측 기준)

| 능력 | 상태 | 비고 |
|------|------|------|
| 메뉴·화면 메타 레지스트리(CRUD+Redis 캐시) | ✅ | menus 3테이블 + master-detail 3테이블, 캐시 수동 초기화 포함 |
| 서버 그리드 쿼리(검색·정렬·페이징) | ✅ | **SQL 푸시다운**(0041·0042) — 연산자 **16종** 단일 레지스트리(eq·ne·gt·gte·lt·lte·like·ilike·notLike·notIlike·in·notIn·between·notBetween·isNull·isNotNull→FindOperator)·**AND/OR 중첩 조건 트리**(WhereNode, Condition[]=암묵 AND 비파괴)·QuerySpec 코드 API(복합 정렬·CRUD)·**정적 전용 타입드 빌더**(queryFor·Proxy ColumnRef·and/or·값타입 강제·**객체형 CRUD**[insert 단건·update/delete obj PK형·upsert obj PK 값 분기·PK 메타 자동 인식·0050~0051])·실행기 **QueryBuilder 한 경로 통일**(정적/동적 동일·leaf=FindOperator 객체리터럴·그룹=Brackets·빈/단일자식 평탄화). 3소비자 SQL 푸시다운(파리티 회귀 0). 그리드 와이어는 단일 정렬·부분 연산자 유지(7종 신규·복합정렬은 코드 API/빌더 전용). applyGridQuery 는 계산 읽기모델용 잔존 |
| 그리드 엑셀식 편집(2단계·범위선택·복붙·undo) | ✅ | TSV 복붙(행추가·타입 강제), undo 50, 미저장 이탈 경고 |
| 그리드 크롬(sticky·틀고정·리사이즈·재정렬·CSV·3상태) | ✅ | 헤더 드래그 재정렬→gridRank PATCH |
| 화면 엔진 — grid 템플릿·커스텀 화면(pageMap) | ✅ | 메타만으로 렌더, resource_url 없으면 안내 |
| master-detail 엔진 | ✅ | 행 선택→자식 바인딩, 레이아웃 데이터주도, 자식 검색/정렬/페이징=클라 쿼리 |
| 공통코드(그룹+코드값+code-combo 양방향+bake-in) | ✅ | 빌더 선택지 전부 DB 열거(하드코딩 일소) |
| 용어(terminology) 레지스트리 | ✅ | menu_columns=term 명시 키, 나머지=관례 파생 |
| 엔티티 self-hosting(정의→DDL 게이트→`/data/:entity`→화면 sync) | ✅ | 타입 변경=값 보존 ALTER 재작성, 변환 불가 시 복구 안내 |
| 필드타입 레지스트리 | ✅ | 편집 10종(text·number·date·datetime·boolean·textarea·select·code-combo·icon-combo·array[칩 표시+text 편집])·검색 전용 3·표시 전용 5·key |
| 앱 셸(사이드바·탑바·⌘K·브레드크럼·브랜딩 props) | ✅ | 계정 메뉴는 데모 표기 |
| 멱등 시드 헬퍼 5종(공개 계약) | ✅ | name/path 수렴 upsert·폐기 그룹 자동 정리 |
| 멀티테넌트 | 부분 | domain_id(bigint) 전면 + Static TenantContext 골격만(ADR 0033) |
| 검색 동적 옵션 소스(optionSource) | ✅ | **백엔드(0047·2026-06-09) + web 소비(2026-06-10) 구현 완료** — 어댑터 2종(공통코드 재사용·엔티티 distinct `GET /data/:entity/options/:column`)·`registerOptionSource` 등록형·검색 select 원격 로드 3상태(로딩·빈·에러+재시도)·빌더 드롭다운 등록 소스 열거·데모 등록 1건(sample_status_remote). bake-in 기존 경로 불변. **데모 시각 스모크는 사용자 확인 대기(§5.2)** |
| 인증/계정/권한(baseline H) | ❌ | authority·creator_id/updater_id 예약 스키마만(의도적 deferred) |
| 폼/입력 엔진 | ❌ | formEditor·formValidator·refUrl 메타 정의만(I-43) |
| 버튼 커스텀 로직(logic) 핸들러 | ✅ | **전 경로 구현 완료(0048 골격 + 2026-06-10 와이어)** — `POST /actions/:key` 컨트롤러(미등록 404 안내·ActionRegistry DI 제공+exports)·web custom 액션 핸들러(logic 키→디스패치·로딩 스피너+비활성·성공/실패 토스트·logic 미설정 안내)·데모 에코 핸들러 등록(sample_echo). **데모 시각 스모크는 사용자 확인 대기(§5.2)** |
| 화면 검증 하니스(apps/demo 데모 앱) | ✅ | 스모크 통과(2026-06-07 — 셸·self-hosting 1바퀴·빌더·死 메타 실증·에러 UX) — §5.2 개정 완료. 화면 변경은 데모에서 확인 |
| ORM 표준 엔티티 베이스(StandardOrmEntity) | ✅ | 구현 완료(2026-06-07) — 12종 상속 전환+api_credential surrogate id+표준 정합 단위 테스트(ADR 0039·스펙 2026-06-07). L2 상속 표면 공개 |

## 2. 이슈 원장 (미해결만 — 해결 시 줄을 "해결(날짜·커밋)"로 갱신)

| # | 발견 | 상태 | 내용 |
|---|------|------|------|
| I-40 | 2026-06-07 | 해결(2026-06-08·소생) | **死 메타: `ignore_on_save`** — 클라 toWireValues 단일 지점에서 제외 구현(omitIgnoredOnSave·idField 면제·마스터/자식 동일). 동작 고정 단위 테스트. ADR 0040·스펙 2026-06-07-dead-meta |
| I-41 | 2026-06-07 | 해결(2026-06-08·소생) | **死 메타: `search_init_val`** — URL 권위>initValue·명시 빈 `?key=`·리셋=화면 기본 복귀 구현, 합성 규칙은 search-init 순수 모듈 한 곳(RSC 조회·nuqs 기본값·검색폼 patch·자식 초기 쿼리 4지점). nuqs clearOnDefault 실측 확인. ADR 0040·스펙 2026-06-07-dead-meta |
| I-42 | 2026-06-07 | 해결(2026-06-10·소생·잔여 명시) | **死 메타: `menu_detail_buttons.logic`** — 전 경로 소생: ActionRegistry 골격(0048) + `POST /actions/:key` HTTP(미등록 404 안내·컨트롤러 단위 3) + web custom 액션(버튼 logic→디스패치·로딩·토스트·데모 에코 핸들러). `logic` 의 화면 경로가 살아 데모 스모크로 확인(사용자 몫·§5.2). **잔여(별개)**: menu_details 예약 4종(view_section·entity_id·association·custom_view)은 여전히 소비 0 — I-43 소생 보류 판정과 같은 묶음(로드맵 합류) |
| I-43 | 2026-06-07 | 판정(2026-06-10·0048·소생 보류) | **예약 메타**: formEditor·formValidator(폼 엔진)·refUrl(폼/참조 링크)·virtualField(계산 컬럼)·entity_defs.ext_entity·entity_children(동적 master-detail — EntityChildDef 정의 인프라 존재·소비 미도입). **판정=전부 소생 보류(로드맵 기능 합류·제거 0)** — 우발 cruft 아님. 각 큰 기능 사이클에서 소생 |
| I-44 | 2026-06-08 | 해결(2026-06-09·3248e11) | **목록 조회 인메모리 load-all** — 선언적 쿼리 코어(연산자 레지스트리+QuerySpec+SQL 실행기+그리드 매퍼)로 3소비자(generic-data·list-common-codes·manage-entity-defs)를 SQL 푸시다운 전환. 와이어 0 변경·회귀 0(파리티 it)·死 메타 0(연산자×테스트 매트릭스 it). 스펙 2026-06-08·ADR 0041 |

> 의도적 예약(이슈 아님): authority·creator_id/updater_id(인증 H 때 강제)·domains(테넌트 골격) — ADR 0033 참조.

## 3. 다음 할 것 후보 (고도화 로드맵 씨앗 — 착수 시 /design으로 스펙·ADR 먼저)

- **폼/입력 엔진** — formEditor·formValidator·refUrl 소생(I-43과 합류). 그리드 밖 단건 입력 화면의 메타화
- **액션 프레임워크** — **구현 완료(2026-06-10·0048 + 버튼 액션 와이어)** — 레지스트리 등록형·HTTP·web custom 액션까지 전 경로
- **死 메타 정리 2차** — **완료(2026-06-10·ADR 0048)**. I-42(buttons.logic)=골격+HTTP+web 와이어 전 경로 소생(해결·잔여는 menu_details 예약 4종=I-43 묶음)·I-43(예약 메타)=전부 소생 보류 판정(로드맵 합류·제거 0)
- **앱 셸 메타화** — 탑바·브랜딩·계정 영역을 메타/설정 주도로
- **인증/계정/권한(baseline H)** — authority 강제·creator/updater 기록(멀티유저·외부배포 트리거 시)
- **검색 동적 옵션 소스** — **구현 완료(2026-06-10·백엔드 0047 + web 어댑터·3상태 렌더·데모 등록)** — 데모 시각 스모크는 사용자 확인
- **쿼리 계층 완성(연산자 16종·AND/OR 트리·타입드 빌더)** — **구현 완료(2026-06-09·a22ea24·d24e7b0)**. 연산자 7종 추가(16종)·WhereNode 조건 트리(Condition[] 암묵 AND 비파괴)·실행기 QueryBuilder 통일(파리티 it 72 기대값 불변 통과)·정적 전용 타입드 빌더(queryFor·Proxy ColumnRef·값타입 강제 타입레벨). 와이어 0 변경·순수 추가(L2 통보 완료(2026-06-10) — ADR 0042). 死 메타 0 매트릭스 실측. ADR 0042·스펙 2026-06-09
- **선언적 쿼리 후속** — **설계 완료(2026-06-09·ADR 0043 참조/조인·0044 집계·스펙 reference-join-and-aggregate)**. (A)참조/조인: entity_columns 참조 3컬럼·메타 주도 SQL leftJoin(FK0)·단일=join+getRawAndEntities·배열=상관 서브쿼리(string_agg·EXISTS·::jsonb 가드)·표시·검색·정렬·`col__display` 인라인 — 실측 3종 고정(스파이크 폐기). (B)집계 코어: AggregateSpec·queryAggregate·having 레지스트리 단일출처·빌더 staged 타입·HTTP 미노출. 순수 추가·파리티 85 게이트. **슬라이스1(메타+sync) 구현 완료(2026-06-09)** — entity_columns·menu_columns·menu_detail_columns +3컬럼(ref_entity·ref_value_field·ref_display_field)·composeSyncScreen 전파·sync 멱등 it. **슬라이스2(단일참조 해석) 구현 완료(2026-06-09)** — RefSpec IR·queryPage refs 인자(refs 비면 getMany 파리티)·leftJoin+getRawAndEntities 표시 인라인(미매칭 null)·표시명 검색(ILIKE)·표시명 정렬(별칭)·store.buildRefSpecs(레지스트리로 ref_entity→테이블명)·runner 식별자 가드. 死메타0 it(runner-ref 4 + store→runner 표시 해석 1)·파리티 85 불변. **슬라이스3(배열참조 해석) 구현 완료(2026-06-09)** — `ColType` +`'array'`(PG text·시드/빌더/web 노출 보류)·`isArrayColType` 판별 단일출처·runner `REF_KIND` 갈래별 SQL 레지스트리(상관 string_agg 서브쿼리 표시·EXISTS 표시명 검색·::jsonb 가드 invalid/null/빈 흡수·string_agg 정렬)·store.buildRefSpecs kind 결정·ColType 소비처 동기화(screen-sync·grid-options ilike 분기). 死메타0 it(runner-ref 배열 3 + store→runner 배열 1)·파리티 85 불변·test:it 95. **슬라이스4(집계 코어) 구현 완료(2026-06-09)** — `AggregateSpec`·`AggregateItem`·`HavingNode`·`AggregateRow` IR(query-spec 순수 추가)·`queryAggregate(repo,spec,scope)` 신설(groupBy+addGroupBy·집계식 addSelect·applyWhere 재사용·having·getRawMany, queryPage 무변경)·operators 레지스트리 엔트리 `{findOperator, havingSql, havingParams}` 단일출처 확장(toFindOperator 위임=기존 16연산자 렌더 불변)·`AGGREGATE_FN` 함수명 레지스트리·집계 별칭→집계식 치환(PG HAVING 출력별칭 불가 대응). **집계값 타입 실측 고정**: count/sum/avg→문자열·min/max(int)→숫자·min/max(numeric)→문자열(node-pg 직렬화 그대로·임의 변환 안 함·정밀도 보존). 死메타0 it 매트릭스(5함수·groupBy 단일/복합·having 16연산자/and-or·집계 정렬·스코프 격리·인젝션 거부 12)·파리티 85 불변·test:it 107. **슬라이스5(타입드 빌더 staged 집계 체인) 구현 완료(2026-06-09)** — `query-builder.ts` 순수 추가: `TypedQuery.groupBy(c=>ColumnRef[])` 가 누적 where·스코프 이어받아 **별도 `AggregateBuilder<T>`** 로 타입 전이(`.page/.one` 없어 혼용 타입 차단)·`.agg`(`AggBuilders` count(*)/count(field)/sum/avg/min/max·필드 keyof T 강제)·`.having`(`HavingColumns` Proxy 별칭→16연산자 + `havingAnd`/`havingOr` 트리)·`.orderBy`(`AggSortRefs` Proxy 그룹키/별칭→asc/desc)·`.rows()`=`Promise<AggregateRow[]>` queryAggregate 위임(중복 0). 기존 체인 터미널 타입 불변(85 파리티). 死메타0: 타입레벨 @ts-expect-error 4종 + 빌더 e2e it 3(실 SQL 그룹집계·having 트리·스코프 격리). test 182·test:it 110. **queryFor 타입드 join 구현 완료(2026-06-09·ADR 0045·스펙 queryfor-typed-join)** — 단일 join(A↔B): `queryFor(repoA).join(repoB,(a,b)=>on(a.fk,b.key),{type})`·ON 등식(복합=and(on,on))·inner/left(기본 left)·where/orderBy 양쪽 alias·select 별칭 인라인(0043 getRawAndEntities 동형)·결과 A+별칭 타입드. **s1**: JoinSpec/JoinOn/JoinWhereNode/JoinSort/JoinSelectItem IR(query-spec)·`queryJoinPage`(JOIN_METHOD 레지스트리·renderJoinOn[등식+B측 스코프]·applyJoinWhere[operators toHavingSql alias 한정·A측 스코프]·applyJoinOrder[A 직접·B 별칭]·getRawAndEntities 인라인)·실행기 단일 경로 확장(queryPage/queryAggregate 무변경)·it 8. **s2**: `queryFor.join`→TypedJoinQuery·`on()` 자유함수·`and`/`or` 오버로드(JoinWhereNode·JoinOn·기존 WhereNode disjoint)·AliasColumnRef(값타입 강제·환영 __col)·select→InlineOf 결과타입 진화·타입레벨 @ts-expect-error+빌더 e2e it 3. 순수 추가·파리티 110 불변·test 186·test:it 121. **쿼리 계층 5종(0041~0045) 완료 — L2 통보 완료(2026-06-10)**. 제외: join HTTP+화면(후속)·집계 HTTP+화면(별도 사이클)·정적 빌더 참조 헬퍼·그리드 gt/lt 노출(0042 보류 유지)·배열 col_type 빌더 드롭다운/web 표시·편집 필드타입(web 슬라이스 §4.6)
- **다중 join 체인 + 동적 엔티티 join** — **구현 완료(2026-06-09·ADR 0046·스펙 multi-join-and-dynamic-join·test:it 125)**. 단일 join(0045) 위에 순수 추가: (A)다중 join 누적 체인(가변 제네릭 TS 타입 실측 스파이크 GO·JoinOn `leftAlias?`/`rightAlias?` 옵션·`queryJoinPage(JoinSpec|JoinSpec[])` 배열 확장[단일=길이1·파리티]·빌더 `TypedJoinQuery` 가변 튜플 `<E>`·`AnyAliasRefOf` select 값타입 보존·`on()` alias 적재) (B)동적 엔티티 join(`DynamicEntityStore.findPageJoined`·entity→table 해석·queryJoinPage 위임·HTTP 미노출·포트 internal). 死메타0(타입레벨 @ts-expect-error 6 + it 4)·★파리티 110 + 단일 join 11 불변. 제외(후속): join HTTP+화면·집계+join. **L2 통보 완료(2026-06-10·0041~0051 묶음)**
- **web 표시 슬라이스(참조 표시·배열 칩)** — **구현 완료(2026-06-10·ADR 0049·스펙 web-display-reference-and-array·test 200/test:it 140 불변·web .mjs 29)**. `display-ref.ts` 순수 모듈(refDisplay 표시명 우선·원본 폴백+title·arrayItems JSON/콤마 분해·깨진 값 폴백)·draft-grid 읽기 셀+cellTitle 적용·'array' 필드타입(Badge 칩·text 편집 유지)·ENTITY_FIELD_TYPE 시드 +array(§8.3 — L2 통보 0041~0051 묶음 포함). **데모 시각 스모크는 사용자 확인 대기(§5.2)**
- **객체 기반 CRUD 오버로드** — **구현 완료(2026-06-10·ADR 0050·스펙 object-based-crud·test 197·test:it 134·파리티 126 불변)**. `queryFor` 빌더에 객체 한 건 CRUD 오버로드 순수 추가: `insert(row)` 단건(저장 1행)·`update(obj,(c)=>[c.col])` 객체 PK형(선택 칼럼만 SET·WHERE pk)·`delete(obj)` 객체 PK형(WHERE pk). PK 자동 인식(`repo.metadata.primaryColumns[0].propertyName`·실측 고정·단일 PK 전제·복합/부재 throw)·scope AND 병합·인자수/Array.isArray 분기·기존 실행기 위임(중복 0). 기존 where형/배열형 불변(인자 형태 비중첩)·기각[문자열칼럼명→칼럼변수·이름분리→오버로드·id하드코딩→메타]. 死메타0 it(객체 insert/update/delete·선택칼럼만 변경·PK자동·누락/복합 throw·scope 격리·타입레벨)·파리티 불변
- **객체 한 건 upsert(PK 값 분기)** — **구현 완료(2026-06-10·ADR 0051·스펙 object-upsert·test 200·test:it 140·파리티 197/134 불변)**. `queryFor` 빌더에 `upsert(obj: Partial<T>): Promise<T>` 객체 단건 오버로드 순수 추가: `obj[pk]` 있으면 부분 update(담긴 칼럼만 SET[undefined·PK 제외]·WHERE pk AND scope·다른 행/테넌트 불변)·없으면 insert(새 행·PK 자동·scope 각인)·저장 1행 반환. **★ON CONFLICT 기각**(PK-자동 ON CONFLICT 은 NOT NULL/arbiter 한계로 PK-자동+부분 동시 불가 — 이 시스템 PK 전부 DB 생성이라 "객체에 PK 있음=기존 행"이 성립해 앱 코드 PK 값 분기가 유일 단순 경로). PK 메타 자동(0050 `primaryKeyField` 재사용·단일 PK 전제·복합/부재 throw)·`Array.isArray` 분기(배열+2인자=기존 충돌형 vs 객체+1인자)·실행기(insertRows/updateRows) 위임(중복 0). 기각[B 전체행+conflict=객체만 위배·C 미추가=요구 미충족·repo.save=scope 격리 깨짐]. 기존 배열형 upsert·객체형 insert/update/delete(0050) 불변(인자 형태 비중첩)·순수 추가·계약 비파괴. 死메타0 실증 — 단위 3(PK없음→insertRows 위임·PK있음→updateRows[pk 조건+담긴칼럼만]·복합 PK throw)+타입레벨 @ts-expect-error·it 6(PK없음→insert[PK 생성·scope 각인]·PK있음→부분update[안 담은 칼럼·다른 행 불변]·scope 격리[다른 테넌트 PK 매칭 0·insert 폴백 없음]·PK 자동 widgetId·복합 PK throw·배열형 upsert 파리티)
- **마이그레이션 도입 재평가** — 스키마 안정·운영 근접 시점(ADR 0034 보류 해제 조건)
