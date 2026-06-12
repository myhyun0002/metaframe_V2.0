# 0069 — 통합 계정 관리 화면 (domain-admin 폐기 · super-console 흡수)

> 상태: 채택(설계·코드 0) · 스펙: [2026-06-12 통합 계정 관리](../specs/2026-06-12-unified-account-management.md) · 대체: [0062 super 콘솔](0062-web-super-console.md)·[0063 domain admin 화면](0063-web-domain-admin-screen.md)

## 맥락

B2B 멀티테넌트 web(0062·0063)은 도메인 관리(domain-admin·@admin)와 super 콘솔(super-console·@super)을 **두 개의 별도 데모 라우트**로 만들었다. 운영자 입장에서 계정·역할·권한·도메인이 두 화면에 흩어져 있어, 계정 하나를 운영하려면 화면을 오간다. L2 운영 화면의 UX(좌 계정 그리드·우 도메인·권한 모달)를 본떠 **하나의 계정 관리 화면**으로 합친다.

## 결정

### 1. 메뉴 1개로 통합 — `account-admin`(@admin)

domain-admin·super-console 두 데모 라우트를 폐기하고 `(dashboard)/account-admin` 하나로 재편한다. authority `@admin`(admin·super 진입, 일반 숨김+페이지 403). super 전용 구역은 페이지 안에서 `isSuper` 게이트.

### 2. 레이아웃 — L2 UX 구조 차용(콘텐츠 아님)

- **좌**: 계정 그리드 — 로그인ID·이름·권한레벨 배지·상태(활성/잠금). 상단 검색(로그인ID/이름)+권한레벨 필터(전체/일반/admin/super). 하단 운영 버튼(추가·활성/비활성·잠금해제·비번변경·역할 매핑).
- **우(super 만)**: 도메인 목록(생성·전환·운영자 지정) — super-console 흡수. admin 은 현재 도메인 표시만.
- **선택 계정 패널**: 권한레벨 변경(super)·역할 부여/회수.
- **역할 구역**: 역할 목록·생성. 역할 선택 → 권한 모달(0070).
- TenantSwitcher(상단바·super 활성 도메인 전환)는 전역 셸 기능이라 유지.

> **L1 도메인 중립**: 계정 그리드 컬럼은 `users` 스키마(로그인ID·이름·레벨·상태)로만. L2 의 사용자 속성(이메일·언어 등)은 0 — L1 `users` 에 그 컬럼이 없고, 추가하지 않는다. 차용은 격자/모달의 *구조*뿐이다.

### 3. 기존 자산 재사용

- `tenant-admin-client`(0062·0063) 함수 + 신규(전역 목록·레벨 변경·비번·잠금, 0068).
- `crud-matrix.ts`(0066) → 메뉴 권위로 발전(0070).
- 계정 그리드는 단순 표(엑셀 그리드 아님 — 운영 표라 행 선택·버튼이면 충분·YAGNI). 검색/필터는 클라이언트(목록이 도메인당 소규모).

## 계약 영향

데모 라우트는 계약 표면 아님(apps/demo). `tenant-admin-client` 함수 추가는 비파괴 additive. 데모 시드 메뉴 변경(domain-admin/super-console → account-admin)은 계약 아님. **0062·0063 을 대체**하나 백엔드 API(`/super/*`·`/admin/*`)는 그대로 재사용(화면만 통합).

## 검증

코드 게이트(demo:check·web .mjs·depcruise) + 데모 시각 검증(§5.2·사용자) — 통합 화면 좌/우 구역·검색/필터·운영 버튼·super 도메인 구역·역할 모달 진입.
