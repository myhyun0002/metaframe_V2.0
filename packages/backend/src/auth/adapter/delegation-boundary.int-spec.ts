import { ForbiddenException, INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthPrincipal } from '../../shared/auth/auth-principal';
import { CURRENT_PRINCIPAL, CurrentPrincipalContext } from '../../shared/auth/current-principal';
import { RequestTenantContext } from '../../shared/tenant/request-tenant-context';
import { TENANT_CONTEXT } from '../../shared/tenant/tenant-context';
import { buildPlatformDataSourceOptions } from '../../platform/adapter/out/persistence/typeorm.options';
import { DEFAULT_DOMAIN_NAME } from '../../platform/adapter/out/tenant/static-tenant-context';
import { PlatformModule } from '../../platform/adapter/platform.module';
import { DynamicEntityModule } from '../../platform/dynamic-entity/adapter/dynamic-entity.module';
import { AUTHORIZATION, Authorization } from '../application/port/in/authorization.use-case';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from '../application/port/in/manage-auth-accounts.use-case';
import {
  MANAGE_DOMAIN_ACCOUNTS_USE_CASE,
  ManageDomainAccountsUseCase,
} from '../application/port/in/manage-domain-accounts.use-case';
import { AuthModule } from './auth.module';

/**
 * S3 스파이크 — 위임 경계(admin 은 가진 권한만 위임·타 도메인 비노출)를 use case 레벨로 실측.
 * 핵심: admin 이 자기가 없는 권한을 역할에 달거나 그 권한을 가진 역할을 부여하면 403, 가진 범위면 허용,
 *       타 도메인 역할 대상이면 404. super 는 도메인 셋업 권한이라 면제. 검사는 요청 principal grants 기준.
 */
describe('S3 위임 경계 — admin 은 가진 권한만 위임, 타 도메인은 비노출', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let tenant: RequestTenantContext;
  let principals: CurrentPrincipalContext;
  let accounts: ManageAuthAccountsUseCase;
  let domainAccounts: ManageDomainAccountsUseCase;
  let authorization: Authorization;
  let domainA: number;
  let domainB: number;
  let adminPrincipal: AuthPrincipal;
  let targetRoleId: string; // admin 이 권한을 달 빈 역할(자기 도메인)
  let fullRoleId: string; // p1+p2 둘 다 가진 역할(admin 은 p2 가 없어 부여 불가)
  let limitedRoleId: string; // p1 만 가진 역할(admin 권한 범위 — 부여 가능)
  let foreignRoleId: string; // 도메인 B 의 역할(admin=A 에겐 404)
  let memberUserId: string;
  const P1 = 'res:p1';
  const P2 = 'res:p2';

  beforeAll(async () => {
    process.env.SESSION_SECRET = 'it-session-secret';
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        PlatformModule,
        DynamicEntityModule,
        AuthModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<RequestTenantContext>(TENANT_CONTEXT, { strict: false });
    principals = app.get<CurrentPrincipalContext>(CURRENT_PRINCIPAL, { strict: false });
    accounts = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE, { strict: false });
    domainAccounts = app.get<ManageDomainAccountsUseCase>(MANAGE_DOMAIN_ACCOUNTS_USE_CASE, { strict: false });
    authorization = app.get<Authorization>(AUTHORIZATION, { strict: false });

    domainA = tenant.domainId();
    domainB = domainA + 1;
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now()), ($3, $4, now(), now())`,
      [domainA, DEFAULT_DOMAIN_NAME, domainB, 'tenant-b'],
    );

    // 도메인 A — 권한 두 개, admin 은 p1 만 가진 역할을 가진다(p2 는 못 가짐).
    await tenant.run(domainA, async () => {
      await accounts.ensurePermission({ key: P1, name: '권한1' });
      await accounts.ensurePermission({ key: P2, name: '권한2' });
      const adminRole = await accounts.ensureRole('limited-admin', 'p1 만 가진 운영 역할');
      await accounts.grantPermissionToRole(adminRole.id, P1);
      const admin = await accounts.ensureUser({
        loginId: 'domadmin',
        name: '도메인 운영자',
        password: 'dom-pass-1234',
        isAdmin: true,
      });
      await accounts.assignRole(admin.id, adminRole.id);

      const target = await accounts.ensureRole('target', '권한을 달 빈 역할');
      targetRoleId = target.id;
      const full = await accounts.ensureRole('full', 'p1+p2 역할');
      await accounts.grantPermissionToRole(full.id, P1);
      await accounts.grantPermissionToRole(full.id, P2);
      fullRoleId = full.id;
      const limited = await accounts.ensureRole('limited', 'p1 역할');
      await accounts.grantPermissionToRole(limited.id, P1);
      limitedRoleId = limited.id;

      const member = await accounts.ensureUser({
        loginId: 'member',
        name: '구성원',
        password: 'member-pass-1234',
      });
      memberUserId = member.id;

      // admin 의 principal 을 스냅샷으로 만든다(grants=p1) — 바인딩에 쓴다.
      const snapshot = await authorization.snapshotOf(admin.id);
      adminPrincipal = snapshot!.principal;
    });

    // 도메인 B — admin(A) 에겐 보이지 않을 역할.
    await tenant.run(domainB, async () => {
      const foreign = await accounts.ensureRole('b-role', '다른 도메인 역할');
      foreignRoleId = foreign.id;
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  /** admin principal 로 활성 도메인 A 안에서 실행한다 — 미들웨어의 테넌트·principal 바인딩을 모사. */
  function asAdmin<T>(fn: () => Promise<T>): Promise<T> {
    return tenant.run(domainA, () => principals.bind({ principal: adminPrincipal, rowScope: {} }, fn));
  }

  it('admin 이 가진 권한(p1)은 역할에 부여할 수 있다', async () => {
    await asAdmin(() => domainAccounts.grantPermissionToRole(targetRoleId, P1));
    const keys = await dataSource.query(
      `SELECT p.key FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = $1`,
      [targetRoleId],
    );
    expect(keys.map((r: { key: string }) => r.key)).toContain(P1);
  });

  it('admin 이 못 가진 권한(p2)은 역할에 부여하지 못한다(403)', async () => {
    await expect(asAdmin(() => domainAccounts.grantPermissionToRole(targetRoleId, P2))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('admin 권한 범위의 역할(limited=p1)은 사용자에게 부여할 수 있다', async () => {
    await asAdmin(() => domainAccounts.assignRole(memberUserId, limitedRoleId));
    const [row] = await dataSource.query(
      `SELECT count(*)::int AS n FROM user_roles WHERE user_id = $1 AND role_id = $2`,
      [memberUserId, limitedRoleId],
    );
    expect(row.n).toBe(1);
  });

  it('admin 권한을 넘는 역할(full=p1+p2)은 사용자에게 부여하지 못한다(403)', async () => {
    await expect(asAdmin(() => domainAccounts.assignRole(memberUserId, fullRoleId))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('타 도메인(B)의 역할을 대상으로 하면 404(보이지 않음)', async () => {
    await expect(asAdmin(() => domainAccounts.grantPermissionToRole(foreignRoleId, P1))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(asAdmin(() => domainAccounts.assignRole(memberUserId, foreignRoleId))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
