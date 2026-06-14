import { randomUUID } from 'crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import { TENANT_CONTEXT, TenantContext } from '../../../../shared/tenant/tenant-context';
import { Grants } from '../../../domain/model/grants';
import { Permission, Role, UserAccount } from '../../../domain/model/user-account';
import {
  AccountProfilePatch,
  AuthAccountStore,
  LoginStatePatch,
  MoveAccountResult,
  NewPermission,
  NewUserAccount,
  UserAccountWithDomain,
} from '../../../domain/port/out/auth-account-store';
import { PermissionOrmEntity } from './permission.orm-entity';
import { RoleOrmEntity } from './role.orm-entity';
import { RolePermissionOrmEntity } from './role-permission.orm-entity';
import { UserOrmEntity } from './user.orm-entity';
import { UserRoleOrmEntity } from './user-role.orm-entity';

/** users 행 → 도메인 계정 복원 — 테넌트·감사 컬럼은 영속 전용이라 도메인에 올리지 않는다. */
function toUserAccount(orm: UserOrmEntity): UserAccount {
  return {
    id: orm.id,
    loginId: orm.loginId,
    name: orm.name,
    isSuper: orm.isSuper,
    isAdmin: orm.isAdmin,
    passwordHash: orm.passwordHash,
    status: orm.status,
    failedLoginCount: orm.failedLoginCount,
    lockedUntil: orm.lockedUntil,
    lastLoginAt: orm.lastLoginAt,
  };
}

/**
 * 인증 계정/RBAC 저장소 포트의 TypeORM(Postgres) 구현 — 5테이블(users·roles·permissions·
 * role_permissions·user_roles) 접근의 유일 지점.
 *
 * 역할: 모든 읽기/쓰기를 현재 테넌트로 스코프하고, 연결 테이블 쓰기는 기존 쌍을 걸러 멱등으로 만든다.
 * 운영: 로그인(계정 조회·상태 갱신)·grants 로드(요청 캐시 미스 때)·시드/관리 쓰기(저빈도)가 들어온다.
 *       insert 는 creator/updater 를 현재 principal 로 기록한다(미인증 흐름·시드는 null).
 */
@Injectable()
export class TypeOrmAuthAccountStore implements AuthAccountStore {
  private readonly logger = new Logger(TypeOrmAuthAccountStore.name);

  constructor(
    @InjectRepository(UserOrmEntity) private readonly users: Repository<UserOrmEntity>,
    @InjectRepository(RoleOrmEntity) private readonly roles: Repository<RoleOrmEntity>,
    @InjectRepository(PermissionOrmEntity)
    private readonly permissions: Repository<PermissionOrmEntity>,
    @InjectRepository(RolePermissionOrmEntity)
    private readonly rolePermissions: Repository<RolePermissionOrmEntity>,
    @InjectRepository(UserRoleOrmEntity)
    private readonly userRoles: Repository<UserRoleOrmEntity>,
    @Inject(TENANT_CONTEXT) private readonly tenant: TenantContext,
    @Inject(CURRENT_PRINCIPAL) private readonly principal: CurrentPrincipal,
  ) {}

  // 표준 컬럼(식별자·테넌트·감사)을 서버 권위로 채운 새 행 골격 — 모든 insert 가 공유한다.
  private newRowBase() {
    const principalId = this.principal.get()?.userId ?? null;
    return {
      id: randomUUID(),
      domainId: this.tenant.domainId(),
      creatorId: principalId,
      updaterId: principalId,
    };
  }

  async findUserByLoginId(loginId: string): Promise<UserAccount | null> {
    const row = await this.users.findOne({
      where: { loginId, domainId: this.tenant.domainId() },
    });
    return row ? toUserAccount(row) : null;
  }

  async findUserById(id: string): Promise<UserAccount | null> {
    const row = await this.users.findOne({ where: { id, domainId: this.tenant.domainId() } });
    return row ? toUserAccount(row) : null;
  }

  async findAllUsers(): Promise<UserAccount[]> {
    const rows = await this.users.find({
      where: { domainId: this.tenant.domainId() },
      order: { loginId: 'ASC' },
    });
    return rows.map(toUserAccount);
  }

  async findAllUsersAcrossDomains(): Promise<UserAccountWithDomain[]> {
    // 테넌트 스코프를 의도적으로 벗는 유일 읽기 — super 전역 목록 전용(별도 메서드라 우발 누수 차단).
    const rows = await this.users.find({ order: { domainId: 'ASC', loginId: 'ASC' } });
    return rows.map((row) => ({ ...toUserAccount(row), domainId: row.domainId }));
  }

  countUsersByDomain(domainId: number): Promise<number> {
    // cross-domain 카운트 — 지정 도메인을 직접 센다(활성 테넌트 무관). 빈 도메인 삭제 정책 전용.
    return this.users.count({ where: { domainId } });
  }

  countRolesByDomain(domainId: number): Promise<number> {
    return this.roles.count({ where: { domainId } });
  }

  async insertUser(input: NewUserAccount): Promise<UserAccount> {
    const saved = await this.users.save({
      ...this.newRowBase(),
      loginId: input.loginId,
      name: input.name,
      isSuper: input.isSuper ?? false,
      isAdmin: input.isAdmin ?? false,
      passwordHash: input.passwordHash,
      status: 'active',
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: null,
    });
    this.logger.log(`계정 insert (loginId=${saved.loginId})`);
    return toUserAccount(saved);
  }

  async updateLoginState(id: string, patch: LoginStatePatch): Promise<void> {
    // 보낸 필드만 갱신한다 — 로그인 경로의 상태 컬럼 외에는 손대지 않는다.
    await this.users.update({ id, domainId: this.tenant.domainId() }, { ...patch });
  }

  async updateAccountProfile(id: string, patch: AccountProfilePatch): Promise<boolean> {
    // 현재 테넌트의 계정만 갱신한다 — 보낸 필드(이름·상태)만, 자격·잠금은 건드리지 않는다.
    const result = await this.users.update({ id, domainId: this.tenant.domainId() }, { ...patch });
    return (result.affected ?? 0) > 0;
  }

  async updateAccountFlags(
    id: string,
    flags: { isSuper: boolean; isAdmin: boolean },
  ): Promise<boolean> {
    // 현재(활성) 테넌트의 계정만 — super 가 전환한 도메인 안에서만 레벨을 바꾼다(타 도메인=affected 0).
    const result = await this.users.update(
      { id, domainId: this.tenant.domainId() },
      { isSuper: flags.isSuper, isAdmin: flags.isAdmin },
    );
    return (result.affected ?? 0) > 0;
  }

  async moveAccountToDomain(id: string, targetDomainId: number): Promise<MoveAccountResult> {
    const sourceDomainId = this.tenant.domainId();
    const updaterId = this.principal.get()?.userId ?? null;
    // 역할 정리와 도메인 변경을 한 트랜잭션으로 — 부분 적용으로 어중간한 잔여 권한이 남지 않게 한다.
    return this.users.manager.transaction(async (manager) => {
      const users = manager.getRepository(UserOrmEntity);
      const account = await users.findOne({ where: { id, domainId: sourceDomainId } });
      if (!account) return 'not-found'; // 활성 도메인에 없는 계정 — 전환 후 운영하라는 신호.
      // 대상 도메인에 같은 아이디가 있으면 (domain_id, login_id) 유일 제약에 걸린다 — 미리 막아 명확히 안내한다.
      const clash = await users.findOne({
        where: { loginId: account.loginId, domainId: targetDomainId },
      });
      if (clash) return 'login-conflict';
      // 역할 배정은 도메인 종속 — 옮기기 전 활성 도메인의 user_roles 를 모두 끊는다(잔여 권한 0).
      await manager.getRepository(UserRoleOrmEntity).delete({ userId: id, domainId: sourceDomainId });
      // 소속 도메인을 바꾼다 — 갱신자도 현재 운영자로 기록한다.
      await users.update({ id, domainId: sourceDomainId }, { domainId: targetDomainId, updaterId });
      this.logger.log(`계정 도메인 이동 (id=${id}, ${sourceDomainId}→${targetDomainId})`);
      return 'moved';
    });
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<boolean> {
    // 비밀번호 리셋 — 현재 테넌트로 스코프. 잠금/상태는 건드리지 않는다.
    const result = await this.users.update({ id, domainId: this.tenant.domainId() }, { passwordHash });
    return (result.affected ?? 0) > 0;
  }

  async clearLoginLock(id: string): Promise<boolean> {
    // 잠금 해제 — 실패 카운트 0·잠금 시각 제거. 현재 테넌트로 스코프.
    const result = await this.users.update(
      { id, domainId: this.tenant.domainId() },
      { failedLoginCount: 0, lockedUntil: null },
    );
    return (result.affected ?? 0) > 0;
  }

  async findRoleByName(name: string): Promise<Role | null> {
    const row = await this.roles.findOne({ where: { name, domainId: this.tenant.domainId() } });
    return row ? { id: row.id, name: row.name, description: row.description } : null;
  }

  async findRoleById(id: string): Promise<Role | null> {
    const row = await this.roles.findOne({ where: { id, domainId: this.tenant.domainId() } });
    return row ? { id: row.id, name: row.name, description: row.description } : null;
  }

  async permissionKeysOfRole(roleId: string): Promise<string[]> {
    const domainId = this.tenant.domainId();
    // 역할의 권한 연결을 모아서(batch in) 권한 키로 푼다 — 위임 경계 검사용. 타 테넌트 행은 스코프에서 빠진다.
    const links = await this.rolePermissions.find({ where: { roleId, domainId } });
    const ids = links.map((link) => link.permissionId);
    if (ids.length === 0) return [];
    const rows = await this.permissions.find({ where: { id: In(ids), domainId } });
    return rows.map((row) => row.key);
  }

  async permissionKeysByRole(roleIds: string[]): Promise<Map<string, string[]>> {
    const domainId = this.tenant.domainId();
    // 키 없는 역할도 빈 배열로 들어가게 모든 역할 id 를 먼저 깔아 둔다.
    const result = new Map<string, string[]>(roleIds.map((id) => [id, []]));
    if (roleIds.length === 0) return result;
    // 두 쿼리(역할-권한 링크 batch in → 권한 키 batch in)로 N+1 을 피한다. 타 테넌트 행은 스코프에서 빠진다.
    const links = await this.rolePermissions.find({ where: { roleId: In(roleIds), domainId } });
    const permIds = [...new Set(links.map((link) => link.permissionId))];
    if (permIds.length === 0) return result;
    const rows = await this.permissions.find({ where: { id: In(permIds), domainId } });
    const keyById = new Map(rows.map((row) => [row.id, row.key]));
    for (const link of links) {
      const key = keyById.get(link.permissionId);
      if (key) result.get(link.roleId)?.push(key);
    }
    return result;
  }

  async findAllRoles(): Promise<Role[]> {
    const rows = await this.roles.find({
      where: { domainId: this.tenant.domainId() },
      order: { name: 'ASC' },
    });
    return rows.map((row) => ({ id: row.id, name: row.name, description: row.description }));
  }

  async insertRole(name: string, description: string | null): Promise<Role> {
    const saved = await this.roles.save({ ...this.newRowBase(), name, description });
    return { id: saved.id, name: saved.name, description: saved.description };
  }

  async rolesOfUser(userId: string): Promise<Role[]> {
    const domainId = this.tenant.domainId();
    const links = await this.userRoles.find({ where: { userId, domainId } });
    const ids = links.map((link) => link.roleId);
    if (ids.length === 0) return [];
    const rows = await this.roles.find({ where: { id: In(ids), domainId } });
    return rows.map((row) => ({ id: row.id, name: row.name, description: row.description }));
  }

  async userIdsByRole(roleId: string): Promise<string[]> {
    // 역할-사용자 연결을 현재 테넌트로 스코프해 사용자 id 만 모은다(담당 계정 팝업의 초기 체크 상태).
    const links = await this.userRoles.find({ where: { roleId, domainId: this.tenant.domainId() } });
    return links.map((link) => link.userId);
  }

  async removeRolePermission(roleId: string, permissionKey: string): Promise<void> {
    const domainId = this.tenant.domainId();
    const permission = await this.permissions.findOne({ where: { key: permissionKey, domainId } });
    if (!permission) return; // 없는 권한이면 뗄 것도 없다(멱등).
    await this.rolePermissions.delete({ roleId, permissionId: permission.id, domainId });
  }

  async removeUserRole(userId: string, roleId: string): Promise<void> {
    await this.userRoles.delete({ userId, roleId, domainId: this.tenant.domainId() });
  }

  async findAllPermissions(): Promise<Permission[]> {
    const rows = await this.permissions.find({ where: { domainId: this.tenant.domainId() } });
    return rows.map((row) => ({
      id: row.id,
      key: row.key,
      name: row.name,
      rowScope: row.rowScope,
      description: row.description,
    }));
  }

  async findPermissionByKey(key: string): Promise<Permission | null> {
    const row = await this.permissions.findOne({
      where: { key, domainId: this.tenant.domainId() },
    });
    return row
      ? { id: row.id, key: row.key, name: row.name, rowScope: row.rowScope, description: row.description }
      : null;
  }

  async insertPermission(input: NewPermission): Promise<Permission> {
    const saved = await this.permissions.save({
      ...this.newRowBase(),
      key: input.key,
      name: input.name,
      rowScope: input.rowScope ?? null,
      description: input.description ?? null,
    });
    return { id: saved.id, key: saved.key, name: saved.name, rowScope: saved.rowScope, description: saved.description };
  }

  async addRolePermissions(roleId: string, permissionIds: string[]): Promise<number> {
    if (permissionIds.length === 0) return 0;
    // 이미 연결된 쌍을 걸러 새 쌍만 모아 한 번에 insert 한다(멱등·batch).
    const existing = await this.rolePermissions.find({
      where: { roleId, domainId: this.tenant.domainId() },
    });
    const linked = new Set(existing.map((row) => row.permissionId));
    const fresh = permissionIds.filter((permissionId) => !linked.has(permissionId));
    if (fresh.length === 0) return 0;
    await this.rolePermissions.save(
      fresh.map((permissionId) => ({ ...this.newRowBase(), roleId, permissionId })),
    );
    return fresh.length;
  }

  async addUserRole(userId: string, roleId: string): Promise<void> {
    const existing = await this.userRoles.findOne({
      where: { userId, roleId, domainId: this.tenant.domainId() },
    });
    if (existing) return;
    await this.userRoles.save({ ...this.newRowBase(), userId, roleId });
  }

  async loadGrants(userId: string): Promise<Grants> {
    const domainId = this.tenant.domainId();
    // 연결 테이블을 단계별로 모아서(batch in) 푼다 — 역할 이름 목록과 권한 키→row_scope 맵.
    const roleLinks = await this.userRoles.find({ where: { userId, domainId } });
    const roleIds = roleLinks.map((link) => link.roleId);
    if (roleIds.length === 0) return { roles: [], permissions: {} };

    const [roleRows, permissionLinks] = await Promise.all([
      this.roles.find({ where: { id: In(roleIds), domainId } }),
      this.rolePermissions.find({ where: { roleId: In(roleIds), domainId } }),
    ]);
    const permissionIds = [...new Set(permissionLinks.map((link) => link.permissionId))];
    const permissionRows =
      permissionIds.length > 0
        ? await this.permissions.find({ where: { id: In(permissionIds), domainId } })
        : [];

    const permissions: Record<string, string | null> = {};
    for (const row of permissionRows) permissions[row.key] = row.rowScope;
    return { roles: roleRows.map((row) => row.name), permissions };
  }
}
