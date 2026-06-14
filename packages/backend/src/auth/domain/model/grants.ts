import { AuthPrincipal } from '../../../shared/auth/auth-principal';
import { RowScopeContributorRegistry } from '../../../shared/auth/row-scope-registry';
import { Scope } from '../../../shared/query/query-spec';

/**
 * 권한 스냅샷(grants)과 그 판정 순수 함수 — 4계층 권한 체크의 규칙 계산(부수효과·I/O 없음).
 *
 * 무엇: 한 사용자의 역할 이름 목록 + 권한 키→row_scope 맵(grants)과, 그것으로 메뉴/화면(역할)·
 *       버튼/액션(권한 키)·행 수준(scope 합성)을 판정하는 함수들.
 * 운영: 권한 서비스(캐시 read-through)가 grants 를 로드하고, Guard·인터셉터·미들웨어가 같은 함수로
 *       판정한다 — 권한 규칙의 단일 출처. null(무제한) 의미는 메타(menus.authority·buttons.auth)의
 *       예약 형상 그대로다.
 */

/** 한 사용자의 권한 스냅샷 — 역할 이름 목록 + 권한 키→row_scope(null=행 제한 없음) 맵. */
export interface Grants {
  roles: string[];
  permissions: Record<string, string | null>;
}

/**
 * 계정 운영 플래그 — super(플랫폼 운영자)·admin(도메인 운영자) 여부. 권한 체크(무엇을 할 수 있나)를
 * 단락하는 건 super 뿐이다 — admin 은 우회 없는 "플래그 달린 일반 사용자"라 보유 grant 로만 동작한다(admin
 * 식별은 @admin 토큰으로 따로 얻고, 운영 화면 접근은 부여받은 권한 키로 결정된다). 데이터 격리(domain scope·row scope)는 어느
 * 플래그로도 풀리지 않는다 — 격리는 테넌트 컨텍스트가 따로 강제한다. AuthPrincipal 이 이 형상을 만족한다(구조 타입).
 */
export interface PrincipalFlags {
  isSuper: boolean;
  isAdmin: boolean;
}

/** 메뉴/화면 authority 의 특수 토큰 — 역할 이름이 아니라 계정 플래그로 해석한다(단일 출처). */
export const SUPER_AUTHORITY = '@super';
export const ADMIN_AUTHORITY = '@admin';

/** super 면 그 도메인 전 권한 체크를 단락한다(격리는 불변). admin 은 우회하지 않는다. flags 미전달이면 단락 없음. */
function bypassesPermission(flags: PrincipalFlags | undefined): boolean {
  return flags?.isSuper === true;
}

/** @admin 토큰 해석 — admin 또는 super 계정. 명시 가시성용이지 권한 우회가 아니다. */
function isAdminOrSuper(flags: PrincipalFlags | undefined): boolean {
  return flags?.isAdmin === true || flags?.isSuper === true;
}

/**
 * authority 한 항목의 허용 판정 — 특수 토큰은 계정 플래그로, 일반 토큰은 역할 보유로 본다.
 *  - '@super' : super 계정만
 *  - '@admin' : admin 또는 super 계정(명시 가시성 토큰)
 *  - 일반 역할: 그 역할 보유 || super(전 권한 단락). admin 은 일반 역할을 우회하지 않는다.
 */
function authorityItemAllows(grants: Grants, item: string, flags: PrincipalFlags | undefined): boolean {
  if (item === SUPER_AUTHORITY) return flags?.isSuper === true;
  if (item === ADMIN_AUTHORITY) return isAdminOrSuper(flags);
  return grants.roles.includes(item) || bypassesPermission(flags);
}

/** principal+grants 한 묶음 — grants 캐시에 저장되는 단위(요청마다 한 번에 로드). */
export interface AuthSnapshot {
  principal: AuthPrincipal;
  grants: Grants;
}

/**
 * 메뉴/화면 허용 판정 — authority 가 null/빈 배열이면 무제한, 아니면 항목 중 하나라도 허용(OR).
 * 항목은 특수 토큰(@super·@admin)이거나 일반 역할이다. flags 를 주면 super 는 일반 역할 항목을 전부 통과한다(admin 은 @admin 토큰·보유 역할만).
 */
export function hasRole(grants: Grants, roles: string[] | null, flags?: PrincipalFlags): boolean {
  if (roles === null || roles.length === 0) return true;
  return roles.some((item) => authorityItemAllows(grants, item, flags));
}

/**
 * 버튼/액션 허용 판정 — 요구 권한 키가 null/빈 문자열이면 무제한, 아니면 grants 에 그 키 보유.
 * 예약 플래그 토큰(@super·@admin)은 역할/권한 키가 아니라 계정 플래그로 해석한다(메뉴 authority 와 동일
 * 단일 출처) — super 단락보다 먼저 본다. 그래서 @super 버튼은 admin 에게도 숨는다(super 독점 가시성).
 * 그 외 일반 키는 flags 를 주면 super 만 키와 무관하게 통과한다(전 권한 단락). admin 은 보유 키로만 통과한다.
 */
export function hasPermission(grants: Grants, key: string | null, flags?: PrincipalFlags): boolean {
  if (key === SUPER_AUTHORITY) return flags?.isSuper === true;
  if (key === ADMIN_AUTHORITY) return isAdminOrSuper(flags);
  if (bypassesPermission(flags)) return true;
  if (key === null || key === '') return true;
  return key in grants.permissions;
}

/**
 * 위임 경계 — 부여하려는 권한 키들 중 부여자(grants)가 직접 갖지 못한 것들을 돌려준다(빈 배열=전부 위임 가능).
 * 비-super 위임자(admin 포함)는 자기가 가진 권한만 남에게 줄 수 있다(못 가진 건 못 줌) — 이 함수가 그 "초과분"을 가려낸다.
 * flags 를 주면 super 는 그 도메인 전 권한이라 못 가진 권한도 전부 위임 가능(초과분 없음·hasPermission 단락 재사용).
 * flags 미전달이면 단락 없이 보유 권한만으로 판정(파리티).
 */
export function permissionsBeyondGrants(
  grants: Grants,
  keys: string[],
  flags?: PrincipalFlags,
): string[] {
  return keys.filter((key) => !hasPermission(grants, key, flags));
}

/**
 * grants 의 row_scope 키들을 기여자 레지스트리로 풀어 하나의 추가 scope 로 합성한다 — 행 수준 권한의
 * 단일 합성 지점. row_scope 없는 권한만 있으면 빈 객체(파리티 — 기존 쿼리와 동일). 같은 컬럼 키가
 * 여러 기여자에서 나오면 뒤가 덮는다(키는 코드·레지스트리 소유 — 충돌 책임도 등록측).
 */
export function buildRowScope(
  grants: Grants,
  principal: AuthPrincipal,
  registry: RowScopeContributorRegistry,
): Scope {
  const merged: Scope = {};
  const scopeKeys = new Set(
    Object.values(grants.permissions).filter((key): key is string => key !== null),
  );
  for (const key of scopeKeys) {
    Object.assign(merged, registry.resolve(key)(principal));
  }
  return merged;
}

/**
 * auth(권한 키)가 걸린 항목 목록을 grants 로 거른다 — 키 없는(null) 항목은 무제한(항상 통과).
 * flags 를 주면 super 는 모든 버튼을 본다(admin 은 보유 키·@admin 토큰 버튼만). 구조 타입이라 화면 메타의 마스터·상세 버튼 등 같은 형상이면
 * 어디든 동작한다(모듈 결합 0).
 */
export function filterByPermission<T extends { auth: string | null }>(
  items: T[],
  grants: Grants,
  flags?: PrincipalFlags,
): T[] {
  return items.filter((item) => hasPermission(grants, item.auth, flags));
}

/**
 * authority 가 걸린 트리를 거른다 — 허용 안 되는 노드는 자식까지 통째로 제외(숨김). 항목 해석은 hasRole 과
 * 동일(특수 토큰 @super·@admin + 일반 역할 + super 단락). 구조 타입이라 메뉴 트리(MenuNode)든 같은 형상의
 * 다른 트리든 동작한다(모듈 결합 0).
 */
export function filterTreeByAuthority<T extends { authority: string[] | null; children: T[] }>(
  nodes: T[],
  grants: Grants,
  flags?: PrincipalFlags,
): T[] {
  return nodes
    .filter((node) => hasRole(grants, node.authority, flags))
    .map((node) => ({ ...node, children: filterTreeByAuthority(node.children, grants, flags) }));
}
