# 0061 — 계정/역할/권한 HTTP (admin·super 영역) + 세션 키 테넌트 비의존 정정 [L1]

> 상태: 채택 · **구현 완료(2026-06-12 — S4a super 영역·S4b admin 영역)** · 날짜: 2026-06-12 · 스펙: [2026-06-12-b2b-multitenant](../specs/2026-06-12-b2b-multitenant.md)
> 관련: [0059 is_super/is_admin](0059-super-admin-scope-safety.md)·[0060 위임 경계](0060-delegation-boundary.md)·[0052 인증 세션](0052-auth-session-account.md)(세션 키 — §3 정정)

## 1. 맥락

S2(플래그·전환 게이트)·S3(위임 경계 use case)를 HTTP 로 노출한다. 두 영역: **super 영역**(is_super — 도메인 cross-domain 관리·전환·운영자 지정)과 **admin 영역**(is_admin — 자기 도메인 계정/역할/권한 관리·위임 검사). S4a 에서 super 영역을 먼저 내고, 그 과정에서 세션 키의 테넌트 의존 버그를 실측·정정했다.

## 2. 결정 — super 영역 (S4a·구현 완료)

### ① 도메인 관리 = cross-domain 의 유일한 합법 지점

`ManageDomainsUseCase`(platform)+`DomainRegistry` out-port+`TypeOrmDomainRepository`. **domains 는 멀티테넌트 루트(테넌트 레지스트리)라 테넌트 스코프가 아니다** — 이 포트만 cross-domain 으로 도메인을 열거/생성한다(그 외 모든 데이터는 활성 테넌트로만 스코프·0058·0059). 헥사고날: 응용은 ORM 을 모르고 포트로만 닿는다(`application-no-adapter` 규칙 준수).

### ② SuperController(`/super`·클래스 @RequireSuper)

- `GET /super/domains`·`POST /super/domains`(이름 중복 미리 안내 400) — 도메인 목록/생성.
- `GET/POST /super/active-domain` — 활성 전환(존재 검증 추가: 없는 도메인 400).
- `POST /super/domain-admin` — **활성 도메인에 운영자 지정**: `admin` 역할(전 권한)+is_admin 계정 보장+역할 부여(ManageAuthAccounts 멱등 재사용). super 는 위임 면제(0060)라 신생 도메인 운영자에게 전 권한을 줄 수 있다 — 도메인 부트스트랩의 단일 지점. 활성 도메인 스코프 그대로(우회 0).
- argon2 재사용(ensureUser 가 해시)·CSRF/AuthGuard 공통.

## 3. 정정 — 세션 키 테넌트 비의존 (0052 §1 키 형식 정정·★실측)

**버그(실측)**: `RedisSessionStore` 키가 `auth:{tenant.domainId()}:sess:{sid}` 였다. 세션 미들웨어는 테넌트 바인딩 *전*에 돌아(닭-달걀: 테넌트는 세션을 읽어야 안다) READ 키=폴백(기본 도메인)인데, 세션 SET 은 응답 끝(활성 테넌트 ALS 안)이라 WRITE 키=활성 도메인이다. active≠기본이면 read/write 키가 갈려 **super 의 도메인 전환이 다음 요청에 영속되지 않았다**(전환이 조용히 유실). super-domains it 스파이크가 이를 드러냈다.

**격리 누수 아님**: 빗나간 write 는 활성 네임스페이스에 고아 항목을 만들 뿐 reads(항상 폴백 키)는 그걸 읽지 않는다 — cross-tenant read 0·fail-safe(전환 유실=이전 스코프 유지). 함수 버그다.

**정정**: 키를 **테넌트 비의존** `auth:sess:{sid}` 로 바꾼다. sid 가 전역 유일이라 테넌트 스코프는 원래 무의미했고(세션 mw 가 바인딩 전에 돌아 늘 폴백), 요청-해석 테넌트와 양립하는 유일한 길이다. 테넌트 바인딩은 세션 페이로드의 `domainId` 가 담당한다. `RedisSessionStore` 가 `TenantContext` 의존을 버린다. **0052 §1 의 키 형식(`auth:{domainId}:sess:{sid}`) 기재를 이 키로 정정**한다(운영 데이터 0·세션 ephemeral·마이그레이션 0).

## 4. admin 영역 (S4b·구현 완료)

`AdminController`(`/admin`·클래스 @RequireAdmin)가 단일 in-port `ManageDomainAccountsUseCase`(0060 확장)를 거친다 — 컨트롤러는 입력 검증·라우팅만, 판정·쓰기는 유스케이스 하나가 맡는다.

- **읽기**(테넌트 스코프): `GET /admin/accounts`(★자격 해시 비노출 — `AccountView`)·`/admin/accounts/:id/roles`·`/admin/roles`·`/admin/permissions`.
- **생성**(위임 무관·테넌트 스코프): `POST /admin/accounts`·`/admin/roles`·`/admin/permissions`(ManageAuthAccounts 멱등 재사용). 권한 생성이 위험하지 않은 이유 = 만든 권한도 위임 규칙상 자기가 가져야 남에게 줄 수 있어 escalation 0.
- **위임 경계 부여**(0060): `POST /admin/roles/:id/permissions`(권한 ∈ 부여자)·`POST /admin/accounts/:id/roles`(역할 권한 전부 ⊆ 부여자) — 초과면 403.
- **회수**(de-escalation·검사 없음): `DELETE /admin/roles/:id/permissions/:key`·`/admin/accounts/:id/roles/:roleId` — grants 캐시 무효화 동반. 대상 역할이 자기 도메인 밖이면 404.
- **상태**: `PATCH /admin/accounts/:id`(이름·status active|disabled). 저장소 +findAllUsers·findAllRoles·rolesOfUser·updateAccountProfile·removeRolePermission·removeUserRole.

## 5. 계약 영향

- `ManageDomainsUseCase`·`DomainRegistry`·`TypeOrmDomainRepository` 신규(platform internal — SuperController 가 주입). `SuperController` HTTP `/super/*` 순수 추가.
- **세션 키 형식 변경**: 0052 §1 정정 — 내부 영속 키(계약 표면 아님)·운영 데이터 0. 인증 묶음(0052~0054+0058~0061) L2 미발송이라 라이브 영향 0.
- `EnsureUserInput`/`NewUserAccount` +isSuper/isAdmin(0059·비파괴). 전부 인증 묶음에 합류해 1회 통보(사용자 지시 후).

## 6. 실측

- super it 스파이크(HTTP): 도메인 생성·목록·중복 400·전환 존재 검증·운영자 지정(is_admin·admin 역할 실측)·일반 사용자 super 영역 403. **★세션 키 정정으로 super 전환이 다음 요청에 영속됨을 실측**(정정 전 유실).
- admin it 스파이크(HTTP): 계정 목록(해시 비노출)·생성·권한 부여 위임 200/403·역할 부여 위임 403/200·회수 라운드트립·일반 사용자 admin 영역 403.
- test:it 178 파리티 불변(→195=178+S1 2+S2 3+S3 5+S4a 3+S4b 4).
