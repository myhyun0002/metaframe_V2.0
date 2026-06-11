# 0054 — web 로그인·가드: 로그인 화면 + 401 리다이렉트 + 쿠키/CSRF 배선 + 권한 숨김 [L1]

> 상태: **구현 완료(2026-06-12·s6)** · 날짜: 2026-06-11 · 스펙: [2026-06-11-auth-rbac](../specs/2026-06-11-auth-rbac.md) §5
> 관련: [0052 인증·세션·계정](0052-auth-session-account.md)·[0053 RBAC](0053-rbac-four-layers.md)

## 1. 맥락

백엔드 세션 인증(0052)·RBAC(0053)을 @metaframe/web 이 소비한다 — 로그인 화면·미인증 처리·쿠키/CSRF 배선·권한 기반 숨김. 전부 화면 본질이라 **구현 시 데모 시각 검증 필수(§5.2)**.

## 2. 결정

### ① 로그인 화면 `/login` (공개 라우트)

아이디/비번 폼 — 로딩(버튼 스피너+비활성)·실패 3요소 안내(§7.6·문구는 messages.ts 단일 출처)·성공 시 `next` 파라미터 경로 복귀. 디자인은 기존 토큰·공통 컴포넌트만(§7.1).

### ② 미인증 처리 = fetch 401 기반 리다이렉트 (Next 미들웨어 기각)

- RSC 데이터 fetch 가 401 이면 `redirect('/login?next=…')` · 브라우저 fetch 401 이면 로그인 이동 — 401 처리를 fetch 공통 헬퍼 한 곳에(§3.5).
- **Next 미들웨어 기각**: 세션 검증은 백엔드만 가능 — 미들웨어에서 백엔드 검증 호출은 전 라우트에 왕복 1회 추가인데, RSC 데이터 fetch 가 이미 백엔드를 치므로 그 401 로 충분(중복 제거).

### ③ 쿠키 배선 = RSC 전달 + same-origin 프록시 유지

- RSC 읽기(절대 URL): `next/headers` `cookies()` 를 fetch `Cookie` 헤더로 전달 — 단일 fetch 헬퍼에 일원화.
- 브라우저 쓰기: 기존 `/api/*` rewrites 프록시 유지 — same-origin 이라 쿠키 자동 동봉·Set-Cookie 통과·SameSite 충돌 0(기존 배선 변경 최소).

### ④ CSRF 헤더 = 쓰기 클라이언트 단일 지점

`GET /auth/me` 의 csrfToken 을 받아 쓰기 fetch(admin-api 등) 공통 지점에서 `X-CSRF-Token` 헤더로 동봉. 화면 코드 개별 처리 0.

### ⑤ 권한 UI = 숨김 (서버가 필터)

- 메뉴: 서버가 트리에서 이미 필터(0053) — web 추가 작업 0.
- 버튼: **정정(2026-06-12 구현 실측) — web 숨김 로직 0**. 버튼 가시성은 s5(2026-06-11)에서 서버측으로 옮겼다: auth 모듈의 화면 메타 인터셉터가 `GET /menus/screen` 응답의 buttons·details[].buttons 를 grants 권한 키로 걸러 보낸다(메뉴 트리 필터와 동형·auth=null 항상 노출·미도입=전체 버튼 파리티). web 은 받은 버튼만 그리므로 toGridButtons 단계의 grants 숨김은 구현하지 않는다(설계 당시 ⑤의 web 숨김안은 서버 필터로 대체됨).
- 계정 메뉴: 셸(layout RSC)이 `getMe`로 principal 을 받아 AppTopbar 에 주입 → 이름 + 로그아웃(POST /auth/logout 후 /login). 인증 미도입(getMe=null)이면 데모 표기로 폴백.

### 구현 메모 (2026-06-12·s6)

- 미인증 일원화: RSC 단일 헬퍼 `serverFetch`(packages/web/src/lib/api.ts)가 들어온 요청 쿠키를 `headers().get('cookie')`로 백엔드에 전달하고 401 이면 `redirect('/login?next=…')`. 화면 데이터 읽기(getScreenMeta·getGridPage)는 nextPath 로 복귀 경로를 싣고, 셸 회복형 읽기(getMenuTree·getCodeMap·getCodeGroups·getMe)는 401 도 빈 값으로 떨어진다(리다이렉트 0 — 본문 데이터 fetch 가 게이트). **Next 미들웨어 STUB(packages/web/src/middleware.ts)는 제거**(②의 기각 결정을 코드에서도 확정).
- CSRF/401 쓰기 일원화: `lib/auth-client.ts`의 `apiFetch`가 쓰기에만 `GET /api/auth/me`의 csrfToken 을 `X-CSRF-Token`(`csrfHeaders` 순수 함수)으로 동봉·401→로그인·CSRF 403 토큰 재발급 1회 재시도. admin-api 28건이 이 한 곳을 거친다. 인증 미도입 호스트는 /auth/me 404→토큰 빈값→헤더 0(파리티).
- 순수 로직: `lib/auth/auth-logic.ts`(빈입력 검증·실패 상태→키 매핑·csrf 쓰기 헤더) — messages 의존 0(메시지 단일 출처와 분리해 .mjs 테스트 가능, web .mjs +5).

## 3. 기각

| 안 | 기각 사유 |
|---|---|
| Next 미들웨어 전역 가드 | 세션 검증 불가(쿠키 존재 ≠ 유효)·백엔드 왕복 중복 — fetch 401 일원화가 단순·정확 |
| 토큰을 localStorage/JS 쿠키로 | HttpOnly 위반 — XSS 시 세션 탈취. 서버 세션 쿠키 유지 |
| 버튼 비활성+툴팁 | 0053 ④ 기각과 동일(숨김 일관) |
| 로그인 화면을 소비 앱 몫으로 | baseline H 는 L1 자산(§7.0) — 셸·404처럼 L1 이 기본 제공·소비 앱은 재정의 가능(§8.4) |

## 4. 계약 영향 · L2 통보 메모 (발송 보류)

- 로그인 화면 컴포넌트·fetch 헬퍼(쿠키/CSRF/401)·계정 메뉴 props = **@metaframe/web 공개 표면 순수 추가**. 기존 컴포넌트 props 비파괴.
- 단 소비 앱이 인증을 켜면: 읽기 fetch 에 쿠키 전달 헬퍼 적용·쓰기에 CSRF 헤더 필요 — 적용 절차는 스펙 §5·§8 가이드(0052 통보에 합본·도메인 중립).
- **데모 시각 검증(§5.2)**: 로그인→리다이렉트→메뉴/버튼 가시성(서버 필터)→로그아웃 시나리오는 구현 슬라이스 s6(2026-06-12 구현)에서 데모 호스트로 확인한다 — 코드 게이트 완료, 데모 시각 스모크는 사용자 확인 대기.
