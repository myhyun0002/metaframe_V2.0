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
 * 위임 경계 — super(플래그)만 자기 도메인 전 권한이라 위임 면제, 비-super 위임자(admin·일반)는 가진 권한만
 * 위임할 수 있음을 use case 레벨로 실측한다. ★escalation 0: admin 도 자기 보유분을 넘는 권한·역할은 부여하지 못한다
 * (권한 토글·역할 배정 양 경로). 핵심: super 는 자기가 못 가진 권한·초과 역할도 부여 가능(면제), admin·일반은 그러면
 * 403, 가진 범위면 허용, 타 도메인 역할 대상이면 모두 404(격리 불변). 검사는 요청 principal grants 기준.
 */
describe('위임 경계 — super 만 면제, 비-super(admin·일반)는 가진 권한만(escalation 0), 타 도메인은 비노출', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let tenant: RequestTenantContext;
  let principals: CurrentPrincipalContext;
  let accounts: ManageAuthAccountsUseCase;
  let domainAccounts: ManageDomainAccountsUseCase;
  let authorization: Authorization;
  let domainA: number;
  let domainB: number;
  let superPrincipal: AuthPrincipal; // super 위임자 — 권한 없이도 전부 위임(면제)
  let adminPrincipal: AuthPrincipal; // admin 위임자(p1 만 보유) — 우회 없이 경계 적용(escalation 0)
  let plainPrincipal: AuthPrincipal; // 비플래그 위임자(p1 만 보유) — 경계가 그대로 적용됨
  let targetRoleId: string; // 권한을 달 빈 역할(자기 도메인)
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

      // 비플래그 위임자 — p1 만 가진 역할을 받지만 super/admin 플래그는 없다(경계가 그대로 적용).
      const plainRole = await accounts.ensureRole('limited-plain', 'p1 만 가진 비플래그 위임 역할');
      await accounts.grantPermissionToRole(plainRole.id, P1);
      const plain = await accounts.ensureUser({
        loginId: 'plaindelegator',
        name: '비플래그 위임자',
        password: 'plain-pass-1234',
      });
      await accounts.assignRole(plain.id, plainRole.id);

      // super 위임자 — 어떤 역할·권한도 없이 isSuper 플래그만 갖는다(면제 검증).
      const sup = await accounts.ensureUser({
        loginId: 'superdelegator',
        name: 'super 위임자',
        password: 'super-pass-1234',
        isSuper: true,
      });

      // super·admin·일반 위임자의 principal 을 스냅샷으로 만든다 — 바인딩에 쓴다.
      const superSnapshot = await authorization.snapshotOf(sup.id);
      superPrincipal = superSnapshot!.principal;
      const snapshot = await authorization.snapshotOf(admin.id);
      adminPrincipal = snapshot!.principal;
      const plainSnapshot = await authorization.snapshotOf(plain.id);
      plainPrincipal = plainSnapshot!.principal;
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

  /** 주어진 principal 로 활성 도메인 A 안에서 실행한다 — 미들웨어의 테넌트·principal 바인딩을 모사. */
  function asPrincipal<T>(principal: AuthPrincipal, fn: () => Promise<T>): Promise<T> {
    return tenant.run(domainA, () => principals.bind({ principal, rowScope: {} }, fn));
  }
  const asSuper = <T>(fn: () => Promise<T>) => asPrincipal(superPrincipal, fn);
  const asAdmin = <T>(fn: () => Promise<T>) => asPrincipal(adminPrincipal, fn);
  const asPlain = <T>(fn: () => Promise<T>) => asPrincipal(plainPrincipal, fn);

  it('super(플래그) 은 자기가 못 가진 권한(p2)도 역할에 부여할 수 있다(전 권한 면제·200)', async () => {
    await asSuper(() => domainAccounts.grantPermissionToRole(targetRoleId, P2));
    const keys = await dataSource.query(
      `SELECT p.key FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = $1`,
      [targetRoleId],
    );
    expect(keys.map((r: { key: string }) => r.key)).toContain(P2);
  });

  it('super(플래그) 은 초과 역할(full=p1+p2)도 사용자에게 부여할 수 있다(면제·200)', async () => {
    await asSuper(() => domainAccounts.assignRole(memberUserId, fullRoleId));
    const [row] = await dataSource.query(
      `SELECT count(*)::int AS n FROM user_roles WHERE user_id = $1 AND role_id = $2`,
      [memberUserId, fullRoleId],
    );
    expect(row.n).toBe(1);
  });

  it('admin(비-super) 은 가진 권한(p1)만 역할에 부여할 수 있다', async () => {
    await asAdmin(() => domainAccounts.grantPermissionToRole(targetRoleId, P1));
    const keys = await dataSource.query(
      `SELECT p.key FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = $1`,
      [targetRoleId],
    );
    expect(keys.map((r: { key: string }) => r.key)).toContain(P1);
  });

  it('★admin(비-super) 은 자기가 못 가진 권한(p2)은 부여하지 못한다(403·escalation 0·경계가 변이 전에 막음)', async () => {
    await expect(asAdmin(() => domainAccounts.grantPermissionToRole(targetRoleId, P2))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('★admin(비-super) 은 자기 권한을 넘는 역할(full=p1+p2)을 계정에 부여하지 못한다(403·역할 묶음 escalation 0)', async () => {
    await expect(asAdmin(() => domainAccounts.assignRole(memberUserId, fullRoleId))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('일반(비플래그) 위임자는 가진 권한(p1)만 역할에 부여할 수 있다', async () => {
    await asPlain(() => domainAccounts.grantPermissionToRole(targetRoleId, P1));
    const keys = await dataSource.query(
      `SELECT p.key FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = $1`,
      [targetRoleId],
    );
    expect(keys.map((r: { key: string }) => r.key)).toContain(P1);
  });

  it('일반(비플래그) 위임자는 못 가진 권한(p2)은 부여하지 못한다(403·면제가 일반엔 안 샘)', async () => {
    await expect(asPlain(() => domainAccounts.grantPermissionToRole(targetRoleId, P2))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('일반(비플래그) 위임자는 권한 범위 역할(limited=p1)은 부여할 수 있다', async () => {
    await asPlain(() => domainAccounts.assignRole(memberUserId, limitedRoleId));
    const [row] = await dataSource.query(
      `SELECT count(*)::int AS n FROM user_roles WHERE user_id = $1 AND role_id = $2`,
      [memberUserId, limitedRoleId],
    );
    expect(row.n).toBe(1);
  });

  it('일반(비플래그) 위임자는 초과 역할(full=p1+p2)은 부여하지 못한다(403)', async () => {
    await expect(asPlain(() => domainAccounts.assignRole(memberUserId, fullRoleId))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('표시 경계 — listRoles.grantable: super 는 전부 true(초과 역할도 부여 가능)', async () => {
    const roles = await asSuper(() => domainAccounts.listRoles());
    const byId = new Map(roles.map((r) => [r.id, r.grantable]));
    expect(byId.get(fullRoleId)).toBe(true); // p1+p2 도 super 면 부여 가능(면제)
    expect(byId.get(limitedRoleId)).toBe(true);
  });

  it('★표시 경계 — listRoles.grantable: 비-super 는 보유분 안 역할만 true(초과 역할 false)', async () => {
    for (const asActor of [asAdmin, asPlain]) {
      const roles = await asActor(() => domainAccounts.listRoles());
      const byId = new Map(roles.map((r) => [r.id, r.grantable]));
      expect(byId.get(limitedRoleId)).toBe(true); // p1 = 보유분 안 → 부여 가능
      expect(byId.get(fullRoleId)).toBe(false); // p1+p2 = p2 초과 → 부여 불가
    }
  });

  it('타 도메인(B)의 역할은 admin·일반 모두 404(보이지 않음·격리 불변)', async () => {
    await expect(asAdmin(() => domainAccounts.grantPermissionToRole(foreignRoleId, P1))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(asPlain(() => domainAccounts.grantPermissionToRole(foreignRoleId, P1))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(asAdmin(() => domainAccounts.assignRole(memberUserId, foreignRoleId))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
