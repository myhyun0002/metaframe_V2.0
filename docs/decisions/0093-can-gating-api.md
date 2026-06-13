# 0093 — can() 범용 게이팅 API (L1 프론트 가시성)

> 상태: 채택(설계·코드 0) · 날짜: 2026-06-14 · 스펙: [2026-06-14 권한 시스템 일반화](../specs/2026-06-14-permission-generalization-can-and-delegation.md)
> 관련: [0092 우회 super 전용화](0092-super-only-bypass-and-lazy-permission-provisioning.md)·[0065 권한 키](0065-crud-permission-keys-and-guard.md)·[0048 액션 프레임워크](0048-action-framework-and-reserved-meta.md)·[0073 메뉴 단위 권한](0073-menu-scoped-permission-model.md)
> **계약 변경(§8.3): `@metaframe/web` 신규 공개 표면(훅·Provider·순수 코어). 순수 추가(additive). L2 통보 대상.**

## 맥락

커스텀(코드) 화면이 현재 계정 권한을 boolean 으로 물어 가시성·활성·임의 로직을 분기할 범용 API 가 없다. 버튼 가시성은 서버 필터(0073 보강)로 해결되나, 커스텀 화면 안에서 개발자가 `if (can('delete'))` 로 임의 요소·로직을 분기할 클라 게이팅 API 가 필요하다. 화면 컨텍스트에서 `'delete'` 만 적으면 `{화면 base}:delete` 로 자동 결합돼야 하고, 레벨 플래그(`admin`/`super`)도 물을 수 있어야 한다.

## 결정

### 1. 순수 코어 `canFor(ctx, token)` (`lib/auth/can.ts` — .mjs 테스트)

```
PermissionCtx = { isSuper, isAdmin, permissionKeys: Set<string>, base: string|null }

canFor(ctx, token):
  token==='super'                  → ctx.isSuper
  token==='admin'                  → ctx.isSuper || ctx.isAdmin
  ctx.isSuper                      → true                       // super 전 권한 우회
  token ∈ {read,create,update,delete}:
    base 없으면 false              // 死메타 방지(개발 경고)
    → permissionKeys.has(`${base}:${token}`)
  token 에 ':' 포함                → permissionKeys.has(token)  // 리터럴 키(범용 키 질의)
  그 외                            → false
```

- **base 자동 결합**: CRUD 토큰만 결합. `admin`/`super` 는 플래그 질의. `':' 포함`은 리터럴(결합 안 함) — 개발자가 코드/시드로 선언한 임의 키도 질의.
- **순서**: 플래그 질의(`super`/`admin`)를 super 우회 **앞**에 둔다 — `can('super')` 는 admin 이면 false(정확 식별), `can('admin')` 은 super 도 true.
- 권한 의미는 백엔드 `hasPermission`(0092)의 클라 미러 — 같은 규칙(super 우회·키 보유), 새 판정 경로 0.

### 2. React 배선

- `PermissionProvider`(셸 루트): `me`(principal 플래그·permissions[]·roles)를 컨텍스트로 제공. 미인증/미도입=빈 권한(모두 false·우회 없음).
- `ScreenPermissionScope`(화면 엔진 주입): 현재 메뉴 `menuPermissionBase` 를 base 로 중첩 제공. 커스텀 화면 컨텐츠를 감싼다.
- `useCan(): (token) => boolean` — 두 컨텍스트 합쳐 `canFor` 호출.
- **opt-in**: 화면이 `useCan` 을 import 해 분기할 때만 게이팅. 안 쓰면 영향 0.

### 3. ★서버 최종 강제 (can() = 가시성용)

can() 은 클라 가시성/UX 전용. 서버가 최종 강제 — **신규 가드 0, 기존 재사용**:
- `/data/:entity` → `CrudPermissionGuard`(0065).
- 커스텀 액션 → ActionRegistry `requiredPermission`(0048).
- 시스템 라우트 → `@RequireAdmin`/`@RequireSuper`·`menus.authority`.
커스텀 화면이 자체 핸들러를 두면 위 강제 지점을 선언한다. can() 만으론 불충분.

## 기각

- **함수 단독(컨텍스트 없이 grants 인자 직접 전달)**: 화면마다 me/base 를 끌어다 넘기는 보일러플레이트. Provider+훅이 base 자동 결합·단일 주입.
- **버튼 전용 메타로 한정**: 요구는 "버튼뿐 아니라 임의 요소·로직" 분기. 범용 boolean API 가 맞다.
- **can() 을 서버 강제와 동일시**: 클라 게이팅만으론 불충분(우회 가능). 가시성/강제 계층 분리 유지(0065 원칙).
- **read=가시성(authority)과 can('read') 통합**: 메뉴 가시성(authority)과 read **동작** 권한(`{base}:read` 키)은 별개 의미. can('read')=키 질의로 두고, 커스텀 화면이 read 게이팅을 원하면 그 키를 부여(데이터 화면은 read 토글이 동반 부여). 통합하면 의미가 흐려진다.

## 영향 / 소비측 이전 (L2)

- `@metaframe/web` 신규 공개 표면: `canFor`(순수)·`PermissionProvider`·`ScreenPermissionScope`·`useCan`. 기존 표면 불변(순수 추가).
- 소비측은 셸에 `PermissionProvider` 를 배선하고(미배선=게이팅 없음·종전 동작), 커스텀 화면에서 선택적으로 `useCan` 사용.
- 미발송 인증 묶음(0052~0094) 합류.

## 검증

순수 `.mjs`: CRUD base 결합·플래그 질의·리터럴 키·base 없으면 false·super 우회·non-super 보유 키만 true·`can('super')` admin=false. 死메타 0: 주입 컨텍스트(권한키·base)가 전부 `canFor` 분기에서 소비됨(설정칸만 0). 데모 시각(§5.2): 커스텀 화면 can() 분기 효과(권한별 가시성 변화).
