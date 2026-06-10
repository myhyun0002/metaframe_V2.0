# 0041 — 선언적 쿼리 계층 코어 (명명 연산자·SQL 푸시다운)

> 상태: 채택(설계) · 날짜: 2026-06-08 · 관련 스펙: [2026-06-08-declarative-query-core](../specs/2026-06-08-declarative-query-core.md)
> 선행: 0019(서버사이드 그리드)·0037(엔티티 self-hosting)·0033(멀티테넌트 골격)

## 맥락

목록 조회가 전부 **인메모리 load-all** 이다 — generic-data·list-common-codes·manage-entity-defs 가
테넌트 테이블/그룹을 통째로 읽어(`findAll`/`findAllGroups`) `applyGridQuery`(순수 함수)로 앱 메모리에서
필터·정렬·페이징한다. 대용량 미대응이고, 명명 연산자(`like·eq·gte·lte·in`)는 인메모리 전용이라 SQL로
내려가지 않는다. `between`/`isNull`/`ne`/`ilike`·복합 정렬은 아예 없다. 테이블·컬럼명 문자열과 raw
비교기호를 코드에 박지 않고 메타/레지스트리로 참조하며 SQL로 푸시다운하는 범용 쿼리 계층이 필요하다.

## 결정

**2층 선언적 쿼리 계층을 공유 인프라(`shared/query`)에 신설한다.**

1. **연산자 레지스트리(단일 정의)** — `eq·ne·gte·lte·like·ilike·in·between·isNull` 토큰을
   TypeORM `FindOperator`(`Equal·Not·MoreThanOrEqual·LessThanOrEqual·Like·ILike·In·Between·IsNull`)
   팩토리로 매핑한다. raw 비교기호가 존재하는 **유일한 곳**. 값은 전부 파라미터 바인딩.
2. **코드 API(`QuerySpec`)** — `where`(AND)·`orderBy`(복합 정렬)·`page`/`size` + select(목록/단건) +
   insert/update/delete/upsert. 컬럼 참조는 정적=엔티티 프로퍼티(`keyof T`)·동적=`entity_columns` 메타명
   (+`SAFE_IDENTIFIER`). 문자열 리터럴·raw 비교기호 0.
3. **SQL 실행기** — `Repository<T>`+`QuerySpec`→`find`/`count`/`findOne`/save/update/delete/upsert.
   정적 DataSource·동적 EntitySchema 가 둘 다 `getRepository()` 경유라 **동일 코드**로 작동.
4. **HTTP 그리드 매퍼** — URL키 화이트리스트를 `QuerySpec` 으로 변환하는 얇은 층. 현 와이어 동작·회귀 0 보존.

테넌트 스코프(`domain_id`)는 호출자가 스코프 조건으로 주입하고 실행기가 where·insert/update에 병합한다
(실행기는 `TenantContext` 를 모름 — 경계 보존). `applyGridQuery`(인메모리)는 계산 읽기모델용으로 잔존한다.

### 동작 보존(회귀 0) 결정
- **대소문자**: 그리드 `like`→`ilike`(무시 부분일치), `eq`/`in` 무시 일치 보존. 코드 API엔 구분 변종도 존재.
- **페이지 clamp**: `count`로 lastPage 산출→clamp(초과 page는 마지막 페이지). 프론트 `safePage` 와 일치.
- **연산자 노출**: 코드 API=9종 전부. HTTP 그리드=`like(→ilike)·eq·gte·lte·in`+범위 쌍(`between`=`_gte/_lte`로
  충당). `isNull`·`ne` 는 URL키 모델과 모호해 그리드 미노출(코드 API엔 존재).
- **복합 정렬**: 코드 API에만(YAGNI — 그리드 단일 정렬 와이어 유지).
- **와이어 계약 불변**: `GridQuery`/`GridFilter`/`GridPage` 형상 0 변경 — 확장은 새 코드 API 층(순수 추가).

### 死 메타 0
모든 연산자·정렬·CRUD 는 단위 + it(`_test` DB)로 동작 경로가 증명돼야 한다(스펙 §8 연산자×테스트 매트릭스).
선언만 있고 안 쓰이는 연산자 금지 — 테스트가 liveness 증명.

## 기각안

- **QueryBuilder 직접 사용** — alias·컬럼명을 문자열로 다뤄야 해 "문자열 리터럴 0" 목표와 충돌하고 인젝션
  표면이 넓다. `FindOperator`+`find`/`findAndCount` 는 프로퍼티 참조·바인딩이 기본이라 채택.
- **새 쿼리 스키마(GridQuery 대체)** — `GridQuery`/`GridPage` 는 L2 소비 와이어 계약. 교체는 호환 파괴.
  와이어는 불변으로 두고 코드 API를 신규 추가하는 길이 계약 안정·회귀 0 양쪽에서 우월.
- **`applyGridQuery` 삭제** — 계산 읽기모델(랭킹 등 비테이블)용 공개 계약이라 잔존시킨다.
- **연산자별 분기(switch) 산개** — §3.2 위배. 토큰→`FindOperator` 단일 레지스트리(데이터 주도)로.
- **그리드에 `isNull`/`ne`/복합 정렬 즉시 노출** — URL키 와이어 규약이 모호(빈 `?key=`=스킵과 충돌)하고
  현 수요 없음(YAGNI). 코드 API엔 두되 그리드 노출은 후속.
- **조인/집계 포함** — 단일 테이블 코어로 한정. 조인은 관계 선언 메타에 의존하므로 별도 설계 슬라이스.

## 계약 영향 (§8.3)

- **순수 추가(비파괴)**: `shared/query` 신규 export(코드 API 타입·연산자 레지스트리·실행기). `index.ts` export 추가.
- **와이어·시드·web 컴포넌트·필드타입·메타 타입 변경 0**. `/data`·공통코드·엔티티정의 목록 동작 보존.
- **호환 불가 변경 없음** — 따라서 마이그레이션 가이드 불필요. 단 새 공개 표면이 늘어 **L2 통보**가 필요하다 — **통보 완료(2026-06-10·0041~0051 묶음)**.

### L2 통보 메모 (도메인 중립)

> metaframe 에 선언적 쿼리 코드 API(`shared/query`)가 추가됐다 — 명명 연산자 9종·복합 정렬·페이징·CRUD 를
> 테이블/컬럼 문자열·raw 비교기호 없이 `QuerySpec` 으로 표현하고 SQL로 실행한다. **순수 추가라 기존 코드는
> 변경 없이 그대로 동작**한다(목록 HTTP 와이어 0 변경). 소비 서비스는 submodule 포인터를 올린 뒤 새 코드
> API를 선택적으로 쓸 수 있다. 목록 조회는 내부적으로 인메모리 load-all→SQL 푸시다운으로 바뀌었으나
> 응답 형상·검색/정렬/페이징 동작은 보존된다(회귀 0).

## 결과

- 목록 조회가 SQL 푸시다운으로 전환돼 대용량 대응의 토대가 생긴다.
- 연산자·컬럼 참조가 한 곳(레지스트리/메타)에 모여 새 케이스가 분기 추가가 아니라 데이터 추가로 는다(§3.2).
- 조인/집계/표시명 해석의 후속 슬라이스가 이 코어의 배치 조회 `in()` 위에 얹힌다.
