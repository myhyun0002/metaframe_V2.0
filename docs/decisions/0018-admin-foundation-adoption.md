# ADR 0018 — 어드민 UI 파운데이션 채택: Next+shadcn 스타터 흡수

- 상태: 채택됨
- 날짜: 2026-06-03
- 관련: [어드민 파운데이션 스펙](../specs/2026-06-03-admin-foundation.md), [0017 프론트엔드 도입](0017-frontend-introduction-tokens-wiring.md), [CLAUDE.md §7 UI/UX 절대 원칙](../../CLAUDE.md), [ARCHITECTURE §4](../../ARCHITECTURE.md)

## 맥락

ADR 0017 로 손수 만든 v1 `web/` 는 "읽기 전용 랭킹 테이블 한 장"이라 셸·메뉴·테마가 없는 깡통이다. 목표는 **한 번 토대를 깔면 그 위에 화면을 손쉽게 찍어내는** 본격 어드민 사이트다. 사용자가 [vue-vben-admin](https://github.com/vbenjs/vue-vben-admin)(Vue3+shadcn) 같은 종합 어드민 프레임워크를 원했으나, 우리 스택은 Next.js/React 로 고정(§4)이라 그대로 못 가져온다.

손으로 vben 을 클론하는 것은 수년치 작업 재발명이다. React/Next 진영엔 같은 급의 **shadcn 기반 어드민 스타터**가 이미 성숙해 있다. 검증 결과 **Kiranism/next-shadcn-dashboard-starter** 가 우리 스택과 정확히 일치한다(MIT · Next16+React19+Tailwind4+shadcn · App Router · 6.5k★).

## 결정

### ① 파운데이션 = Kiranism/next-shadcn-dashboard-starter 를 "우리 코드로 흡수·소유"

- 라이브 의존이 아니라 **코드를 우리 `web/` 로 가져와 소유**한다(shadcn 철학: 컴포넌트가 내 repo 에 산다). MIT 라이선스 고지는 유지.
- **취한다**: 앱 셸 레이아웃 · 사이드바+메뉴(RBAC 필터링 구조) · DataGrid(검색·필터·페이지네이션·그리드 내부 스크롤·sticky 헤더) · 테마 시스템 · ⌘K 커맨드 팔레트 · 토스트/알림 · 3상태·에러/404 패턴 · 반응형·접근성.
- **버린다**(죽은 무게 금지, §3.2): Clerk 인증(외부 SaaS — 우리는 로컬·1인) · 빌링 · 칸반·챗·차트 등 데모 페이지.

### ② 우리 정체성(색·폰트)을 입힌다

- 스타터 기본 테마가 아니라 **우리 토큰**으로 렌더: 포인트 `#2563eb`(blue-600)/hover `#1d4ed8` · radius `0.625rem` · 폰트 **Pretendard**. ADR 0017 의 토큰 결정을 그대로 계승, 스타터 테마 토큰(`globals.css` `@theme`)에 적용. 토큰 단일 출처(§7.1) 유지.

### ③ 백엔드 배선·경계

- 데이터는 우리 NestJS HTTP API(`GET /recommendations/brands`)만 소비(§7.2). **백엔드 `src/` 변경 0.** dev↔API 는 ADR 0017 의 Next rewrites 프록시 + RSC 서버 fetch 계승. 인터랙티브 그리드는 클라이언트 컴포넌트(정렬·검색·페이징 클라이언트 처리, 현재 90행 규모에 적합).

### ④ ADR 0017 과의 관계: 계승 + 대체

- **계승**: 위치(`web/`), 토큰 정체성, dev↔API 연동, 프론트=공개 API만 소비 경계.
- **대체**: 0017 의 손수 만든 최소 셸·`brand-ranking-table`·`page`·primitives 는 스타터 흡수본으로 교체된다(랭킹 화면은 새 DataGrid 위로 이식). 0017 은 폐기가 아니라 이 ADR 의 전신.

### ⑤ deferred (정의는 baseline 스펙에 박힘, 빌드는 이후)

- **인증/계정/권한**: 로그인 화면(껍데기)은 서지만 실제 로직·세션·RBAC 강제는 별도 빌드(트리거: 멀티유저·외부배포). Clerk 자리엔 최소 우회.
- **설정 레지스트리**(메뉴·칼럼·용어 DB+Redis): 이번엔 메뉴·칼럼·용어를 **config 객체로 분리**만 한다(나중에 DB 소스로 무변경 교체). 새 백엔드 모듈+Redis 배선은 별도 빌드(트리거: 2번째 화면/용어 관리 필요).

## 결과

- `web/` 가 깡통 → **본격 어드민 셸**(메뉴·테마·⌘K·DataGrid·404·토스트·반응형·우리 색/폰트)로 격상. 이후 새 화면 = "DataGrid + config + 셸 조립"이라 손쉽게 찍어낸다.
- 백엔드 코드·테스트·depcruise·빌드 변경 0.
- 사이트 필수 요건(A~J)은 [baseline 스펙](../specs/2026-06-03-admin-foundation.md)에 정의·매핑. 인증·설정 레지스트리는 "필수·빌드 deferred"로 보장.

## 대안 / 기각

- **vben 손수 클론**: Vue 스택 + 수년치 재발명. 기각.
- **범용 UI 프레임워크 선(先)구축**: 화면 1개 단계에서 "어느 프로젝트든" 일반화는 추측 과설계(§3.2). 재사용은 반복을 본 뒤 추출. 기각 → 이 프로젝트 안에 파운데이션을 만들고 2번째 프로젝트가 생기면 공통부 추출.
- **Refine(프레임워크)**: 데이터 프로바이더·access-control·CRUD 생성은 강력하나 클라이언트사이드(RSC 미지원, §7.1 충돌)+프레임워크 종속. 기각.
- **맨손 계속**: 스타터가 주는 셸·그리드·테마를 재발명, 가장 느림. 기각.
