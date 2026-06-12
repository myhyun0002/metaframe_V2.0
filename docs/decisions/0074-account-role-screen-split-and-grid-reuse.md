# 0074 — 계정·역할 화면 분리 + 서버 그리드 재사용(다중선택)

> 상태: 채택(설계·코드 0) · 날짜: 2026-06-12 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md)
> 대체: [0069 통합 계정 관리 화면](0069-unified-account-management-screen.md) · 관련: [0067 그리드 스크롤 보존](0067-grid-scroll-preservation.md)·[0073 메뉴 단위 권한](0073-menu-scoped-permission-model.md)

## 맥락

0069 통합 계정 관리(`account-admin` 1화면)는 게이트는 green 이었으나 제품 요구(운영 화면 UX)를 못 맞췄다(실측):
1. 계정+운영+도메인+역할+권한을 **한 화면에 세로로 다 쑤셔넣음** — 운영자가 스크롤로 헤맨다.
2. 계정 목록이 **맨 `<table>`**(806줄 페이지의 L314~)이라 **페이징 0** — 계정 늘면 무한 세로.
3. (권한 모달은 0073 에서 별도 해결)

0069 §3 이 "계정 그리드는 단순 표(YAGNI)"로 정한 것이 결함의 출발점이다 — 운영 화면은 페이저·다중선택·일괄 액션이 필요하다.

## 결정

### 1. account-admin 폐기 → 계정 관리 / 역할 관리 두 메뉴

- **계정 관리**(`accounts`·`/accounts`·`@admin`): 계정 그리드 + 선택 계정 역할 매핑 + **도메인 그리드(super 구역·전환·운영자 지정)**. super 구역은 `isSuper` 게이트.
- **역할 관리**(`roles`·`/roles`·`@admin`): 역할 그리드 + 행 [권한 설정]→메뉴 권한 모달(0073) + 역할 생성.
- **역할↔사용자 매핑**은 계정 관리(계정 선택→역할 부여/회수). 역할→사용자 역방향 보기 YAGNI(후속).
- 기존 `account-admin` 데모 라우트·메뉴 폐기 — `RETIRED_MENU_PATHS` 에 `/account-admin` 추가·`cleanupRetiredScreens`. **fresh seed 필요(I-46 — 메뉴 행 create-only)**.

### 2. 서버 그리드 재사용 = GridChrome (맨 table 금지·§3.5)

- 계정·역할·도메인 목록을 **`GridChrome`(packages/web/components/data-grid/grid-chrome.tsx)** 로 렌더. 실측: rows/total/columns props 주입식이라 `resourceUrl` 비의존 — admin API(`/admin/accounts`·`/admin/roles`·`/super/accounts`·`/super/domains`) 결과를 **클라 쿼리(검색·정렬·페이징)** 로 슬라이스해 주입(master-detail 자식 그리드의 클라 쿼리 선례·STATUS 능력표).
- 얻는 것: 검색·정렬·페이저(`DataGridPagination` 1-N of N)·sticky 헤더·3상태·가로 스크롤 보존(0067) = baseline §7.0 B 전부. read-only(`writeContract` 미주입 → 드래프트/편집 머신 비활성).
- 클라 페이징은 목록이 도메인당 소규모라 충분(전수 로드 후 슬라이스). 대량 시 서버 페이징 전환은 후속.

### 3. 다중선택 = GridChrome 옵셔널 확장(additive)

- GridChrome 에 **옵셔널** `selection?: { selectedIds: Set<string>; onSelectionChange(ids): void }` 추가 — 선두 체크박스 컬럼 + 헤더 전체선택. 미주입 그리드는 **불변**(비파괴).
- 계정 그리드가 소비: **하단 액션바**(선택 기반 일괄 활성/비활성/잠금해제). 비번변경은 단건(선택 1건). 삭제는 YAGNI 보류.
- 역할/도메인 그리드는 단일 선택(행 클릭→권한 모달/도메인 운영).

## 기각

- **맨 `<table>` 유지(0069 §3)**: 페이징·정렬·3상태·스크롤 보존을 매 화면 재구현 = §3.5 위반·baseline 누락. GridChrome 재사용이 정답.
- **계정·역할용 새 경량 그리드 신설**: GridChrome 이 이미 props 주입식이라 그대로 쓸 수 있다 — 새 그리드는 중복(§3.5).
- **GridChrome 서버 페이징 강제(resourceUrl 필수화)**: admin API 는 `/data` 엔티티가 아니다. 클라 쿼리 주입이 자식 그리드 선례와 동형이고 소규모 목록에 충분.
- **다중선택을 계정 화면 로컬 구현**: 다른 운영 목록도 쓸 범용 기능 — 공개 그리드의 옵셔널 능력으로 일반화(§8.2).

## 계약 영향

- **`GridChrome.selection` = @metaframe/web 공개 컴포넌트 계약 추가 — 옵셔널·additive**(미주입 소비자 불변). 그 외 web 화면·`tenant-admin-client`(기존 함수 전부 존재) 재사용.
- 데모 라우트·데모 시드 메뉴(`account-admin`→`accounts`·`roles`)는 계약 표면 아님(apps/demo).
- **L2 통보**: GridChrome selection 옵셔널 추가는 인증+멀티테넌트 묶음(0052~0075) 합류 — 비파괴.

## 검증

코드 게이트(demo:check·web .mjs·depcruise) + 데모 시각(§5.2·사용자·fresh seed): 두 메뉴 분리·계정 그리드 검색/정렬/**페이징**/다중선택→하단 액션바 일괄·역할 그리드→권한 모달·super 도메인 구역.
