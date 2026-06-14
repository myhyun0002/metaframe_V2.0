# 0097 — 계정 관리·도메인 배정 메타화: 전용 저장의 bulk 팬아웃 + radio 필드타입

> 결정: 계정 관리 운영 화면을 **커스텀 화면에서 내장 master-detail 템플릿 + DB 메타**로 되돌린다. "표시는 메타·저장은 전용"이라는 긴장을 **표준 bulk 엔벨로프를 받아 전용 use-case 로 팬아웃하는 백엔드 엔드포인트**로 푼다 — 프론트 커스텀 0.
> 직전: [ADR 0096](0096-account-admin-right-edit-panel.md)(커스텀 화면 + `writeContractOverride`)을 이 결정이 되돌린다. 스펙: [2026-06-14-meta-native-account-admin](../specs/2026-06-14-meta-native-account-admin.md).
> 상태: **구현 완료**(2026-06-14·s1~s3) — 백엔드 전용 저장 3종·radio 필드타입·데모 master-detail 시드. 死메타0 it + fresh seed 메타 정합 실측. 화면 시각 검증만 사용자 몫(§5.2).

## 맥락

ADR 0096 은 계정 관리를 커스텀 화면(`account-admin` 템플릿 + 컴포넌트 3종 + `writeContractOverride` prop)으로 만들었다. 유일한 이유는 저장이 일반 grid 의 bulk `saveEntities`(`grid_save_url`)로 안 되고 전용 use-case(`setAccountLevel`·`moveAccountToDomain`·`updateAccount`)를 거쳐야 했기 때문이다. 그 결과 우측 도메인 배정 그리드 컬럼이 코드에 하드코딩됐고, 화면 전체가 메타 밖으로 이탈했다.

사용자 확정 요구: 커스텀 금지. 공통코드 관리(master-detail)처럼 계정 관리·도메인 배정도 **내장 템플릿 + DB 메타**로만.

## 결정

### 1. 전용 저장의 메타화 (핵심)

표준 grid/master-detail 이 이미 보내는 bulk 엔벨로프 `{ created, updated, deleted }` 를 **그대로 받는 백엔드 엔드포인트**를 만들고, 화면 메타의 `grid_save_url`/`detail save_url` 을 그 URL 로 가리킨다. 엔드포인트가 엔벨로프를 해석해 전용 use-case 로 팬아웃한다. 화면은 URL 값만 바뀌므로 **프론트 커스텀·`writeContractOverride` 불필요**.

- `POST /admin/accounts/save`(master): `updated` 행의 `isAdmin` 변동→`setAccountLevel`, `active` 변동→`updateAccount(status)`.
- `GET /admin/accounts/:id/domains`(detail 조회): 전체 도메인 + `checked` 플래그(super 전체·비-super 현재 1건).
- `POST /admin/accounts/:id/domain`(detail 저장): checked 정확히 1건→`moveAccountToDomain`. `:id` 는 master 바인딩(엔진 기존 동작).

**메타 스키마 변경 0**: `grid_save_url`·detail `save_url` 은 이미 존재한다. "전용"은 스키마가 아니라 **URL 이 가리키는 엔드포인트가 표준 bulk 프로토콜을 말한다**는 것이다.

### 2. escalation 0 — 서버 최종 강제

단일 컨트롤러 데코로는 한 bulk 엔드포인트의 per-field 권한을 못 건다. 그래서 전용 저장 application 서비스가 op 별로 권한을 직접 단언한다: `level`/`domain`=`principal.isSuper`, `status`=`accounts:update`. 단언 primitive 는 typed 엔드포인트와 같은 단일 출처를 재사용한다. 평문 bulk 라도 권한 우회 0 — 클라가 무엇을 보내든 서버가 최종 강제. 기존 use-case 내부 가드(자기강등·활성 도메인·도메인 존재)도 유지.

**권한은 두 곳에서만**(사용자 확정): ① 하단 버튼 auth 메타(가시성) ② 저장 엔드포인트 use-case(서버 강제). 컬럼/그리드엔 권한 로직 0 — ADR 0096 이 넣은 "관리자 컬럼 client `validate` super 독점 가드"도 폐기. 컬럼 메타엔 권한 필드가 없다(권한 게이팅은 메뉴 authority + 버튼 auth/permissionAction 2계층뿐).

### 3. `radio` 필드타입 — 단일선택(exclusive boolean)

"정확히 1개 선택"은 범용 L1 입력 제약(권한 아님). 필드타입 레지스트리에 `radio`(boolean·속성 `exclusiveSelection: true`)를 신설한다. 그리드는 편집 시 컬럼 필드타입의 `exclusiveSelection` 을 **데이터 주도로** 읽어 같은 컬럼 타 행을 자동 해제(분기 하드코딩 아님·§3.10). `GRID_COLUMN_EDITOR` 공통코드에 `radio` 코드값을 추가(안 넣으면 빌더 드롭다운 死메타). 백엔드도 checked≠1 을 400 으로 강제(이중·escalation 0 동형).

### 4. active 토글 ⊥ locked

`status`('active'|'disabled')와 `locked_until` 은 별개 컬럼. active 토글은 status 만 다루고 `locked_until` 을 읽지도 쓰지도 않는다(잠금은 [잠금 해제] 버튼 소관). active 저장이 잠금을 덮는 일은 구조상 없으며, 이를 불변식으로 못박고 it 로 고정.

### 5. 폐기

- 커스텀 3종(`account-admin.tsx`·`account-admin-screen.tsx`·`account-domain-grid.tsx`)·custom template `account-admin`.
- `ServerGridControls.writeContractOverride`(ADR 0096 추가분).

## 대안 검토

- **(기각) 커스텀 유지(0096)**: 표시는 메타인데 저장 하나 때문에 화면 전체가 커스텀. 메타 프레임워크 정체성 위반(사용자 명시 반려). 우측 컬럼 하드코딩 잔존.
- **(기각) `writeContractOverride` 로 프론트에서 전용 저장 라우팅**: 사이트마다 전용 저장이 생길 때마다 프론트 코드가 늘어난다. bulk 팬아웃 엔드포인트는 백엔드 1곳에서 흡수하고 화면은 URL 만 바꿔 코드 0.
- **(기각) 단일선택을 백엔드 강제만**: 다중 체크 허용·저장 시 실패는 §7.5 즉각 피드백에 못 미친다. radio 그리드 동작 + 백엔드 강제 둘 다(사용자 확정).
- **(채택 안 함) detail saveUrl master 바인딩 추가**: **이미 구현돼 있어** 변경 아님(아래 정정).

## 정정 — detail saveUrl 바인딩은 변경 아님

설계 검토 중 "master-detail 엔진에 detail `saveUrl` master 바인딩 추가"를 계약 변경으로 적었으나, 코드 재확인 결과 `packages/web/src/components/grid/master-detail.tsx` 가 이미 `commitGridRows(bindMasterValue(saveUrl, masterValue), ...)` 로 바인딩한다. `bindMasterValue` 는 `url.replace(':id', ...)` 라 `:id` 없으면 no-op(공통코드 detail 불변). 따라서 엔진 변경이 아니며, **계약 변경·L2 통보에서 제외**한다(불필요한 계약 파괴 문서화 금지). 남는 web 엔진 변경은 `radio` 필드타입뿐.

## 계약 (§8.3) — 호환 불가 변경 절차

이 결정은 **공개 API 에 닿는다**. 전부 **미발송 인증/멀티테넌트 묶음(0052~0097)** 에 합류하므로 라이브 L2 파괴는 0이나, 묶음 발송 시 함께 통보한다.

**① 왜 바꾸나**: 커스텀 이탈을 메타로 환원(프레임워크 정체성)·전용 저장을 표준 프로토콜로 일반화.

**② 영향 범위**
- 필드타입 레지스트리(§8.3-4): `radio` 내장 추가 — additive.
- `GRID_COLUMN_EDITOR` 공통코드(메타 타입·§8.3-5): `radio` 코드값 추가 — additive.
- HTTP 형상(§8.3-5): `/admin/accounts/save`·`/admin/accounts/:id/domains`·`POST /admin/accounts/:id/domain` 추가 — additive.
- `@metaframe/web` 공개 컴포넌트(§8.3-3): `ServerGridControls.writeContractOverride` 폐기 — **제거**(ADR 0096 이 동일 묶음에서 추가했고 미발송이라 라이브 영향 0).
- 시드 헬퍼(§8.3-2): 시그니처/형상 불변(메타 값만 바뀜).
- ORM 스키마: 변경 0.

**③ 소비측(L2) 이전법**
- 계정 관리류 화면을 쓰는 L2 는 화면 메타를 `template = grid`(내장 템플릿은 grid 하나·detail 동반 시 grid 템플릿이 MasterDetail 로 렌더) + detail 섹션 + `grid_save_url`/detail `save_url` 을 전용 bulk 엔드포인트로 지정하는 형태로 시드한다(데모 시드가 레퍼런스).
- 데모에서 `account-admin` 커스텀을 복제했다면 폐기하고 메타로 전환. `writeContractOverride` 사용처가 있으면 bulk 팬아웃 엔드포인트로 대체.
- 단일선택 컬럼은 `gridEditor = 'radio'` 로.

**L2 통보 계획**: 인증/멀티테넌트 묶음(0052~0097) 통보에 합류. 통보 없는 계약 파괴 금지(§8.3).

## 결과

- 계정 관리·도메인 배정이 100% 메타(코드 0)로 환원 — 화면 추가/변경이 "메타 행 변경"이 됨(프레임워크 정체성 §0).
- 전용 저장 패턴(bulk 엔벨로프→전용 엔드포인트 팬아웃)이 일반화돼, 앞으로 전용 저장이 필요한 어떤 화면도 커스텀 없이 메타로 붙는다.
- 死메타0(스펙 §8)·escalation 0(it 403 고정)으로 "설정칸만 있고 안 먹힘" 결함 차단.
