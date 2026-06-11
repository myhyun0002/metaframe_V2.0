# 0053 — RBAC 4계층: 메타 주도 권한 + AuthorizationPort 단일 체크 + 행 수준 scope 합성 [L1]

> 상태: 채택 · **백엔드 구현 완료(2026-06-11 — web 숨김(s6)만 후속)** · 날짜: 2026-06-11 · 스펙: [2026-06-11-auth-rbac](../specs/2026-06-11-auth-rbac.md)
> 관련: [0052 인증·세션·계정](0052-auth-session-account.md)·[0041~0051 쿼리 계층](0041-declarative-query-core.md)(scope 구조)·[0048 ActionRegistry](0048-action-framework-and-reserved-meta.md)

## 1. 맥락

권한이 4계층(메뉴·화면·행·액션/버튼) 전부 **DB 메타 주도**여야 한다(하드코딩 분기 0 — §3.2·§8.2). 예약만 있던 死 메타 — `menus.authority`(jsonb·소비 0)·`menu_buttons.auth`(varchar·소비 0)·`creator_id/updater_id`(기록 0) — 를 전부 소생한다.

## 2. 결정

### ① RBAC 메타 = 4테이블 (users 는 0052)

`roles`·`permissions`·`role_permissions`·`user_roles` — 전부 StandardOrmEntity 상속(domain_id 테넌트 스코프)·FK 없는 ID 참조(ARCHITECTURE §4.3). permissions 에 `row_scope`(varchar null) — 행 수준 규칙 키. permission key 명명 관례 = **`자원:동작`**(강제 아님 — 자유 키·메타 주도).

### ② 권한 체크 = AuthorizationPort 하나 (분기 0)

`grantsOf(principal)`(Redis read-through 캐시 — 키 `auth:{domainId}:grants:{userId}`·역할/권한 쓰기 시 무효화·메뉴 캐시 패턴 동형) + `hasRole`/`hasPermission`/`rowScope`. 백엔드 Guard·쿼리 scope·액션 디스패치가 이 포트 하나를 공유하고, web 은 `GET /auth/me` 의 같은 grants 로 숨김 판단(서버가 최종 강제자).

### ③ 계층 ①② 메뉴·화면 = menus.authority 소생 (예약 형상 그대로)

authority(jsonb string[]) = 허용 role 이름 목록·null=무제한. 메뉴 트리 = 응답 시 역할 필터(트리 캐시는 무필터 전체본 — 역할별 캐시 키 폭발 방지). 화면 메타·화면 데이터 접근 = Guard 403(§7.6 3요소).

### ④ 계층 ③ 행 수준 = 쿼리 scope 합성 (실행기 변경 0)

- `finalScope = tenantScope ∧ rowScope(grants)` — 기존 `queryPage(repo, spec, scope)` 의 scope 자리에 합성 맵을 넘길 뿐, **실행기·파리티 불변**.
- baseline `row_scope='own'` → `{ creator_id: principal.userId }`. 확장 = **RowScopeContributor 레지스트리**(키→`(principal)=>Scope`·분기 0) — L2 가 `In([...])` 같은 FindOperator 값 scope 도 등록 가능.
- 인젝션 0 구조: scope 키(컬럼명)는 코드·레지스트리 소유(사용자 입력 경로 없음)·값은 TypeORM 파라미터 바인딩.

### ⑤ 계층 ④ 버튼/액션 = menu_buttons.auth 소생 + ActionRegistry requiredPermission

- `auth`(varchar) = 필요한 permission key·null=무제한. web = 권한 없으면 **숨김**. 서버 = **정정(구현 실측): register 는 단일 인자 `register(handler)` 라 `ActionHandler.requiredPermission?: string` 옵셔널 필드 추가형으로 구현**(비파괴) → 디스패치 시 403. 화면(메타)과 서버(핸들러 선언)의 이중 방어 — 서버가 최종.
- **정정(2026-06-11 독립검증): buttons.auth(버튼 가시성)와 requiredPermission(액션 실행 강제)은 별개 계층이다 — 후자가 전자를 대신 소생하지 못한다.** buttons.auth 의 서버측 소비 = 화면 메타 응답(GET /menus/screen)의 버튼을 grants 권한 키로 거르는 auth 모듈 인터셉터(메뉴 트리 필터와 동형·캐시는 무필터 전체본·hasPermission 단일 포트). auth=null 은 항상 노출, AuthModule 미도입 호스트는 전체 버튼(파리티).

### ⑥ creator/updater 기록 = CurrentPrincipal 포트 소생

shared `CurrentPrincipal` 포트(기본 구현 = 익명 null·AuthModule 이 세션 구현으로 교체 — §8.4). platform 메타 CRUD·`/data` 쓰기 경로가 insert 시 creator+updater·update 시 updater 기록. 미도입 = null(현행 그대로).

## 3. 실측 근거 — 행 수준 scope it 스파이크 (2026-06-11 · 4/4 통과 후 폐기)

실 Postgres(`_test` DB)에서 `queryPage` 에 합성 scope 를 넘겨 증명:

| # | 사실 | 결과 |
|---|---|---|
| 1 | 등호 scope `{domainId, creatorId}` → 내 행만·타 테넌트 내 행 제외 | ✅ |
| 2 | scope 값에 `In([u1,u2])` FindOperator → 목록 행만+테넌트 격리 유지 | ✅ |
| 3 | FindOperator scope 가 검색 where(ilike)와 AND 공존 | ✅ |
| 4 | 악의 값(`' OR 1=1 --`·`"; DROP TABLE …`)은 파라미터로만 전달 — 0건·테이블 생존 | ✅ |

→ **행 수준 RBAC 은 기존 scope 메커니즘의 순수 합성으로 성립하며 쿼리 계층 0041~0051 파리티를 깨지 않는다**(실행기 `applyWhere` 가 scope 를 최상위 `andWhere` 병합 — 기존 leaf 가 이미 FindOperator 객체리터럴 방식이라 동일 경로).

## 4. 기각

| 안 | 기각 사유 |
|---|---|
| 권한 체크를 각 컨트롤러/유스케이스에 개별 구현 | 흩어진 분기 = §3.2·§3.5 위반 — 단일 포트로 일원화 |
| menus.authority 를 permission key 목록으로 재정의 | 예약 형상(role 목록·기존 주석)과 다름 — 예약 그대로 소생이 비파괴·役割(메뉴=거친 입도)에 적합 |
| row_scope 를 SQL 조각/표현식 문자열로 메타 저장 | 인젝션 표면·검증 불가 — 키→코드 레지스트리(값 파라미터화)가 안전 |
| 행 권한을 WhereNode(조건 트리)로 주입 | scope 등호+FindOperator 맵으로 baseline 충분(실측) — 트리 필요 시 Contributor 가 후속 확장 |
| 권한 없는 버튼 = 비활성+툴팁 | 메뉴 숨김과 비일관·불필요 노출 — 숨김 채택(어드민 표준·§7.4) |
| 엔티티 단위 CRUD 권한(`data:<entity>:write`) | 4계층 합의 범위 밖 — 화면 authority+행 scope 가 baseline 커버. 후속 |
| grants 를 요청마다 DB 조회 | 매 요청 3테이블 join 비용 — read-through 캐시+쓰기 무효화(기존 패턴 동형) |

## 5. 死 메타 0 매트릭스 (구현 게이트)

| 예약 메타 | 소생 증명(it) |
|---|---|
| menus.authority | 역할 밖 메뉴 트리 제외 + 화면 메타/데이터 403 |
| menu_buttons.auth·menu_detail_buttons.auth(**정정: detail 쪽은 예약이 아니라 2026-06-11 신규 추가** — logic 만 있던 테이블에 varchar nullable 컬럼 추가·마스터와 대칭) | **정정(2026-06-11 독립검증): 화면 메타 응답 버튼 필터(서버 인터셉터·마스터+상세)로 소생 — it 증명 완료. requiredPermission 액션 403 은 buttons.auth 소비가 아니라 별개 계층(액션 실행 강제)이며 이 행의 소생 증명이 아니다.** 서버가 권한 밖 버튼을 걸러 보내므로 web 추가 숨김 작업 0(받은 버튼만 그림·s6 검수) |
| permissions.row_scope | 'own' 내 행만·Contributor In() scope·rowScope 없으면 기존 파리티 |
| creator_id/updater_id | insert/update 기록·AuthModule 미도입 시 null |
| users.status·locked_until | disabled/잠금 로그인 거부 |

## 6. 계약 영향 · L2 통보 메모 (발송 보류)

- RBAC 테이블·AuthorizationPort·Contributor/requiredPermission 옵션 = 순수 추가. **authority·auth 메타의 의미 전환(예약→강제)**: 값을 넣어둔 행이 있는 호스트가 AuthModule 을 켜면 그 시점부터 차단 시작 — 통보 문구에 포함(0052 §5 와 함께 1회 발송·도메인 중립).
