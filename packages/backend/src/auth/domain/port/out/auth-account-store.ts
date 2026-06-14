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

/** 운영자가 바꾸는 계정 프로필 — 보낸 필드만 갱신한다(이름·상태). 자격·잠금 카운터는 건드리지 않는다. */
export interface AccountProfilePatch {
  name?: string;
  status?: string;
}

/** cross-domain 계정 한 건 — super 전역 목록 전용(어느 도메인 소속인지 함께 본다). 도메인 격리를 벗는 유일 읽기. */
export interface UserAccountWithDomain extends UserAccount {
  domainId: number;
}

/** 계정 도메인 이동 결과 — moved=옮김, not-found=활성 도메인에 없음, login-conflict=대상 도메인에 같은 아이디. */
export type MoveAccountResult = 'moved' | 'not-found' | 'login-conflict';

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
  /** 현재 테넌트의 모든 계정 — admin 영역 계정 목록이 쓴다. */
  findAllUsers(): Promise<UserAccount[]>;
  /** 모든 도메인의 모든 계정(소속 domainId 동반) — super 전역 목록 전용. 테넌트 스코프를 벗는 유일 읽기. */
  findAllUsersAcrossDomains(): Promise<UserAccountWithDomain[]>;
  /**
   * 한 도메인에 속한 계정 수 — cross-domain(활성 테넌트와 무관하게 지정 도메인을 센다). "빈 도메인만 삭제"
   * 정책이 임의 도메인의 계정 잔여를 확인할 때 쓴다(super 영역 전용).
   */
  countUsersByDomain(domainId: number): Promise<number>;
  /**
   * 한 도메인에 속한 역할 수 — cross-domain. "빈 도메인만 삭제" 정책이 임의 도메인의 역할 잔여를 확인할 때 쓴다.
   */
  countRolesByDomain(domainId: number): Promise<number>;
  insertUser(input: NewUserAccount): Promise<UserAccount>;
  /** 로그인 시도에 따른 상태(실패 카운트·잠금·최근 로그인)만 갱신한다. */
  updateLoginState(id: string, patch: LoginStatePatch): Promise<void>;
  /** 운영자가 계정 프로필(이름·상태)을 갱신한다 — 현재 테넌트로 스코프. 없는 계정이면 false. */
  updateAccountProfile(id: string, patch: AccountProfilePatch): Promise<boolean>;
  /** 계정 운영 플래그(is_super/is_admin)를 설정한다 — 현재 테넌트로 스코프. 없는 계정이면 false. */
  updateAccountFlags(id: string, flags: { isSuper: boolean; isAdmin: boolean }): Promise<boolean>;
  /**
   * 계정을 대상 도메인으로 옮긴다 — 현재(활성) 테넌트의 계정만 대상이다. 옮기면서 이 계정의 역할 배정(user_roles)을
   * 모두 끊는다(역할은 도메인 종속이라 새 도메인으로 따라오지 않는다). 대상 도메인에 같은 loginId 가 이미 있으면
   * 옮기지 않고 login-conflict 를 돌려준다((domain_id, login_id) 유일 제약). 역할 정리와 도메인 변경은 한 트랜잭션.
   */
  moveAccountToDomain(id: string, targetDomainId: number): Promise<MoveAccountResult>;
  /** 계정 비밀번호 해시를 교체한다 — 현재 테넌트로 스코프. 없는 계정이면 false. */
  updatePasswordHash(id: string, passwordHash: string): Promise<boolean>;
  /** 로그인 잠금을 푼다(실패 카운트 0·잠금 해제) — 현재 테넌트로 스코프. 없는 계정이면 false. */
  clearLoginLock(id: string): Promise<boolean>;

  findRoleByName(name: string): Promise<Role | null>;
  findRoleById(id: string): Promise<Role | null>;
  /** 현재 테넌트의 모든 역할 — admin 영역 역할 목록이 쓴다. */
  findAllRoles(): Promise<Role[]>;
  insertRole(name: string, description: string | null): Promise<Role>;

  /** 한 역할이 가진 권한 키 목록 — 위임 경계 검사(역할의 권한 ⊆ 부여자 권한)가 쓴다. 현재 테넌트로 스코프. */
  permissionKeysOfRole(roleId: string): Promise<string[]>;
  /**
   * 여러 역할의 권한 키 목록을 한 번에(role_id→키[]) — 역할 목록의 위임 가능(grantable) 계산이 쓴다.
   * 역할별 permissionKeysOfRole 을 N+1 로 부르지 않고 두 쿼리로 모은다. 키 없는 역할도 빈 배열로 포함한다.
   */
  permissionKeysByRole(roleIds: string[]): Promise<Map<string, string[]>>;
  /** 한 사용자가 가진 역할 목록 — admin 영역 계정 상세가 쓴다. 현재 테넌트로 스코프. */
  rolesOfUser(userId: string): Promise<Role[]>;
  /** 한 역할을 가진 사용자 id 목록 — 역할 관리의 [담당 계정] 팝업이 쓴다. 현재 테넌트로 스코프. */
  userIdsByRole(roleId: string): Promise<string[]>;
  /** 역할에서 권한 키 하나를 뗀다(없으면 무시·멱등) — 회수는 de-escalation 이라 위임 검사 없음. */
  removeRolePermission(roleId: string, permissionKey: string): Promise<void>;
  /** 사용자에서 역할 하나를 뗀다(없으면 무시·멱등). */
  removeUserRole(userId: string, roleId: string): Promise<void>;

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
