# 0096 — 계정 관리 좌/우 grid 체크 패턴 (관리자 토글 + 도메인 배정 grid)

> 상태: 구현 완료(2026-06-14) · 날짜: 2026-06-14
> 기반: [0091 super 도메인 배정·버튼 플래그](0091-super-account-domain-assignment-and-button-flag-authority.md)·[0093 can() 게이팅](0093-can-gating-api.md)·[0095 운영 화면 권한 게이팅](0095-operational-screen-permission-gating.md)
> **계약 변경(§8.3): L1 신규 export 둘 — `buildServerGridProps`·`ServerGridControls` 의 `writeContractOverride` prop(둘 다 additive·순수 추가). 시드 헬퍼 시그니처·web 기존 공개 컴포넌트·메타 타입·HTTP 형상 불변. 인증 묶음(0052~) 합류, 추가 통보 항목 없음.**

## 맥락

계정 관리 화면(`/accounts`)을 커스텀 화면(좌 계정 그리드 + 우측 **편집 폼**)으로 재설계했다가, 그 우측을 라디오 편집 폼이 아니라 **좌/우 grid + 체크박스 패턴**으로 다시 잡는다. 이유:

- 커스텀 편집 폼(라디오·토글)은 이 프레임워크의 표준 표면(메타 grid — 공통코드·엔티티 관리와 동형)과 결이 달랐다. 같은 일을 grid 모양(편집 가능한 셀 + [저장])으로 표현하면 화면 간 일관·학습비용이 준다.
- 한 계정의 "무엇으로 만들지"(관리자 여부·소속 도메인)를 **두 grid의 체크 컬럼**으로 표현하면, 운영자가 익숙한 그리드 편집(클릭→체크→저장)으로 통일된다.

현황 확인(코드):
- 좌측 그리드 행 `AccountGridRow` 는 `level('normal'|'admin'|'super')`·`domainId` 를 이미 포함한다 — '관리자' 체크값은 `level≠normal` 로 파생(super 도 관리자 포함=체크)하고, 우측 배정의 현재 소속은 `domainId` 로 안다. **백엔드 추가·동작 변경 0**.
- 백엔드 동작은 전부 존재: `setAccountLevel`(super·escalation 0·자기강등 400)·`moveAccountToDomain`(super·이전 도메인 역할 끊김·타 도메인 404).

핵심 제약(설계 결정 근거):
- **서버 소스 그리드의 [저장]은 `grid_save_url`→bulk saveEntities 에 하드와이어**라, 전용 use-case 직통 저장은 주입 지점이 없었다 → L1 에 `writeContractOverride`(additive)를 더한다.
- **L1 그리드의 셀 lock 은 컬럼 단위, 편집 위젯은 행 맥락을 안 받는다** → "super 행만 토글 비활성"·"한 행만 체크(라디오)" 같은 per-row 동작을 제네릭 boolean 컬럼으로는 표현 못 한다. 이를 위해 L1 그리드에 행 단위 lock/단일선택 컬럼을 더하는 길은 **계약 표면 확대**라, 데모 화면을 위해선 채택하지 않고 **클라 검증가드**로 근사한다(아래 결정 2·3).

## 결정

### 1. 좌측 — 메타 서버 그리드 유지, '관리자' 체크박스 컬럼만 편집 + 전용 저장

- 좌측은 같은 서버 그리드(검색·정렬·페이징·하단 버튼). 컬럼: 아이디·이름·**관리자(boolean 체크)**·상태. 소속 도메인·권한레벨 컬럼은 빼고 우측 grid·좌측 토글이 맡는다(`domainId`·`level` 은 컬럼으로 표시 안 해도 행 값에 실려 초기값이 된다).
- 아이디·이름·상태는 **`readonly` 필드타입**(표시 전용)으로 두어 **편집 가능한 칸은 '관리자' 하나**다. '관리자' 표시값(`isAdmin`)은 화면 RSC 가 `level` 에서 파생해 행에 주입한다.
- [저장]은 일반 grid 저장이 아니라 **전용 use-case 직통** — 서버 그리드에 `writeContractOverride` 를 주입해, 변경된 행마다 `setAccountLevel('admin'|'normal')` 로 라우팅하고 성공 후 좌측을 재조회한다.

### 2. 권한레벨 super 독점 — 클라 검증가드(셀 에러 + 저장 차단)

- 권한레벨(=관리자 토글) 변경은 **super 독점**(`can('super')`). 비-super 의 변경·super 계정 행의 변경은 '관리자' 컬럼 `validate` 로 **저장 단계에서 막는다**(변경된 행만 검증 대상 → 막힌 행은 셀 에러로 보류, 나머지만 저장). super 계정 행은 체크된 채로 보인다(super ⊃ admin).
- 물리적 "토글 비활성"(행 단위 lock) 대신 검증가드를 쓴 것은 L1 그리드 계약을 안 늘리려는 의도적 선택(맥락의 제약). **클라 게이팅은 UX/안내 전용 — 서버가 최종 강제**(`setAccountLevel @RequireSuper`·escalation 0·자기강등 400 은 기존 백엔드·it 그대로).

### 3. 우측 — 도메인 배정 draft 그리드(단일선택 체크)

- 전체 도메인을 행으로 나열(체크·도메인명·설명). 도메인명·설명은 `readonly`, 체크만 편집. 선택 계정의 현재 소속 도메인 행만 체크해 보인다.
- 계정은 도메인 하나에만 속하므로 **단일선택**(라디오 의미) — 체크 컬럼 `validate` 가 변경 저장 시 "체크 정확히 1개"가 아니면 막는다. [저장]은 `moveAccountToDomain`(super 독점·이전 도메인 역할 끊김) 직통, 성공 후 좌측을 재조회한다.
- 도메인 생성/추가는 이 화면이 아니다(별도 도메인 관리) — 여기선 배정만. 비-super 는 도메인 이동 권한이 없어 현재 소속만 읽기로 보인다.

### 4. L1 — `writeContractOverride`(additive)

좌측에 서버 그리드를 두고 **저장만 전용 use-case 로 라우팅**하도록, `ServerGridControls`(=Grid `source='server'`)에 옵셔널 `writeContractOverride` 를 더한다. 주어지면 `grid_save_url` 기반 bulk 저장 대신 그 계약으로 [저장]을 처리한다(미지정=기존 경로·동작 불변). 좌측 그리드 props 조립은 0096 1차에서 추출한 `buildServerGridProps` 를 그대로 공유한다.

## 기각

- **L1 그리드에 행 단위 lock·단일선택 컬럼 추가**: super 행 물리적 비활성·우측 라디오를 스펙대로 충실히 구현하나, 공개 그리드 계약 표면을 데모 화면을 위해 넓힌다 — 검증가드 근사로 충분(서버가 최종 강제). 진짜 필요해지면 그때 일반 확장점으로.
- **백엔드 `AccountGridRow` 에 `isAdmin` 컬럼 추가**: `level` 파생으로 충분 — 백엔드 동작·HTTP 형상 변경 0 을 지킨다.
- **커스텀 편집 폼(라디오·토글) 유지**: 표준 메타 grid 패턴과 결이 달라 일관성·단순성에서 밀린다(맥락).

## 결과

- 死메타 0: 관리자 체크 저장 → 실제 레벨 토글, 도메인 체크 저장 → 실제 소속 이동·이전 도메인 역할 끊김, 둘 다 좌측 그리드에 반영. 커스텀 편집 폼(라디오) 잔재 0(grep).
- 백엔드 동작 변경 0 — 기존 super/admin it 이 레벨·도메인의 권한·경계를 그대로 증명(escalation 0·타 도메인 404·자기강등 400).
- 게이트 green: build·test 285·test:it 244·depcruise(261+123)·dist·demo:check(next build). **데모 시각 검증은 사용자 몫(§5.2)** — super 계정으로 좌측 '관리자' 토글→저장→반영, 우측 도메인 체크→저장→소속 이동 확인. super 행 토글·비-super 변경이 저장에서 막히는지(셀 에러) 확인.

## 계약(§8.3)

- `@metaframe/web` 신규 export: `buildServerGridProps`·`ServerGridControls` 의 `writeContractOverride` prop — 둘 다 순수 추가(기존 `GridScreen`·서버 그리드 동작 불변).
- per-row 체크 동작(행 단위 비활성·단일선택)은 데모 측 검증가드로 구현 — L1 그리드 계약 변경 0.
- 데모 화면 메타(accounts) 형상 변경은 데모 자산 — L1 시드 헬퍼·메타 타입·HTTP 형상 불변. 인증 묶음(0052~) 합류, 추가 통보 항목 없음.
