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

## 후속(2026-06-12) — Card 시스템 UI/UX 재설계

초기 구현은 섹션을 맨 나열하고(테두리 없는 휑한 그리드) placeholder 전용 폼(라벨 공중)이라 위계가 약했다.
근본 원인은 `ui/` 에 Card·Label 부재였다(ADR 0071 에서 신설). 그 위에 화면을 재구성한다 — **동작·백엔드
API·데이터 흐름은 전부 불변(순수 화면 재구성·死메타 0)**.

- **전체 Card 시스템**: 영역(계정·운영·도메인·역할·권한)마다 `Card`(Header 제목/설명 + Content). 섹션 맨
  나열 폐기. 메인은 계정(좌)·운영(우) 2단, 아래 도메인(super), 역할·권한 2단.
- **Label+Input 쌍**: 모든 폼 입력에 `Label`(htmlFor) 부착(placeholder 는 보조). 라벨 공중 해소.
- **공용 Select 통일**: native `<select>`(필터·레벨 변경·역할 부여)를 공용 `Select` 로 교체(위치 점프 없는
  앵커 드롭다운·일관 룩). 역할 부여 Select 는 선택 즉시 부여 후 리마운트 키로 placeholder 복귀.
- **계정 그리드**: 정렬 가능 컬럼(아이디·이름 클릭 토글·방향 아이콘)·hover·선택 하이라이트(blue 틴트+inset
  ring·솔리드 채움 금지 §7.3)·3상태(로딩·빈·에러).
- **역할 칩**: 솔리드 회색 → blue 틴트+테두리(또렷·§7.3).
- **권한 모달(0070)**: 더 큰 모달(max-w-4xl·max-h 70vh)·메뉴 트리 카드 배경으로 계층 또렷·격자 헤더 sticky·
  재조회 로딩 스피너. 낙관 토글·메뉴 트리 권위·super 전역/admin 숨김은 그대로(데이터·escalation 불변).
