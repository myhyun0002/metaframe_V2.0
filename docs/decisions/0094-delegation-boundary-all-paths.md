# 0094 — 위임 경계 전 경로 일반화 (역할 권한 + 역할 배정 · 표시·부여)

> 상태: 채택(설계·코드 0) · 날짜: 2026-06-14 · 스펙: [2026-06-14 권한 시스템 일반화](../specs/2026-06-14-permission-generalization-can-and-delegation.md)
> 기반: [0060 위임 경계](0060-delegation-boundary.md)·[0092 우회 super 전용화](0092-super-only-bypass-and-lazy-permission-provisioning.md)·[0066 매트릭스 UI](0066-permission-matrix-ui.md)·[0073 메뉴 단위 권한](0073-menu-scoped-permission-model.md)
> **계약 변경(§8.3): 역할 목록 `grantable` additive 필드 + `@metaframe/web` 표시 헬퍼. 순수 추가. L2 통보 대상.**

## 맥락

위임 경계(0060)는 "부여자는 자기가 가진 권한만 남에게 줄 수 있다"를 `permissionsBeyondGrants` 로 강제한다. 그러나 0060 개정·0064 로 super·admin 둘 다 면제였다. 0092 가 우회를 super 전용으로 좁히면서, **비-super admin 도 위임 경계 대상**이 된다. 이 경계를 역할 관리 **전 경로**에 정합 적용해야 한다 — 역할의 권한 설정뿐 아니라 **역할→계정 배정(assignRole)** 도 escalation 통로다. admin 이 자기 보유분 초과 권한을 가진 역할을 계정에 부여하면 그 역할 묶음 통째로 권한 상승이 된다.

현황 코드 확인(`manage-domain-accounts.service.ts`): **두 경로 모두 이미 경계를 거친다** — `grantPermissionToRole` 은 `hasPermission`(284~293), `assignRole` 은 `permissionsBeyondGrants`(296~309). 지금 admin escalation 이 뚫리는 유일 원인은 플래그 단락(admin=전 권한)뿐이다.

## 결정

### 1. 부여(서버) — 0092 우회 제거로 자동 정합 (배선 추가 0)

0092 의 admin 우회 제거가 두 경로(역할 권한 토글·역할 배정)를 admin 에게도 자동으로 물게 한다. 비-super 가:
- 보유분 초과 키를 `grantPermissionToRole` → **403**.
- 보유분 초과 권한을 가진 역할을 `assignRole` 로 계정에 부여 → **403**(역할 묶음 escalation 차단).
- 보유분 범위 내 부여 → 정상.

super 는 둘 다 면제. **백엔드 경계 코드 변경 0** — 이미 `permissionsBeyondGrants`/`hasPermission` 경유, 플래그만 super 전용으로 좁혀짐(0092).

### 2. 표시(클라) — 비-super 는 보유분만, 단일 출처

표시도 경계에 맞춰 비-super 는 보유분만 보인다("admin 시야엔 그게 관리 가능한 전부처럼"). 부여 시도 전에 숨겨 escalation 시도 자체를 줄인다(서버가 최종 재강제 — 방어 심층).

- **역할 권한 모달 화면 격자(키 단위)**: 비-super 는 보유 `{base}:{action}` 칸만 부여 가능(없는 칸 비활성), 보유 칸 0 화면 행은 숨김. super 전체. 판정은 me.permissions + 플래그로 순수 헬퍼 `grantableScreens(screens, ctx)`·`grantableActions(base, ctx)`(`lib/auth/can.ts` 동거·`hasPermission` 클라 미러).
- **역할→계정 배정 목록(역할 묶음 단위)**: 비-super 는 부여 가능한 역할만 보인다(보유분 초과 권한 포함 역할 숨김/비활성). 판정은 역할별 권한 키 ⊆ 부여자 보유 키. **서버가 역할 목록에 `grantable` boolean 을 additive 동반**(`permissionsBeyondGrants` 로 acting 부여자 기준 계산·super→전부 true). 클라는 플래그만 읽어 숨김 — 경계 규칙은 서버 단일 출처(§3.5), 표시·강제 동일 함수.

### 3. 경계 일관성

화면 격자 칸(키 단위)·역할 배정(역할 묶음 단위) 둘 다 같은 도메인 규칙(`hasPermission`/`permissionsBeyondGrants`)에 뿌리. 표시는 그 규칙을 비춰 숨기고, 서버는 늘 재강제. super 만 면제, admin 포함 비-super 는 보유분 한정 — 전 경로 정합.

## 기각

- **키 단위 표시도 서버 `grantable` 필드로**: 화면 격자는 부여자 me.permissions(이미 클라 보유)로 칸을 가릴 수 있어 추가 엔드포인트 불필요. 역할 묶음은 역할별 키 집합이 클라에 없어 서버 동반이 단순(N+1 회피)+정보 노출 최소. 둘을 다른 메커니즘으로 두되 규칙은 동일 함수(단일 출처).
- **표시 생략(서버 강제만)**: admin 이 부여 못 할 화면/역할을 봤다가 403 으로 튕기면 UX 나쁨("전부처럼 보인다" 요구 위반). 표시·부여 정합이 요구.
- **assignRole 경계 신규 추가**: 이미 `permissionsBeyondGrants` 경유(현황 확인). 0092 가 admin 에게 물게 하는 것으로 충분.

## 영향 / 소비측 이전 (L2)

- 역할 목록 응답 `grantable` boolean additive(acting 부여자 기준·super 전부 true). 기존 필드 불변.
- `@metaframe/web` 신규 순수 export: `grantableScreens`·`grantableActions`. 기존 표면 불변.
- admin 위임 면제 제거는 0092 의 admin 우회 제거 결과 — 소비측은 admin 에 실제 권한을 부여해야 위임 가능(escalation 0 의 의도된 효과).
- 미발송 인증 묶음(0052~0094) 합류.

## 검증

it escalation 0 매트릭스(s1/s3): admin 보유분 초과 키 `grantPermissionToRole`→403·보유분 초과 역할 `assignRole`→403·보유분 내 부여 200·super 둘 다 200. 표시: 역할 목록 `grantable` 비-super 강한 역할 false·super 전부 true. 순수: `grantableScreens`/`grantableActions` 보유 칸만·보유 0 화면 숨김·super 전체. 데모 시각(§5.2): admin 로그인 시 보유 두 화면·부여 가능 역할만, super 전체.
