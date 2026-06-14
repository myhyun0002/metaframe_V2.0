# 0096 — 계정 관리 우측 편집 패널 (도메인 배정 모달 0091 흡수 · 레벨/도메인/활성 통합)

> 상태: 구현 완료(2026-06-14) · 날짜: 2026-06-14
> 기반: [0091 super 도메인 배정·버튼 플래그](0091-super-account-domain-assignment-and-button-flag-authority.md)·[0093 can() 게이팅](0093-can-gating-api.md)·[0095 운영 화면 권한 게이팅](0095-operational-screen-permission-gating.md)
> **계약 변경(§8.3): L1 신규 export `buildServerGridProps`(additive·순수 추가). 데모 화면 메타(accounts) 형상 변경은 데모 자산이라 L1 계약 무관. 시드 헬퍼 시그니처·web 공개 컴포넌트·메타 타입·HTTP 형상 불변. 인증 묶음(0052~) 합류, 추가 L2 통보 항목 없음.**

## 맥락

계정 관리 화면(`/accounts`)은 메타 master-detail(grid 템플릿 + left-right detail)이었다 — 좌측 계정 그리드, 우측 자식 그리드(선택 계정의 소속 도메인 1줄·읽기 전용). 계정 운영은 전부 그리드 하단 버튼이었다: 활성화·비활성화(즉시)·잠금 해제·비밀번호·역할(모달)·도메인 배정(super 전용 모달·0091).

문제가 둘이었다:
- **레벨 변경 동작이 화면에 없었다(死).** `setAccountLevel`(super 독점·escalation 0) 클라 함수와 백엔드(`/super/accounts/:id/level`)는 있는데, grid 화면에는 권한레벨이 표시 컬럼으로만 있고 바꾸는 UI 경로가 없었다 — 통합 화면 분리(0068~0070→accounts/roles) 과정에서 레벨 변경 UI가 빠졌다.
- **도메인 배정과 활성/비활성이 화면 곳곳에 흩어졌다.** 도메인은 별도 모달, 활성/비활성은 즉시 버튼, 레벨은 없음 — 한 계정의 "무엇으로 만들지"(레벨·소속·활성)가 한자리에 없었다.

현황 확인(코드):
- 좌측 그리드 행 `AccountGridRow` 는 이미 `domainId`·`level` 을 포함한다 — 우측 패널이 현재 소속·레벨을 행 값에서 바로 읽을 수 있어 백엔드 추가가 필요 없다.
- 백엔드 동작은 전부 존재: `setAccountLevel`(super)·`moveAccountToDomain`(super·이전 도메인 역할 끊김)·`updateAccount status`(accounts:update). 동작 변경 0.

## 결정

### 1. 계정 관리 화면을 커스텀 화면(좌 그리드 + 우 편집 패널)으로 재설계

- 메타 `accounts` 의 `template` 을 `grid`→`account-admin`(데모 커스텀 화면)으로, `detailLayout`·자식 detail 제거. `resourceUrl=/admin/accounts/grid` 는 유지(좌측 그리드 소스).
- 좌측: 같은 서버 그리드(검색·정렬·페이징·하단 버튼). 컬럼에서 **소속 도메인 제거** — 우측 패널이 보이고 바꾼다(`domainId`·`level` 은 행 값에 그대로 실려 컬럼으로 표시하지 않아도 초기값으로 쓴다).
- 우측: 선택 계정의 편집 폼. 권한레벨(라디오)·소속 도메인(라디오)·활성(토글)·[저장]. 행을 안 고르면 안내(3상태).

### 2. 권한 게이팅 — can() 재사용(0093·0095)

- 권한레벨·소속 도메인 = **super 독점**(`can('super')`). 비-super 에겐 읽기로 표시(disabled 라디오·도메인은 현재 소속 이름). 도메인 목록은 super 일 때만 받는다(admin 은 도메인 목록 권한 없음).
- 활성 토글 = `can('update')`(=`accounts:update`). 화면 진입 자체가 `accounts:*` 게이팅(0095). **클라 게이팅은 가시성/UX 전용 — 서버가 최종 강제**(레벨/도메인 super 독점·escalation 0·자기강등 400·타 도메인 404 는 기존 백엔드·it 그대로).
- [저장]은 **바뀐 항목만** 골라 반영한다: level→`setAccountLevel`, domain→`moveAccountToDomain`, status→`updateAccount`. 성공 후 `router.refresh` 로 좌측 그리드가 새 상태를 다시 받는다(낙관 초안→서버 진실 교체).

### 3. 흩어진 동작 흡수 — 도메인 배정 모달(0091) 폐기

- 도메인 배정 모달(`DomainAssignModal`)·`account-domain` 버튼·핸들러 폐기 → 우측 도메인 라디오로 흡수. 0091 의 super 독점·이전 도메인 역할 끊김은 그대로(같은 `moveAccountToDomain`).
- 활성화·비활성화 버튼·핸들러 폐기 → 우측 활성 토글로 흡수(중복 제거).
- **레벨 변경 死 소생** — 우측 권한레벨 라디오가 `setAccountLevel` 의 화면 경로를 되살린다.
- 비밀번호·역할 설정·잠금 해제 버튼은 유지(별 동작·역할 설정 모달은 그대로).

### 4. L1 — `buildServerGridProps` 공유 추출(additive)

좌측에 같은 서버 그리드를 두는 커스텀 화면이 grid 템플릿과 조립을 중복하지 않도록, `GridScreen` 이 만들던 `ServerGridControlsProps` 조립(한 페이지 fetch + 컬럼·검색 매핑)을 `buildServerGridProps(meta, searchParams)` 로 추출·export 한다. `GridScreen` 은 이를 호출하도록 바뀌고(동작 불변), 데모 커스텀 화면 RSC 도 같은 함수로 좌측 그리드 props 를 만든다.

## 결과

- 死메타 0: 우측 저장이 실제 레벨/도메인/활성을 바꾸고 좌측 그리드에 반영된다. 도메인 배정 모달·`account-domain`/`account-activate`/`account-deactivate` 핸들러·`AccountRef.domainId` 잔재 0(grep). 레벨 변경 死 소생.
- 백엔드 동작 변경 0 — 기존 super/admin it 이 레벨·도메인·활성의 권한·경계를 그대로 증명(escalation 0·타 도메인 404·자기강등 400).
- 게이트 green: build·test 285·test:it 244·depcruise(261+125)·dist·demo:check(next build). **데모 시각 검증은 사용자 몫(§5.2)** — super 또는 accounts 권한 보유 계정으로 좌측 행 선택→우측 레벨/도메인/활성 변경→저장→좌측 반영 확인.

## 계약(§8.3)

- `@metaframe/web` `buildServerGridProps` 신규 export — 순수 추가(기존 `GridScreen` 동작 불변).
- 데모 화면 메타(accounts) 형상 변경은 데모 자산 — L1 시드 헬퍼·메타 타입·HTTP 형상 불변. 인증 묶음(0052~) 합류, 추가 L2 통보 항목 없음.
