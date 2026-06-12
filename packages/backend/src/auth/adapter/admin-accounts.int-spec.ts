import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { call, HttpSession, listen, login } from '../../../test/auth-http';
import { RequestTenantContext } from '../../shared/tenant/request-tenant-context';
import { TENANT_CONTEXT } from '../../shared/tenant/tenant-context';
import { buildPlatformDataSourceOptions } from '../../platform/adapter/out/persistence/typeorm.options';
import { DEFAULT_DOMAIN_NAME } from '../../platform/adapter/out/tenant/static-tenant-context';
import { PlatformModule } from '../../platform/adapter/platform.module';
import { DynamicEntityModule } from '../../platform/dynamic-entity/adapter/dynamic-entity.module';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from '../application/port/in/manage-auth-accounts.use-case';
import { AuthModule } from './auth.module';

/**
 * admin 영역 HTTP(계정/역할/권한 CRUD·역할 부여/회수)를 실측(HTTP 라운드트립).
 * 핵심: is_admin 만 진입(아니면 403)·계정/역할/권한을 자기 도메인에서 읽고 만들며·admin 은 자기 도메인 전 권한이라
 *       자기가 못 가진 권한·초과 역할도 부여할 수 있고(위임 면제·격리는 불변)·회수가 라운드트립한다.
 *       자격 해시는 응답에 절대 담기지 않는다. (일반 비플래그 위임자의 경계는 use case 레벨 it 이 증명한다 —
 *       /admin 은 is_admin 게이트라 비플래그는 HTTP 로 진입하지 못한다.)
 */
describe('S4b admin 영역 HTTP — 계정/역할/권한 CRUD·위임 부여·회수', () => {
  let app: INestApplication;
  let base: string;
  let tenant: RequestTenantContext;
  let accounts: ManageAuthAccountsUseCase;
  let domainA: number;
  let adminSession: HttpSession;
  let plainSession: HttpSession;
  let memberId: string;
  let targetRoleId: string; // 빈 역할(권한 부여 대상)
  let limitedRoleId: string; // p1 만(부여 가능)
  let fullRoleId: string; // p1+p2(admin 권한 초과 — 부여 거부)
  const P1 = 'res:p1';
  const P2 = 'res:p2';
  const ADMIN_PASSWORD = 'admin-pass-1234';
  const PLAIN_PASSWORD = 'plain-pass-1234';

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
    const dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<RequestTenantContext>(TENANT_CONTEXT, { strict: false });
    accounts = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE, { strict: false });

    domainA = tenant.domainId();
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [domainA, DEFAULT_DOMAIN_NAME],
    );

    // 권한 p1·p2 — admin 은 p1 만 가진다(p2 는 못 가짐 → 부여 못 함).
    await accounts.ensurePermission({ key: P1, name: '권한1' });
    await accounts.ensurePermission({ key: P2, name: '권한2' });
    const adminRole = await accounts.ensureRole('domain-admin', 'p1 만 가진 운영 역할');
    await accounts.grantPermissionToRole(adminRole.id, P1);
    const admin = await accounts.ensureUser({
      loginId: 'dadmin',
      name: '도메인 운영자',
      password: ADMIN_PASSWORD,
      isAdmin: true,
    });
    await accounts.assignRole(admin.id, adminRole.id);

    const target = await accounts.ensureRole('target', null);
    targetRoleId = target.id;
    const limited = await accounts.ensureRole('limited', null);
    await accounts.grantPermissionToRole(limited.id, P1);
    limitedRoleId = limited.id;
    const full = await accounts.ensureRole('full', null);
    await accounts.grantPermissionToRole(full.id, P1);
    await accounts.grantPermissionToRole(full.id, P2);
    fullRoleId = full.id;

    const member = await accounts.ensureUser({ loginId: 'member', name: '구성원', password: 'member-pass-1234' });
    memberId = member.id;

    await accounts.ensureUser({ loginId: 'plain', name: '일반', password: PLAIN_PASSWORD });

    base = await listen(app);
    adminSession = await login(base, 'dadmin', ADMIN_PASSWORD);
    plainSession = await login(base, 'plain', PLAIN_PASSWORD);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('admin 은 계정 목록을 보고(해시 비노출) 계정을 만든다', async () => {
    const list = await call(base, 'GET', '/admin/accounts', { session: adminSession });
    expect(list.status).toBe(200);
    const logins = list.body.map((a: { loginId: string }) => a.loginId);
    expect(logins).toContain('dadmin');
    expect(logins).toContain('member');
    // 자격 해시가 응답에 새지 않는다.
    expect(list.body.every((a: Record<string, unknown>) => !('passwordHash' in a))).toBe(true);

    const created = await call(base, 'POST', '/admin/accounts', {
      session: adminSession,
      body: { loginId: 'newbie', name: '신규', password: 'newbie-pass-1234' },
    });
    expect(created.status).toBe(201);
    expect(created.body.loginId).toBe('newbie');
  });

  it('admin 은 자기 도메인 전 권한이라 가진 권한도 못 가진 권한도 역할에 부여할 수 있다(면제·200)', async () => {
    const ok = await call(base, 'POST', `/admin/roles/${targetRoleId}/permissions`, {
      session: adminSession,
      body: { permissionKey: P1 },
    });
    expect(ok.status).toBe(200);

    const exempt = await call(base, 'POST', `/admin/roles/${targetRoleId}/permissions`, {
      session: adminSession,
      body: { permissionKey: P2 },
    });
    expect(exempt.status).toBe(200);
  });

  it('admin 은 초과 역할도 사용자에게 부여할 수 있고(면제·200), 부여·회수가 라운드트립한다', async () => {
    const exempt = await call(base, 'POST', `/admin/accounts/${memberId}/roles`, {
      session: adminSession,
      body: { roleId: fullRoleId },
    });
    expect(exempt.status).toBe(200);

    const granted = await call(base, 'POST', `/admin/accounts/${memberId}/roles`, {
      session: adminSession,
      body: { roleId: limitedRoleId },
    });
    expect(granted.status).toBe(200);

    const roles = await call(base, 'GET', `/admin/accounts/${memberId}/roles`, { session: adminSession });
    expect(roles.body.map((r: { name: string }) => r.name)).toContain('limited');

    const revoked = await call(base, 'DELETE', `/admin/accounts/${memberId}/roles/${limitedRoleId}`, {
      session: adminSession,
    });
    expect(revoked.status).toBe(200);
    const after = await call(base, 'GET', `/admin/accounts/${memberId}/roles`, { session: adminSession });
    expect(after.body.map((r: { name: string }) => r.name)).not.toContain('limited');
  });

  it('일반 사용자는 admin 영역 전체가 403 이다', async () => {
    expect((await call(base, 'GET', '/admin/accounts', { session: plainSession })).status).toBe(403);
    expect((await call(base, 'GET', '/admin/roles', { session: plainSession })).status).toBe(403);
    expect(
      (await call(base, 'POST', '/admin/roles', { session: plainSession, body: { name: 'x' } })).status,
    ).toBe(403);
  });
});
