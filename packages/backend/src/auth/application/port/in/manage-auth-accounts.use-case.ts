import { NewPermission } from '../../../domain/port/out/auth-account-store';
import { Permission, Role, UserAccount } from '../../../domain/model/user-account';

export const MANAGE_AUTH_ACCOUNTS_USE_CASE = Symbol('MANAGE_AUTH_ACCOUNTS_USE_CASE');

/** 계정 보장 입력 — password 는 평문(여기서 정책 검사·해시). null = 외부 전략(SSO) 전용 계정. */
export interface EnsureUserInput {
  loginId: string;
  name: string;
  password: string | null;
  // 플랫폼 운영자(super)·도메인 운영자(admin) 여부 — 미지정이면 둘 다 false(일반 사용자).
  isSuper?: boolean;
  isAdmin?: boolean;
}

/**
 * 계정/역할/권한 관리 입력 포트 — 시드(seedAuthAdmin)·테스트·관리 화면(후속)이 쓰는 쓰기 진입점.
 *
 * 역할: 모든 메서드는 멱등(있으면 그대로·없으면 생성)이고, 역할/권한을 바꾸는 쓰기는 grants 캐시를
 *       무효화해 다음 요청부터 즉시 반영시킨다 — 권한 쓰기와 캐시 무효화의 일원화 지점.
 */
export interface ManageAuthAccountsUseCase {
  findUser(loginId: string): Promise<UserAccount | null>;
  /** 계정 보장 — 이미 있으면 그대로 돌려준다(비밀번호를 덮지 않는다). 새 비밀번호는 정책 검사 후 해시. */
  ensureUser(input: EnsureUserInput): Promise<UserAccount>;
  /** 역할 보장 — 이름으로 찾고 없으면 생성. */
  ensureRole(name: string, description?: string | null): Promise<Role>;
  /** 권한 보장 — 키로 찾고 없으면 생성. */
  ensurePermission(input: NewPermission): Promise<Permission>;
  /** 역할에 현재 테넌트의 모든 권한을 단다(멱등) — 새로 단 개수를 돌려준다. */
  grantAllPermissionsToRole(roleId: string): Promise<number>;
  /** 역할에 권한 키 하나를 단다(멱등) — 미등록 키는 무엇을 먼저 만들지 안내하며 던진다. */
  grantPermissionToRole(roleId: string, permissionKey: string): Promise<void>;
  /** 사용자에게 역할을 단다(멱등). */
  assignRole(userId: string, roleId: string): Promise<void>;
}
