# 0063 — web: 도메인 관리 화면(admin) [L1]

> 상태: 채택 · **구현 완료(2026-06-12 — S6·코드 게이트)·데모 시각 검증 사용자 대기(§5.2)** · 날짜: 2026-06-12 · 스펙: [2026-06-12-b2b-multitenant](../specs/2026-06-12-b2b-multitenant.md)
> 관련: [0061 계정/권한 HTTP](0061-account-role-permission-http.md)(admin 영역 API)·[0060 위임 경계](0060-delegation-boundary.md)·[0062 web super 콘솔](0062-web-super-console.md)(tenant-admin-client·메뉴 시드 패턴)

## 1. 맥락

S4b 의 admin 영역 HTTP(`/admin/accounts·roles·permissions`+부여/회수)를 web 으로 소비한다. 도메인 운영자가 자기 도메인의 계정·역할·권한을 관리하고, 위임 경계("가진 것만") 안에서 권한을 부여한다.

## 2. 결정

### ① 도메인 관리 화면 = 데모 직접 라우트(0062 동형)

`apps/demo/web/(dashboard)/domain-admin/page.tsx`(client) — 3구역: 계정(목록[계정마다 역할 동반 조회]·생성·역할 부여/회수)·역할(목록·생성·권한 부여)·권한(목록·생성·내 보유 표시). `tenant-admin-client`(0062) 의 admin 함수 소비. 사이드바 링크는 메뉴 시드(path=`/domain-admin`). 403 이면 admin 전용 안내. `run()` 헬퍼가 busy·토스트·재로딩을 일원화한다(3상태·§7.5·§7.6).

### ② 위임 경계 UI = 권한 부여 선택지를 자기 권한으로 필터

권한 부여 드롭다운은 `myPermissionKeys()`(`/auth/me` 권한)에 든 권한만 보인다 — 못 줄 권한을 미리 안 보여 헛클릭을 막는다. **단 이건 편의지 보안 경계가 아니다 — 서버(0060)가 최종 강제**한다(403→토스트). 역할 부여는 역할별 권한을 클라가 모르므로 전 역할을 선택지로 두고 서버 거절(초과 권한 역할 403)에 맡긴다(역할 권한 조회 GET 미노출).

### ③ 데모 시드 = is_admin 운영자 1명

`ensureUser({isAdmin:true})` dadmin(dadmin/dadmin1234) + admin 역할(seedAuthAdmin 의 전 권한 역할) 부여 — 위임 경계 안에서 전 권한을 다룰 수 있는 운영자. `domain-admin` 메뉴 시드.

## 3. 기각

- **L1 공개 화면 컴포넌트화**: 0062 와 같이 데모 검증 우선·성급한 계약 회피(필요 시 추출).
- **역할별 현재 권한 표시**: 역할 권한 조회 GET 이 없어(위임 검사 internal) 생략 — 부여/회수는 멱등이라 현재 미표시여도 동작. 필요해지면 GET 추가(후속).
- **클라가 역할 부여를 사전 필터**: 역할별 권한 N 조회 비용·복잡 → 서버 거절에 맡김(서버가 경계).

## 4. 계약 영향

- `tenant-admin-client` +`myPermissionKeys`(web 공개·순수 추가). 데모 화면·시드는 계약 아님. backend 0 변경. **인증/멀티테넌트 묶음 합류·L2 통보는 사용자 지시 후**.

## 5. 검증

- 코드 게이트: **demo:check(web+service tsc) green**·depcruise 0·web .mjs 46·backend 게이트 불변(test 244·test:it 195·dist). **화면(브라우저)은 미확인** — 계정/역할/권한 CRUD·역할 부여/회수·권한 부여(위임 선택지)·admin 아님 403 은 데모 시각 검증(§5.2·사용자 아침)이 완료 조건.
- 데모 스모크(사용자 — dadmin/dadmin1234): ① /domain-admin 계정 목록(해시 안 보임)·생성 ② 계정에 역할 부여/회수 ③ 역할 생성·권한 부여(선택지=내 권한) ④ 권한 생성 ⑤ admin 아닌 계정으로 → 전용 안내.
