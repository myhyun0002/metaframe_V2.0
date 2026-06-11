import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { AUTH_CONFIG, AuthConfig } from '../auth-config';
import { passwordPolicyError } from '../domain/model/password-policy';
import { Permission, Role, UserAccount } from '../domain/model/user-account';
import {
  AUTH_ACCOUNT_STORE,
  AuthAccountStore,
  NewPermission,
} from '../domain/port/out/auth-account-store';
import { GRANTS_CACHE, GrantsCache } from '../domain/port/out/grants-cache';
import { PASSWORD_HASHER, PasswordHasher } from '../domain/port/out/password-hasher';
import {
  EnsureUserInput,
  ManageAuthAccountsUseCase,
} from './port/in/manage-auth-accounts.use-case';

/**
 * 계정/역할/권한 관리 유스케이스 — 멱등 보장 쓰기와 grants 캐시 무효화를 한 지점에 묶는다.
 *
 * 역할: 시드(seedAuthAdmin)·테스트·관리 화면(후속)의 모든 RBAC 쓰기가 여기를 지난다. 역할/권한을
 *       바꾸는 쓰기 뒤에는 반드시 grants 캐시를 비워 권한 변경이 다음 요청부터 보이게 한다(무효화 일원화).
 * 운영: 전부 멱등 — 같은 시드를 두 번 돌려도 행이 두 번 쌓이지 않고 기존 계정 비밀번호를 덮지 않는다.
 */
@Injectable()
export class ManageAuthAccountsService implements ManageAuthAccountsUseCase {
  private readonly logger = new Logger(ManageAuthAccountsService.name);

  constructor(
    @Inject(AUTH_ACCOUNT_STORE) private readonly store: AuthAccountStore,
    @Inject(GRANTS_CACHE) private readonly cache: GrantsCache,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  findUser(loginId: string): Promise<UserAccount | null> {
    return this.store.findUserByLoginId(loginId);
  }

  async ensureUser(input: EnsureUserInput): Promise<UserAccount> {
    const existing = await this.store.findUserByLoginId(input.loginId);
    // 이미 있으면 그대로 — 비밀번호·이름을 덮지 않는다(시드 재실행이 운영 계정을 건드리지 않게).
    if (existing) return existing;

    // 새 비밀번호는 정책 검사 후 해시한다. null 은 외부 전략(SSO) 전용 계정이라 해시 없이 만든다.
    let passwordHash: string | null = null;
    if (input.password !== null) {
      const policyError = passwordPolicyError(input.password, this.config.passwordMinLength);
      if (policyError) throw new BadRequestException(policyError);
      passwordHash = await this.hasher.hash(input.password);
    }
    const user = await this.store.insertUser({
      loginId: input.loginId,
      name: input.name,
      passwordHash,
      isSuper: input.isSuper,
      isAdmin: input.isAdmin,
    });
    this.logger.log(`계정 생성 (loginId=${input.loginId})`);
    return user;
  }

  async ensureRole(name: string, description: string | null = null): Promise<Role> {
    const existing = await this.store.findRoleByName(name);
    if (existing) return existing;
    const role = await this.store.insertRole(name, description);
    await this.cache.invalidateAll();
    this.logger.log(`역할 생성 (name=${name})`);
    return role;
  }

  async ensurePermission(input: NewPermission): Promise<Permission> {
    const existing = await this.store.findPermissionByKey(input.key);
    if (existing) return existing;
    const permission = await this.store.insertPermission(input);
    await this.cache.invalidateAll();
    this.logger.log(`권한 생성 (key=${input.key})`);
    return permission;
  }

  async grantAllPermissionsToRole(roleId: string): Promise<number> {
    const permissions = await this.store.findAllPermissions();
    const added = await this.store.addRolePermissions(
      roleId,
      permissions.map((permission) => permission.id),
    );
    if (added > 0) await this.cache.invalidateAll();
    return added;
  }

  async grantPermissionToRole(roleId: string, permissionKey: string): Promise<void> {
    const permission = await this.store.findPermissionByKey(permissionKey);
    if (!permission) {
      throw new BadRequestException(
        `'${permissionKey}' 권한이 없어요. ensurePermission 으로 권한을 먼저 만들어 주세요.`,
      );
    }
    const added = await this.store.addRolePermissions(roleId, [permission.id]);
    if (added > 0) await this.cache.invalidateAll();
  }

  async assignRole(userId: string, roleId: string): Promise<void> {
    await this.store.addUserRole(userId, roleId);
    await this.cache.invalidateAll();
  }
}
