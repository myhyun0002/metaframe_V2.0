# 0086 — 권한 모달 CUD 항상 활성 (위임 게이팅 클라 헬퍼 제거)

> 상태: 채택 · 날짜: 2026-06-13 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md)
> 개정: [0082 권한 모달 독립 게이팅 §1](0082-independent-crud-gating-permission-modal.md)(canGrant 유지 → 제거)

## 맥락

0082 가 조회↔CUD 의 결합을 끊으면서도 **위임 가능 여부(`canGrant`)** 로는 여전히 CUD 칸을 미리 잠갔다(편의·서버 최종 강제). 사용자 확정: 조회·생성·수정·삭제 체크박스는 위임 권한 여부와 **무관하게 늘 켤 수 있어야 한다** — 서버가 최종 강제하므로 UI 는 다 열어 둔다.

실측으로 드러난 결함: `canGrant` 는 `myAuthority()`(tenant-admin-client)가 만드는데, 이 함수가 `/auth/me` 응답에서 `me.isSuper`/`me.isAdmin`(평면)을 읽었다. 실제 응답은 `me.principal.isSuper/isAdmin`(중첩)이라 super/admin 이어도 `full` 이 항상 false — 전 권한 계정에서도 CUD 가 잠겼다. 즉 게이트 자체가 죽은 코드 위에서 잘못 동작했다.

## 결정

### 1. `cudCellState` 에서 `canGrant` 게이트 제거 — 진행 중일 때만 잠근다

`cudCellState({ has, busy })` → `{ checked: has, disabled: busy }`. 위임 가능 여부를 더는 보지 않는다. 부여가 위임 경계를 벗어나면 서버가 403 으로 거부하고, 모달이 낙관적 변경을 롤백 + 토스트로 안내한다(이미 있는 경로). 조회 칸과도 독립(0082 유지).

### 2. 위임 게이팅 클라 헬퍼 제거 — `myAuthority`·`myPermissionKeys`

두 함수는 "현재 사용자가 줄 수 있는 권한"으로 격자를 미리 가리는 **편의 필터**였고, §1 로 권한 모달이 더는 쓰지 않는다. 전수 확인 결과 다른 소비처가 없어(L1 0건) 둘 다 제거한다 — 死코드를 고쳐 남기지 않고 단일 경로로 정리한다. `myAuthority` 의 `me.principal` 버그도 함께 사라진다.

### 3. 모달에서 `canGrant` prop 제거

`RolePermissionModal` 의 `canGrant` prop·`RoleActionModals` 의 `auth` 상태·`myAuthority()` 호출을 모두 제거한다.

## 기각

- **`canGrant` 유지 + `me.principal` 버그만 수정**: 사용자 확정("늘 켤 수 있어야")과 어긋나고, 고쳐도 쓰는 곳이 없어 死코드가 된다.
- **`myPermissionKeys` 만 남김**: 같은 위임 게이팅 헬퍼이고 소비처 0 — 같은 정리에 포함하는 게 일관(§3.5).

## 계약 영향

- **호환 불가(계약 표면)**: `@metaframe/web/lib/menu-entity` 의 `cudCellState` 시그니처 변경(`canGrant` 인자 제거) · `@metaframe/web/lib/tenant-admin-client` 의 `myAuthority`·`myPermissionKeys` export 제거. 둘 다 `exports` 와일드카드(`./*`)로 공개된 표면이다.
- **이전 방법(L2)**: `cudCellState` 호출에서 `canGrant` 인자를 빼면 된다(동작은 "항상 활성"으로 단순화). `myAuthority`/`myPermissionKeys` 를 쓰던 곳이 있으면 제거 — 위임 경계는 서버가 강제하므로 클라 사전 필터는 불필요하고, 정확한 권한 판정이 필요하면 `/auth/me` 의 `principal.isSuper/isAdmin`(중첩)을 직접 읽는다.
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0086) 합류 — 도메인 중립·발송 사용자 지시 후.

## 검증

- 순수: `cudCellState`(canGrant 없음·busy 만) `.mjs` 갱신(조회·위임과 무관하게 진행 중일 때만 잠김).
- 게이트: build·test 280·test:it 230·depcruise·dist·demo:check·web .mjs 70 green.
- 데모 시각(§5.2): super/admin 으로 권한 모달을 열어 조회·생성·수정·삭제 체크박스가 전부 활성(비활성 0)·토글 후 "저장됨".
