import { AccountLevel } from '../../../domain/model/account-level';
import { Permission, Role } from '../../../domain/model/user-account';
import { NewPermission } from '../../../domain/port/out/auth-account-store';
import { GridPage } from '../../../../shared/query/grid-query';

export const MANAGE_DOMAIN_ACCOUNTS_USE_CASE = Symbol('MANAGE_DOMAIN_ACCOUNTS_USE_CASE');

/**
 * 계정 그리드 한 행 — 계정 관리 화면(메타 master-detail)의 마스터 그리드가 쓰는 표 형태.
 * 자격 해시는 절대 담지 않는다. isAdmin·active 는 그리드가 토글하는 표시값(편집 컬럼)이고, level·status 는
 * 저장 시 diff 기준이 되는 캐리값(컬럼 미표시), domainId 는 우측 도메인 배정의 현재 소속, domain 은 도메인 이름.
 */
export interface AccountGridRow {
  id: string;
  loginId: string;
  name: string;
  // 관리자 체크(편집 표시값) — level≠'normal' 에서 파생. 저장은 캐리 level 과 diff 한다.
  isAdmin: boolean;
  // 활성 체크(편집 표시값) — status==='active' 에서 파생. 저장은 캐리 status 와 diff 한다.
  active: boolean;
  status: string;
  level: AccountLevel;
  domainId: number;
  domain: string;
}

/**
 * 도메인 배정 옵션 한 행 — 계정 관리 우측 detail(도메인 배정) 그리드가 쓰는 형태.
 * checked 는 현재 소속이면 true(radio 초기 체크), domainId 는 이동 대상(캐리), id 는 그리드 행 식별(idField).
 */
export interface AccountDomainOptionRow {
  id: string;
  domainId: number;
  checked: boolean;
  name: string;
  description: string | null;
}

/** 역할 그리드 한 행 — 역할 관리 화면(메타 grid)의 행. id 는 [담당 계정]·[권한 설정] 버튼의 행 식별자. */
export interface RoleGridRow {
  id: string;
  name: string;
  description: string;
}

/**
 * 역할 목록 한 건 — 역할→계정 배정 모달이 쓰는 형태. grantable 은 **요청 부여자 기준** 위임 가능 여부:
 * 그 역할의 권한 전부가 부여자 보유분 안이면 true(super 는 전부 true). 클라는 이 플래그만 읽어 비-super 에게
 * 부여 불가 역할을 숨긴다(표시 경계). 서버 assignRole 이 최종 재강제하므로 표시는 UX·escalation 시도 감소용.
 */
export interface RoleListItem extends Role {
  grantable: boolean;
}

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
  /**
   * 계정 그리드 한 페이지 — 계정 관리 화면(메타 master-detail)의 마스터 그리드 소스(grid-query).
   * admin 은 자기 도메인 계정(super 계정 숨김), super 는 전 도메인 계정을 본다. 검색·정렬·페이징은
   * 화이트리스트로 인메모리 적용한다(목록이 도메인당 소규모).
   */
  accountsGrid(raw: Record<string, string | undefined>): Promise<GridPage<AccountGridRow>>;
  /**
   * 도메인 배정 옵션 — 우측 detail(도메인 배정) 그리드 소스. super 는 활성 도메인 전체(현재 소속 1건 checked),
   * 비-super 는 계정의 현재 소속 1건만(읽기 표시). 계정이 안 보이면 빈 배열.
   */
  domainOptions(accountId: string): Promise<AccountDomainOptionRow[]>;
  accountRoles(userId: string): Promise<Role[]>;
  /** 역할 목록 — 역할→계정 배정 모달의 소스. grantable(요청 부여자 기준 위임 가능)을 동반한다. */
  listRoles(): Promise<RoleListItem[]>;
  /** 역할 그리드 한 페이지 — 역할 관리 화면(메타 grid)의 소스(grid-query: 이름 검색·정렬·페이징). */
  rolesGrid(raw: Record<string, string | undefined>): Promise<GridPage<RoleGridRow>>;
  /** 한 역할을 담당(보유)한 계정 목록 — [담당 계정] 팝업의 초기 체크 상태(자기 도메인·super 계정 제외). */
  accountsOfRole(roleId: string): Promise<AccountView[]>;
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
