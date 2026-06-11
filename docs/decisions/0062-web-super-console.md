# 0062 — web: super 콘솔 + 활성 도메인 선택기 [L1]

> 상태: 채택 · **구현 완료(2026-06-12 — S5·코드 게이트)·데모 시각 검증 사용자 대기(§5.2)** · 날짜: 2026-06-12 · 스펙: [2026-06-12-b2b-multitenant](../specs/2026-06-12-b2b-multitenant.md)
> 관련: [0061 계정/권한 HTTP](0061-account-role-permission-http.md)(super 영역 API)·[0054 web 로그인](0054-web-login-and-guards.md)(apiFetch·셸)

## 1. 맥락

S4a 의 super 영역 HTTP(`/super/domains·active-domain·domain-admin`)를 web 으로 소비한다. 플랫폼 운영자가 도메인을 만들고 운영자를 지정하며, 어느 테넌트의 데이터를 볼지 셸에서 전환한다.

## 2. 결정

### ① 운영 클라이언트 = L1 lib `tenant-admin-client.ts` (apiFetch)

super·admin 영역 브라우저 함수를 한 곳(`packages/web/lib/tenant-admin-client.ts`)에 모은다 — `apiFetch`(CSRF 자동·401 로그인 이동)로 same-origin `/api/super/*`·`/api/admin/*` 를 친다. 실패면 서버 안내 문구를 담아 throw → 화면이 토스트로 보인다(§7.6). 서버가 권한·위임·테넌트 스코프를 최종 강제하므로 화면은 받은 것만 그린다.

### ② 활성 도메인 선택기 = 셸 상단바(super 만)

`TenantSwitcher`(L1 client) — 드롭다운을 처음 열 때 도메인 목록·현재 활성을 받아(super 가 드물어 매 페이지 선로딩 안 함) 3상태(로딩·빈·에러+재시도)로 그린다. 고르면 `POST /super/active-domain` 후 **전체 새로고침**(모든 RSC fetch 가 활성 테넌트로 다시 스코프). `AppTopbar` +`isSuper` prop(셸 RSC 가 `getMe().isSuper` 로 주입)으로 super 에게만 보인다. `AuthPrincipal` web 타입 +`isSuper`/`isAdmin`(셸이 운영 영역 노출을 가르는 신호).

### ③ super 콘솔 = 데모 직접 라우트

`apps/demo/web/(dashboard)/super-console/page.tsx`(client) — 도메인 목록·생성 폼·운영자 지정 폼(현재 활성 도메인 대상). 403 이면 super 전용 안내(빈 에러 아님). 사이드바 링크는 메뉴 시드(path=`/super-console`)로 — 직접 Next 라우트가 catch-all 엔진보다 우선해 렌더(template 미사용). **메타 메뉴 가시성은 role 기반이라 is_super 플래그와 안 맞아**, 메뉴는 authority=null(전원 노출)이고 페이지가 자체 403-게이트(데모 검증 수용). L1 공개 화면 컴포넌트화는 보류(성급한 계약 회피·데모로 먼저 검증).

### ④ 데모 시드 = super 1명 + 샘플 도메인 2개

`ensureUser({isSuper:true})` super(super/super1234) + `ManageDomains.create` 로 acme·globex(멱등 try/catch). `MANAGE_DOMAINS_USE_CASE`/타입 index.ts 공개(시드·super 콘솔 소비).

## 3. 기각

- **활성 선택기를 콘솔 페이지에만**: 전환은 어느 화면에서나 필요(전체 RSC 재스코프) → 상단바가 맞다.
- **super 콘솔을 메타 화면(catch-all 엔진)으로**: 폼·즉시 동작이 본질이라 직접 라우트가 단순·확실(메타 그리드 아님).
- **메뉴를 is_super role 로 게이트**: super 는 플래그지 role 이 아니라 메뉴 필터(role 기반)와 안 맞음 → 페이지 403-게이트로 대체.

## 4. 계약 영향

- `AuthPrincipal`(web `lib/api`) +`isSuper`/`isAdmin`(읽기 타입·L2 가 구성 안 함·additive). `AppTopbar` +`isSuper?` prop(optional·비파괴). `tenant-admin-client`·`TenantSwitcher` 신규 L1 공개 표면(순수 추가). `MANAGE_DOMAINS_USE_CASE` backend 공개(순수 추가). **인증/멀티테넌트 묶음에 합류·L2 통보는 사용자 지시 후**.

## 5. 검증

- 코드 게이트: backend build·test 244·test:it 195(불변)·depcruise 0·dist · **demo:check(web+service tsc) green** · web .mjs 46. **화면(브라우저)은 미확인** — 도메인 생성·전환(선택기)·운영자 지정·super 아님 403 안내는 데모 시각 검증(§5.2·사용자 아침)이 완료 조건.
- 데모 스모크(사용자 — http://localhost:4001·super/super1234): ① 상단바 활성 도메인 선택기 보임(admin/admin1234 로는 안 보임) ② /super-console 에서 도메인 목록(acme·globex)·생성 ③ 선택기로 acme 전환→화면 재로딩·활성 표시 ④ 운영자 지정(활성 도메인) ⑤ 일반/admin 으로 /super-console→전용 안내.
