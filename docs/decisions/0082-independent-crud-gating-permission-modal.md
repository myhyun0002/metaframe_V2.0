# 0082 — 권한 모달 독립 게이팅 + 즉시반영 재조회 확인

> 상태: 채택 · 날짜: 2026-06-13 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md)
> 개정: [0073 메뉴 단위 권한 모델 §4](0073-menu-scoped-permission-model.md)(조회=상위 게이트 → 독립) · 관련: [0070 역할 권한 모달](0070-role-permission-modal-menu-crud.md)

## 맥락

역할 권한 모달(`apps/demo/web/app/(dashboard)/roles/role-permission-modal.tsx`)이 작동 불능이었다(실측):

1. **조회 선행 게이팅**: 생성·수정·삭제 체크박스가 `disabled={busy || !readOn || !canGrant}` 로 **조회(read) 켜짐을 상위 게이트**로 삼았다. 조회를 끄면 CUD 를 아예 못 켰다. 게다가 조회 토글이 시스템 메뉴에서 서버 거부로 롤백되면 readOn 이 false 로 남아 "조회를 켜도 CUD 가 안 풀리는" 현상으로 보였다.
2. **반영 확인 불가**: 토글이 낙관적으로만 바뀌고 서버 실제 상태를 재조회하지 않아, 사용자가 "정말 저장됐는지" 알 수 없었다(死메타 의심).

백엔드 실측: `ManageDomainAccounts.grantPermissionToRole` 은 위임 경계(`hasPermission`)만 검사하고 `{base}:{action}` role_permission 행을 저장한다 — **read/authority 선행을 요구하지 않는다**. 즉 "조회 선행"은 순전히 모달 프론트의 인위적 제약이었다.

## 결정

### 1. 독립 게이팅 — 조회와 CUD 는 서로 독립

조회(가시성=`menus.authority`)와 생성·수정·삭제(`{base}:{action}` role_permission)는 **별개 권한 축**이다. 한 칸이 다른 칸의 상위 게이트가 아니다.

- **CUD 칸 비활성 조건 = `busy || !canGrant`** 뿐(read 상태를 보지 않는다). 조회를 꺼둔 채로도 생성/수정/삭제를 켤 수 있다.
- `canGrant`(위임 가능 여부)는 유지한다 — 현재 사용자가 줄 수 없는 권한 칸은 미리 잠가 혼동을 줄인다(편의·서버가 최종 강제). super/admin 은 전 권한(0064)이라 항상 활성.
- 조회 칸 비활성 조건 = `busy` 뿐.

이는 **0073 §4 "조회를 꺼두면 같은 행의 CUD 는 비활성(조회=상위 게이트)"** 를 개정한다. 0073 의 read=authority 단일 출처·CUD=role_permission 모델 자체는 불변 — 두 축의 **UI 결합만** 끊는다.

### 2. 토글 후 서버 재조회로 死메타 0 확인 + 즉시반영 피드백

토글마다: ① 낙관적 즉시 반영(100ms 내 피드백 §7.5) → ② 서버 부여/회수 → ③ 성공 시 서버 실제 상태를 **재조회해 화면과 맞춘다**(CUD=`rolePermissions(roleId)`·조회=메뉴 트리 authority) → ④ 헤더 "저장 중…/저장됨" 표시. 실패는 낙관적 변경을 롤백 + 토스트(서버 안내 문구).

- **재조회가 死메타 0 의 증거다**: "설정한 권한이 서버에 진짜 반영됐는가"를 매 토글마다 서버 truth 로 덮어 확인한다. 화면에 남은 체크 = 서버가 실제로 가진 권한.
- **별도 저장 버튼 없음**: 앱 전반(그리드·권한 매트릭스)이 낙관적 즉시 토글이라 일관성(§3.10) 위해 즉시반영 + 재조회 확인을 택한다. "저장(또는 명확한 즉시반영 피드백)" 요구의 후자.

### 3. 게이팅 셀 상태 = L1 순수 함수

게이팅 결정을 모달 JSX 에 흩지 않고 `menu-entity.ts`(L1)의 순수 함수로 단일화한다:

- `cudCellState({ has, busy, canGrant })` → `{ checked, disabled }` — **read 인자를 받지 않는다**(독립 게이팅을 타입으로 못박음).
- `readCellState({ on, busy })` → `{ checked, disabled }`.

`.mjs` 단위 테스트가 "조회를 꺼둬도(read 인자 부재) CUD 가 활성"을 핀한다 — 조회 선행 게이팅으로의 회귀를 빌드에서 막는다.

## 기각

- **저장 버튼 도입**: 앱 패턴(낙관적 즉시 토글)과 어긋남. 재조회 확인이 死메타 0 을 더 직접 증명.
- **조회 선행 유지**: 백엔드가 read 선행을 요구하지 않으므로 UI 게이트는 인위적 제약 — 제거가 모델과 정합.
- **게이팅 로직을 모달 인라인 유지**: 회귀 방지 테스트 불가·§3.14 위반. 순수 함수 추출이 정답.

## 계약 영향

- **비파괴 additive**: `cudCellState`·`readCellState`·`PermissionCellState`(`@metaframe/web/lib/menu-entity` 신규 export·순수). 기존 `menuPermissionBase`·`collectPermissionScreens`·백엔드 권한 경로·시드 형상 불변.
- 모달은 `apps/demo` 자산(계약 표면 아님). 메시지 키 `matrix.readGateHint` → `matrix.gateHint`(+`saving`·`saved`)는 데모 문구.
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0082) 합류 — 도메인 중립·발송 사용자 지시 후.

## 검증

- 순수: `cudCellState`(read 무관·canGrant/busy 만)·`readCellState` `.mjs`.
- 데모 시각(§5.2): 조회 끈 채 생성/수정/삭제 체크 가능·토글 후 "저장됨"·모달 닫았다 다시 열어도(재조회) 같은 상태·권한 회수 시 그 화면의 버튼 사라짐(死메타 0).
