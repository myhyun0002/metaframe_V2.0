import { Grants } from '../../model/grants';
import { Permission, Role, UserAccount } from '../../model/user-account';

export const AUTH_ACCOUNT_STORE = Symbol('AUTH_ACCOUNT_STORE');

/** 신규 계정 입력 — passwordHash 는 이미 해시된 값(평문 금지). null = 외부 전략(SSO) 전용 계정. */
export interface NewUserAccount {
  loginId: string;
  name: string;
  passwordHash: string | null;
  // 플랫폼 운영자(super)·도메인 운영자(admin) 여부 — 미지정이면 둘 다 false(일반 사용자).
  isSuper?: boolean;
  isAdmin?: boolean;
}

/** 로그인 시도 결과로 갱신하는 상태 — 보낸 필드만 갱신한다. */
export interface LoginStatePatch {
  failedLoginCount?: number;
  lockedUntil?: Date | null;
  lastLoginAt?: Date | null;
}

/** 신규 권한 입력 — rowScope 는 행 수준 제한 키(없으면 null). */
export interface NewPermission {
  key: string;
  name: string;
  rowScope?: string | null;
  description?: string | null;
}

/**
 * 인증 계정/RBAC 저장소 출력 포트 — users·roles·permissions·role_permissions·user_roles 5테이블을
 * 한 모듈 경계 안에서 다루는 계약.
 *
 * 역할: 로그인 전략(계정 조회·잠금 상태 갱신), 권한 서비스(grants 로드), 계정 관리(시드·관리 화면)가
 *       DB 기술을 모른 채 쓰는 경계. 구현(TypeORM 어댑터)이 테넌트 스코프를 보장한다.
 * 운영: 모든 읽기/쓰기는 현재 테넌트로 스코프된다. 연결 테이블 쓰기는 멱등(이미 있으면 통과)이다.
 */
export interface AuthAccountStore {
  findUserByLoginId(loginId: string): Promise<UserAccount | null>;
  findUserById(id: string): Promise<UserAccount | null>;
  insertUser(input: NewUserAccount): Promise<UserAccount>;
  /** 로그인 시도에 따른 상태(실패 카운트·잠금·최근 로그인)만 갱신한다. */
  updateLoginState(id: string, patch: LoginStatePatch): Promise<void>;

  findRoleByName(name: string): Promise<Role | null>;
  findRoleById(id: string): Promise<Role | null>;
  insertRole(name: string, description: string | null): Promise<Role>;

  /** 한 역할이 가진 권한 키 목록 — 위임 경계 검사(역할의 권한 ⊆ 부여자 권한)가 쓴다. 현재 테넌트로 스코프. */
  permissionKeysOfRole(roleId: string): Promise<string[]>;

  findAllPermissions(): Promise<Permission[]>;
  findPermissionByKey(key: string): Promise<Permission | null>;
  insertPermission(input: NewPermission): Promise<Permission>;

  /** 역할에 권한들을 단다 — 이미 연결된 쌍은 건너뛴다(멱등). 새로 단 개수를 돌려준다. */
  addRolePermissions(roleId: string, permissionIds: string[]): Promise<number>;
  /** 사용자에게 역할을 단다 — 이미 연결돼 있으면 통과(멱등). */
  addUserRole(userId: string, roleId: string): Promise<void>;

  /** 한 사용자의 권한 스냅샷(역할 이름 + 권한 키→row_scope)을 연결 테이블로 푼다. */
  loadGrants(userId: string): Promise<Grants>;
}
