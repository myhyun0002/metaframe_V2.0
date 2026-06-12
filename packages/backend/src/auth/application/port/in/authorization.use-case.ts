import { AuthPrincipal } from '../../../../shared/auth/auth-principal';
import { Scope } from '../../../../shared/query/query-spec';
import { AuthSnapshot, Grants, PrincipalFlags } from '../../../domain/model/grants';

export const AUTHORIZATION = Symbol('AUTHORIZATION');

/**
 * 권한 체크 입력 포트 — 4계층(메뉴·화면·행·버튼/액션) 권한 판정의 단일 진입점.
 *
 * 역할: Guard(화면·액션)·메뉴 필터·인증 미들웨어(행 scope)가 전부 이 포트 하나로 판정한다(분기 0).
 *       grants 는 Redis read-through 캐시로 로드되고 역할/권한 쓰기 시 무효화돼 즉시 반영된다.
 */
export interface Authorization {
  /** 사용자의 principal+grants 스냅샷(캐시 read-through) — 사용자가 없으면 null. */
  snapshotOf(userId: string): Promise<AuthSnapshot | null>;
  /** principal 의 grants — 스냅샷에서 권한 부분만(사용자가 사라졌으면 빈 grants). */
  grantsOf(principal: AuthPrincipal): Promise<Grants>;
  /** 메뉴/화면 허용 판정 — 요구 역할 null=무제한. flags 를 주면 super/admin 은 전부 통과(단락). */
  hasRole(grants: Grants, roles: string[] | null, flags?: PrincipalFlags): boolean;
  /** 버튼/액션 허용 판정 — 요구 권한 키 null=무제한. flags 를 주면 super/admin 은 전부 통과(단락). */
  hasPermission(grants: Grants, key: string | null, flags?: PrincipalFlags): boolean;
  /** 행 수준 추가 scope 합성 — row_scope 권한이 없으면 빈 객체(기존 쿼리 파리티). */
  rowScope(grants: Grants, principal: AuthPrincipal): Scope;
  /** 현재 테넌트의 grants 캐시 전체 무효화 — 역할/권한을 바꾼 쓰기가 호출한다. */
  invalidateGrants(): Promise<void>;
  /** 현재 테넌트에 정의된 권한 키 집합(캐시 read-through) — CRUD 가드의 opt-in 판정용(정의된 키만 강제). */
  definedPermissionKeys(): Promise<Set<string>>;
}
