import { Permission, Role } from '../../../domain/model/user-account';
import { NewPermission } from '../../../domain/port/out/auth-account-store';

export const MANAGE_DOMAIN_ACCOUNTS_USE_CASE = Symbol('MANAGE_DOMAIN_ACCOUNTS_USE_CASE');

/** 계정 한 건의 표현 — admin 영역 목록/상세가 쓰는 형태(자격 해시는 절대 담지 않는다). */
export interface AccountView {
  id: string;
  loginId: string;
  name: string;
  status: string;
  isSuper: boolean;
  isAdmin: boolean;
}

/** 새 계정 입력 — admin 영역 계정 생성(비밀번호 평문, 정책 검사·해시는 내부). */
export interface NewAccountInput {
  loginId: string;
  name: string;
  password: string;
}

/** 계정 프로필 갱신 입력 — 이름·상태(active|disabled)만(자격·잠금은 건드리지 않는다). */
export interface AccountPatch {
  name?: string;
  status?: string;
}

/**
 * 도메인 운영자(admin) 영역의 계정/역할/권한 관리 입력 포트 — admin 영역 HTTP(AdminController)의 단일 진입점.
 *
 * 역할: admin 은 자기 도메인(요청 테넌트)의 계정/역할/권한을 읽고 쓴다. 권한을 *남에게 주는* 쓰기(역할 부여·
 *       권한 부여)는 위임 경계("가진 것만")를 강제하고, 그 외(목록·생성·회수)는 테넌트 스코프 안에서 자유롭다.
 *       회수는 de-escalation 이라 위임 검사가 없다. 실제 멱등 쓰기·캐시 무효화는 ManageAuthAccounts 재사용.
 * 운영: 모든 작업이 현재 요청 테넌트로 스코프된다 — 타 도메인 대상은 보이지 않아 404(super 만 전환으로 넘나든다).
 */
export interface ManageDomainAccountsUseCase {
  // 읽기 — 전부 현재 테넌트 스코프.
  listAccounts(): Promise<AccountView[]>;
  accountRoles(userId: string): Promise<Role[]>;
  listRoles(): Promise<Role[]>;
  listPermissions(): Promise<Permission[]>;
  /** 역할의 현재 보유 권한 키 목록 — 매트릭스 UI 의 격자 초기 체크 상태(자기 도메인 역할만·없으면 404). */
  rolePermissionKeys(roleId: string): Promise<string[]>;

  // 생성/갱신 — 테넌트 스코프 안에서 자유(위임 무관).
  createAccount(input: NewAccountInput): Promise<AccountView>;
  updateAccount(id: string, patch: AccountPatch): Promise<void>;
  /** 계정 비밀번호 리셋 — 정책 검사 후 해시(자기 도메인 계정만·없으면 404). */
  resetPassword(userId: string, newPassword: string): Promise<void>;
  /** 로그인 잠금 해제 — 실패 카운트·잠금 시각 제거(자기 도메인 계정만·없으면 404). */
  unlockAccount(userId: string): Promise<void>;
  createRole(name: string, description?: string | null): Promise<Role>;
  createPermission(input: NewPermission): Promise<Permission>;

  // 위임 경계 쓰기 — super 가 아니면 "가진 것만" 줄 수 있다.
  grantPermissionToRole(roleId: string, permissionKey: string): Promise<void>;
  assignRole(userId: string, roleId: string): Promise<void>;

  // 회수 — de-escalation 이라 위임 검사 없음(대상은 자기 도메인이어야 함).
  revokePermissionFromRole(roleId: string, permissionKey: string): Promise<void>;
  revokeRole(userId: string, roleId: string): Promise<void>;
}
