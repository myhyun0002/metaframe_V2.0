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

/** principal+grants 한 묶음 — grants 캐시에 저장되는 단위(요청마다 한 번에 로드). */
export interface AuthSnapshot {
  principal: AuthPrincipal;
  grants: Grants;
}

/** 메뉴/화면 허용 판정 — 요구 역할 목록(authority)이 null/빈 배열이면 무제한, 아니면 교집합 1개 이상. */
export function hasRole(grants: Grants, roles: string[] | null): boolean {
  if (roles === null || roles.length === 0) return true;
  return roles.some((role) => grants.roles.includes(role));
}

/** 버튼/액션 허용 판정 — 요구 권한 키가 null/빈 문자열이면 무제한, 아니면 grants 에 그 키 보유. */
export function hasPermission(grants: Grants, key: string | null): boolean {
  if (key === null || key === '') return true;
  return key in grants.permissions;
}

/**
 * 위임 경계 — 부여하려는 권한 키들 중 부여자(grants)가 직접 갖지 못한 것들을 돌려준다(빈 배열=전부 위임 가능).
 * admin 은 자기가 가진 권한만 남에게 줄 수 있다(못 가진 건 못 줌) — 이 함수가 그 "초과분"을 가려낸다.
 */
export function permissionsBeyondGrants(grants: Grants, keys: string[]): string[] {
  return keys.filter((key) => !hasPermission(grants, key));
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
 * 구조 타입이라 화면 메타의 마스터·상세 버튼 등 같은 형상이면 어디든 동작한다(모듈 결합 0).
 */
export function filterByPermission<T extends { auth: string | null }>(items: T[], grants: Grants): T[] {
  return items.filter((item) => hasPermission(grants, item.auth));
}

/**
 * authority 가 걸린 트리를 역할로 거른다 — 허용 안 되는 노드는 자식까지 통째로 제외(숨김).
 * 구조 타입이라 메뉴 트리(MenuNode)든 같은 형상의 다른 트리든 동작한다(모듈 결합 0).
 */
export function filterTreeByRoles<T extends { authority: string[] | null; children: T[] }>(
  nodes: T[],
  grants: Grants,
): T[] {
  return nodes
    .filter((node) => hasRole(grants, node.authority))
    .map((node) => ({ ...node, children: filterTreeByRoles(node.children, grants) }));
}
