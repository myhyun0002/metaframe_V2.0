# 쿼리 화면 노출 — 등록 쿼리 → 표준 그리드 읽기 화면

> 날짜: 2026-06-21 · 상태: 설계(코드 0) · 관련 결정: [ADR 0110](../decisions/0110-query-screen-exposure.md)
> 선행 구현(실측 확인): 0041~0046 쿼리 코어·타입드 join 빌더·`queryJoinPage`·동적 `findPageJoined` 전부 구현 완료. 이 스펙은 그 위의 **노출 층**.

## 1. 목적

메타로 정의(코드 등록)한 (조인) 쿼리를 표준 그리드 화면으로 노출한다. "조인 결과 화면 하나 추가"가 코드 작성이 아니라 (소비측) 쿼리 등록 1개 + menu/menu_columns 메타 insert 가 되게 한다 — 프레임워크 정체성(코드 0). 0045 가 명시적으로 미룬 "join HTTP·화면 미노출" 갭을 닫는다.

## 2. 범위

### 포함
- `ExposedQuery` 코드 등록 레지스트리(이름·factory·노출 컬럼 디스크립터) — 등록형·화이트리스트.
- GridQuery(검색·정렬·페이징) → alias 한정 `JoinQuerySpec` 변환 어댑터(0042 연산자 레지스트리·SAFE_IDENTIFIER 재사용·분기 0).
- `GET /query/:name` 읽기 전용 HTTP(미등록 404·`/data` 응답 형상 동형).
- 화면 바인딩 = 표준 그리드(menu `template='grid'`·`resource_url=/query/:name`·menu_columns 별칭 매핑·커스텀 화면 0).
- 데모 등록 쿼리 1건(도메인 중립 두 엔티티 join) + 시드.

### 제외
- 쿼리 엔진(join 빌더·`queryJoinPage`·동적 `findPageJoined`) — 이미 구현(0045/0046). 이번 출시 아님.
- DB 문자열 쿼리(`queries` 메타 테이블) — 기각(ADR 0110 §기각안).
- 쓰기(CRUD) 노출 — 조인 결과는 read. 쓰기는 `/data/:entity`.
- 집계(group-by) HTTP 노출 — 별도 사이클.
- 새 web 컴포넌트 — 표준 그리드 그대로(신규 0).

## 3. 도메인 모델 / 포트와 어댑터 (헥사고날)

쿼리 노출은 코어 읽기 표면이라 `/data/:entity` 와 같은 dynamic-entity 모듈 영역에 둔다(형제 컨트롤러). 구체 모듈 위치는 s1 에서 기존 구조에 맞춰 확정한다(설계는 방향만).

| 구조물 | 역할 | 비고 |
|--------|------|------|
| `ExposedQuery` (디스크립터 타입) | `{ name, factory(scope)→TypedJoinQuery, columns: ExposedColumn[] }` | 등록 단위·도메인 순수 형상 |
| `ExposedColumn` | `{ key(=select 별칭), alias, field, filterable?, sortable?, ops? }` | GridQuery→JoinQuerySpec 변환 키 |
| `ExposedQueryRegistry` (out) | name→ExposedQuery 화이트리스트 등록·조회 | `@Schedulable` Discovery 패턴 동형(등록형·DI 토큰 or 데코는 s1 확정) |
| `registerExposedQuery` (공개 표면) | 소비측이 쿼리를 등록하는 진입점 | L2 확장 지점(§8.2)·도메인 중립 |
| `RunExposedQuery` (in-port) | name + raw 파라미터 → `GridPage` | application use-case |
| `RunExposedQueryService` (application) | 레지스트리 조회(미등록 throw)→GridQuery 파싱→디스크립터로 JoinQuerySpec 변환→`queryJoinPage` 위임 | 분기 0(디스크립터 데이터 주도) |
| `query.controller.ts` (in-adapter) | `GET /query/:name` | 404 안내·`/data` 응답 형상 동형 |
| `queryJoinPage` (기존 out) | 실행기 — **재사용**(변경 0) | `query-runner.ts:656` |

- domain 은 디스크립터 형상·변환 규칙(순수)만. 레지스트리·HTTP·TypeORM 은 adapter/application 에 가둔다.
- 검색·정렬 변환은 순수 함수(디스크립터 + GridQuery → JoinQuerySpec)로 빼 DB 없이 단위 테스트 가능하게 둔다(§3.14).

## 4. 메타 / 계약 (공개 API 영향 — 전부 additive)

- **새 HTTP** `GET /query/:name?<filters·sort·dir·page·size>` → `{ items, total }`(`/data/:entity` 동형). 신규 라우트·기존 무변경.
- **새 등록 표면** `registerExposedQuery` / `ExposedQuery` / `ExposedColumn` export. 소비측 opt-in(등록 0이면 화이트리스트 빔·화면도 0).
- **menu `resource_url`** 값이 `/query/:name` 을 가리킴 = 기존 메타 타입(menus·menu_columns 스키마 변경 0).
- 기존 시드 5종·exports 맵·web 컴포넌트·필드타입·`/data` 형상 전부 불변. 호환 불가 변경 0(마이그레이션 가이드 불요). L2 통보 필요(출시 후 1회·발송 사용자 지시 후·ADR 0110 메모 초안).

## 5. 데이터

- 새 DB 스키마 0(쿼리 구조는 코드·화면은 기존 menu/menu_columns).
- 데모 시드: 도메인 중립 두 엔티티(예: `sample_*` 계열) join 을 등록하고, menu(`template='grid'`·`resource_url=/query/<중립명>`)+menu_columns(별칭→라벨·필드타입·검색/정렬) 행을 멱등 시드한다(`seedScreen` 패턴). 메뉴 행 create-only(I-46)라 데모 시각은 fresh seed 필요.

## 6. 성공 기준 (테스트)

### s1 (it·실 Postgres·중립 두 엔티티 join)
- 등록 쿼리 `GET /query/:name` 이 join 결과 페이지 반환(별칭 인라인 포함).
- 검색(디스크립터 filterable 컬럼·연산자 레지스트리)·정렬(sortable 별칭)·페이징(clamp) 실제 작동.
- 미등록 name → 404(행동 가능 안내).
- 디스크립터 밖 컬럼으로 정렬/검색 시도 → 거부(임의 컬럼 차단).
- 테넌트 스코프 격리(다른 도메인 행 비매칭).
- GridQuery→JoinQuerySpec 변환 순수 함수 단위(디스크립터 매핑·연산자·정렬).

### s3 (데모 시각·사용자·§5.2)
- `/query` 화면이 표준 그리드로 렌더(로딩·빈·에러 3상태).
- 검색·정렬·페이징·ref-display(`col__display`) 라벨 표시.

전 완료 게이트(build·test·test:it·depcruise·dist·demo:check) green 유지·기존 파리티(쿼리 계층 it) 불변.

## 7. 리스크

- **검색/정렬을 join 위에 얹는 어댑터 경로** — `queryJoinPage` 의 where 는 alias 한정(`JoinWhereNode`/`JoinSort`)이라 디스크립터가 별칭→(alias,field) 매핑을 줘야 한다. s1 스파이크가 이 어댑터 경로(기존 실행기 재사용·서브쿼리 래핑 불요)를 실측 고정한다. 성립 안 하면 서브쿼리 래핑을 ADR 에 보류 사유와 함께 적고 단순 경로로 후퇴.
- **死 메타** — 검색·정렬이 설정만 있고 안 먹히면 결함(§2 완료 게이트). it 로 못박는다.
- **화면 검증 한계**(§5.2) — 화면 본질은 데모 시각(s3·사용자).

## 8. 다음 단계

`/next` s1(백엔드 노출 층 전체)부터 전 슬라이스 끝까지. 게이트 통과 후 WRITE-BACK(OVERVIEW/STATUS/PROGRESS)·main push. L2 통보는 출시 후 사용자 지시 시.
