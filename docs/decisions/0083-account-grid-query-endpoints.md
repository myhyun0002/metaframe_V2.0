# 0083 — 계정 grid-query 엔드포인트 (계정 관리 메타 master-detail 소스)

> 상태: 채택 · 날짜: 2026-06-13 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md)
> 기반: [0074 계정·역할 화면 분리](0074-account-role-screen-split-and-grid-reuse.md) · 관련: [0058~0064 멀티테넌트]

## 맥락

계정 관리 화면을 메타 주도 master-detail(`grid` 템플릿)로 전환하려면, 마스터 그리드가 **`resourceUrl` 을 grid-query 프로토콜(filters/sort/dir/page/size → `{items,total}`)로 치는 서버 그리드**여야 한다(실측 — `grid-screen.tsx`/`master-detail.tsx`). 그런데 계정은 admin/super HTTP API(`/admin/accounts`·`/super/accounts`)가 **flat JSON 배열**을 돌려줘 grid-query 를 말하지 않는다. 자식("소속 도메인")도 master 행 `:id` 로 조회하는 계약(`fetchDetailRows`)이 필요하다.

## 결정

### 1. 신규 grid-query 엔드포인트 2종 (admin 영역)

- **`GET /admin/accounts/grid?q/sort/dir/page/size`** → `GridPage<AccountGridRow>` — 계정 관리 마스터 그리드 소스.
- **`GET /admin/accounts/:id/domain`** → `AccountDomainRow[]`(1줄) — 선택 계정의 소속 도메인(master-detail 자식).

둘 다 `@RequireAdmin`(super 는 isAdmin 동반이라 통과). 자격 해시는 응답에 절대 담지 않는다.

### 2. 스코프 = 뷰어 권한레벨로 분기 (active-domain admin · cross-domain super)

`accountsGrid` 는 현재 principal 의 `isSuper` 로 분기한다:
- **admin**: 자기(활성) 도메인 계정만 — super 계정 숨김(escalation 차단·`listAccounts` 와 동일 규칙). 전부 활성 도메인 소속.
- **super**: 전 도메인 계정(`ManageSuperAccounts.listAllAccounts`) — 각 행에 소속 도메인(domainId+이름) 동반.

소속 도메인 이름은 `ManageDomains.list`(cross-domain 레지스트리)로 id→이름 매핑한다. auth 가 platform 의 `MANAGE_DOMAINS_USE_CASE` in-port 를 쓰는 선례는 `SuperController` 에 있다(모듈 경계 위반 아님 — in-port 호출).

### 3. 인메모리 grid-query (store/SQL 무수정)

검색·정렬·페이징은 공유 순수 함수 `applyGridQuery` + 화이트리스트(`GridQueryOptions`)로 **인메모리** 적용한다. 계정 목록은 도메인당 소규모라 전수 로드 후 슬라이스가 충분하다(master-detail 자식 그리드의 클라 쿼리 선례와 동형). 대량 시 SQL 푸시다운 전환은 후속. → store/SQL 변경 0(안전·파리티 불변).

## 기각

- **admin 엔드포인트를 grid-query 로 일반화(/data 처럼)**: 계정은 동적 엔티티가 아니라 auth users 테이블·특수 연산이 많아 제네릭 경로에 안 맞는다. 전용 읽기 메서드가 정합.
- **super cross-domain 제거(active-domain 통일)**: 사용자 확정(#3 "super=전 도메인")과 어긋남. 분기 유지.
- **SQL 푸시다운 그리드**: 소규모 목록에 과함(YAGNI) — 인메모리로 충분.

## 계약 영향

- **비파괴 additive**: `GET /admin/accounts/grid`·`GET /admin/accounts/:id/domain`(신규 HTTP)·`AccountGridRow`·`AccountDomainRow`(use-case 타입). 기존 `/admin`·`/super`·`AccountView`·시드 형상 불변.
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0083) 합류 — 도메인 중립·발송 사용자 지시 후.

## 검증

it(`admin-accounts.int-spec`): 그리드가 자기 도메인 계정을 한 페이지로(레벨·소속 도메인 동반·해시 비노출)·검색(loginId)·정렬·페이징·자식이 소속 도메인 1줄·일반 사용자 403(그리드·자식 포함). 게이트: build·test 280·test:it 227·depcruise·dist green.
