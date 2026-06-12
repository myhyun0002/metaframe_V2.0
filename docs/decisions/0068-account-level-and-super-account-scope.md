# 0068 — 계정 권한레벨 설정 + escalation 경계 + super 전역 계정 스코프

> 상태: 채택(설계·코드 0) · 스펙: [2026-06-12 통합 계정 관리](../specs/2026-06-12-unified-account-management.md) · 기반: [0059 is_super/is_admin](0059-is-super-is-admin-and-active-domain.md)·[0060 위임 경계](0060-delegation-boundary.md)·[0061 계정/권한 HTTP](0061-account-role-permission-http.md)·[0064 플래그 단락](0064-account-flag-full-authority-and-menu-tokens.md)

## 맥락

B2B 멀티테넌트(0058~0064)는 계정 플래그(is_super/is_admin)·활성 도메인 전환·위임 경계까지 갖췄다. 통합 계정 관리 화면을 만들려면 운영자가 **계정의 권한레벨을 화면에서 바꾸고**, super 가 **전 도메인 계정을 한눈에 보는** 경로가 필요하다. 그런데:

- 계정 생성/수정 경로(`ManageDomainAccounts.createAccount/updateAccount`)는 plain 계정·이름/상태만 다룬다 — 플래그 설정 경로가 없다.
- `listAccounts` 는 현재 테넌트 계정만 본다 — super 도 활성 도메인 한 곳만. cross-domain 목록이 없다.
- admin 목록은 super 계정까지 전부 반환한다 — 도메인 운영자가 플랫폼 운영자를 보는 누수.

## 결정

### 1. 권한레벨은 플래그의 표현 계층 (새 컬럼 0)

`AccountLevel = 'normal'|'admin'|'super'` 를 `(isSuper, isAdmin)` 의 순수 매핑으로 둔다 — `levelOf`/`flagsForLevel`(단일 출처·분기 0). super 는 `isAdmin=true` 도 함께(super ⊃ admin·표현 일관). `users` 컬럼 변경 0 — level 은 와이어/UI 표현일 뿐이다.

### 2. 레벨 변경은 super 독점 (★escalation 0)

- `POST /super/accounts/:id/level`(@RequireSuper)만 플래그를 바꾼다. admin 은 레벨을 못 바꾼다.
- **근거**: 계정 플래그는 위임 가능한 permission 이 아니라 접근 계층 토큰(0064 단락)이다. admin 이 남을 admin/super 로 올리면 자기 권한 이상을 복제·상승시키는 escalation 이다. 0060 위임 경계는 permission 에만 적용되므로, 플래그 승격은 **super 독점**이 escalation 0 의 가장 단순·안전한 규칙이다(분기·판정 코드 0).
- super 의 레벨 변경도 **활성 도메인 스코프 안**(타 도메인 계정 404). super 는 전역 목록에서 도메인을 골라 전환한 뒤 운영한다.
- **자기 강등 금지**: `:id == principal.userId` 면 400(super 가 자기 super 를 떼 잠기는 사고 방지).
- 계정 생성(`POST /admin/accounts`)은 normal 고정 — admin 은 일반 계정만 만든다.

**기각안**:
- ⓐ admin 이 normal↔admin 토글: 도메인 운영자 자기복제·무한 증식·강등 분쟁.
- ⓑ admin 이 super 만 금지·admin 승격은 허용: 플래그는 grants 에 없어 "가진 것만" 판정이 별도 코드가 되고(복잡), 운영자 증식 위험은 그대로. 단일 규칙(super 독점)이 분기·위험 둘 다 최소.

### 3. super 전역 계정 스코프 + admin 목록 super 숨김

- `GET /super/accounts`(@RequireSuper·cross-domain) — 전 도메인 계정 + `domainId`·도메인명(`SuperAccountView`). 선택 `?domainId=` 필터. cross-domain 읽기는 `AuthAccountStore` 의 **명시적 별도 메서드**(`findAllUsersAcrossDomains`)로 격리 — 테넌트 스코프 기본을 깨지 않고 우발 누수 차단(0061 `DomainRegistry` cross-domain 동형).
- `GET /admin/accounts` 는 **super 계정 숨김**(`isSuper===true` 제외·`toAccountView` 직전 필터). 도메인 운영자가 플랫폼 운영자를 보거나 건드리지 못한다. admin 끼리는 보인다(같은 도메인 운영자). **동작 변경(응답 축소)** 이라 it 기대값 갱신·L2 메모 명시.

### 4. 계정 운영 — 비번 리셋·잠금 해제

- `POST /admin/accounts/:id/password`(@RequireAdmin·자기 도메인) — 정책 검사 후 해시(별도 `resetPassword` — `ensureUser` 는 비번 안 덮음). super 도 활성 도메인에서 동일.
- 잠금 해제 = `updateAccount` patch `unlock?:true` → `failedLoginCount=0`·`lockedUntil=null`. 활성/비활성은 기존 `status`(0061).

## 계약 영향

전부 비파괴 additive(신규 HTTP·저장소 메서드·`SuperAccountView` 타입). 단 **admin 목록 super 숨김**은 응답 축소(동작 변경) — escalation 차단 의도, 라이브 영향 최소(admin 이 super 를 보면 안 됨). L2 통보는 인증+멀티테넌트 묶음(0052~0070) 합류·이전 메모에 super 숨김 명시.

## 검증

- 순수: `levelOf`/`flagsForLevel` 단위.
- it: admin 레벨 변경 403·super 200·자기강등 400·타도메인 404·super 전역 목록(도메인 동반)·admin 목록 super 숨김(admin 끼리 보임)·비번 리셋 후 재로그인·잠금 해제 후 로그인. **기존 test:it 209 파리티 + admin 목록 super 숨김 케이스만 기대값 갱신.**
