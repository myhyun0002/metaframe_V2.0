/**
 * 권한 게이팅의 순수 코어 — 현재 계정이 한 토큰(권한)을 가졌는지 boolean 으로 판정한다(부수효과 0·.mjs 테스트).
 *
 * 역할: 커스텀 화면이 `can('delete')` 처럼 묻는 클라 가시성 게이팅의 판정 규칙. 화면 컨텍스트(base)가 있으면
 *       CRUD 토큰을 `{base}:{action}` 권한 키로 자동 결합하고, `'super'`/`'admin'` 은 계정 플래그 질의,
 *       `':' 포함 토큰은 결합 없는 리터럴 권한 키로 본다. 백엔드 `hasPermission` 의 클라 미러 — 같은 규칙
 *       (super 만 전 권한 우회·나머지는 보유 키)이라 새 판정 경로가 생기지 않는다.
 * 운영: 이건 클라 가시성/UX 전용이다 — 최종 강제는 서버(CrudPermissionGuard·ActionRegistry·라우트 가드)가
 *       한다. can() 만으론 불충분하다(우회 가능). React 배선(Provider·Scope·useCan)이 이 코어를 감싼다.
 */

/** 현재 계정의 권한 컨텍스트 — 플래그·보유 권한 키 셋·현재 화면의 권한 베이스(없으면 CRUD 결합 불가). */
export interface PermissionCtx {
  // 플랫폼 운영자 — 전 권한을 우회한다(데이터 격리는 우회 못 함).
  isSuper: boolean;
  // 도메인 운영자 — 우회는 없고 보유 grant 로만 동작한다(can('admin') 식별용 플래그).
  isAdmin: boolean;
  // me.permissions 에서 온 보유 권한 키 셋(`{base}:{action}` 과 임의 리터럴 키).
  permissionKeys: Set<string>;
  // 현재 화면의 권한 베이스(menuPermissionBase) — CRUD 토큰을 키로 결합할 때 쓴다. 화면 밖이면 null.
  base: string | null;
}

/** Provider 가 들고 다니는 화면 무관 권한 — base 를 뺀 PermissionCtx(화면 scope 가 base 를 더한다). */
export type PermissionPrincipal = Omit<PermissionCtx, 'base'>;

/** /auth/me 응답 중 권한 추출에 필요한 최소 형상 — 플래그와 권한 키 목록. */
export interface MeLike {
  principal: { isSuper: boolean; isAdmin: boolean };
  permissions: string[];
}

// base 와 결합해 권한 키가 되는 CRUD 동작 토큰 — 격자 컬럼 순서(조회·생성·수정·삭제)의 단일 출처.
const CRUD_ACTIONS = ['read', 'create', 'update', 'delete'] as const;
const CRUD_TOKENS = new Set<string>(CRUD_ACTIONS);

/**
 * 한 토큰에 대한 권한 판정. 순서가 의미를 가른다:
 * ① 플래그 질의(super/admin)를 super 우회보다 **앞**에 둬 `can('super')` 가 admin 이면 false 로 정확히 식별된다.
 * ② super 는 그 뒤에서 전 권한을 우회한다(의미 있는 토큰에 한해 — 알 수 없는 토큰은 우회 후에도 false).
 * ③ CRUD 토큰은 base 와 결합(base 없으면 false — 死메타 방지), `':' 포함은 리터럴 키 질의.
 */
export function canFor(ctx: PermissionCtx, token: string): boolean {
  if (token === 'super') return ctx.isSuper; // 플래그 질의 — super 정확 식별
  if (token === 'admin') return ctx.isSuper || ctx.isAdmin; // super 도 admin 으로 본다
  if (CRUD_TOKENS.has(token)) {
    if (ctx.isSuper) return true; // super 전 권한 우회
    if (!ctx.base) return false; // 결합할 base 가 없으면 부여 불가(死메타)
    return ctx.permissionKeys.has(`${ctx.base}:${token}`);
  }
  if (token.includes(':')) {
    if (ctx.isSuper) return true; // super 전 권한 우회(리터럴 키도)
    return ctx.permissionKeys.has(token); // 결합 없는 리터럴 권한 키
  }
  return false; // 플래그·CRUD·리터럴 어디에도 안 맞는 토큰
}

/**
 * /auth/me 응답에서 화면 무관 권한 컨텍스트를 뽑는 단일 출처. 미인증/미도입(null)이면 빈 권한
 * (모든 플래그 false·키 0)으로 떨어져 게이팅이 전부 닫힌다(super 우회도 없음). Provider 가 이걸 쓴다.
 */
export function toPermissionPrincipal(me: MeLike | null): PermissionPrincipal {
  if (!me) return { isSuper: false, isAdmin: false, permissionKeys: new Set() };
  return {
    isSuper: me.principal.isSuper,
    isAdmin: me.principal.isAdmin,
    permissionKeys: new Set(me.permissions),
  };
}

/**
 * 한 화면 base 에서 현재 계정이 **부여할 수 있는** CRUD 동작 — 역할 권한 모달 화면 격자의 표시 경계(위임).
 * super 는 전체(전 권한 우회), 비-super 는 보유한 `{base}:{action}` 키에 해당하는 동작만. 백엔드
 * grantPermissionToRole 의 위임 경계(hasPermission)를 클라에 비추는 미러 — 서버가 최종 재강제한다.
 */
export function grantableActions(base: string, ctx: PermissionPrincipal): readonly string[] {
  if (ctx.isSuper) return CRUD_ACTIONS;
  return CRUD_ACTIONS.filter((action) => ctx.permissionKeys.has(`${base}:${action}`));
}

/**
 * 역할 권한 격자에 **올릴 화면만** — 부여 가능한 동작이 하나라도 있는 화면. super 는 전체,
 * 비-super 는 보유 칸 0 화면을 숨긴다("admin 시야엔 관리 가능한 것이 전부처럼"). 칸 단위 비활성은
 * grantableActions 가, 행 단위 숨김은 이 함수가 맡는다(둘 다 같은 보유분 규칙·서버 최종 강제).
 */
export function grantableScreens<T extends { base: string }>(
  screens: T[],
  ctx: PermissionPrincipal,
): T[] {
  if (ctx.isSuper) return screens;
  return screens.filter((screen) => grantableActions(screen.base, ctx).length > 0);
}
