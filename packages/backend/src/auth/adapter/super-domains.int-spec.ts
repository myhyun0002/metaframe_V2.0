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
 * S4a 스파이크 — super 영역 도메인 HTTP(목록/생성·활성 전환 검증·운영자 지정)를 실측(HTTP 라운드트립).
 * 핵심: super 만 도메인을 열거/생성하고(cross-domain), 활성 전환은 존재하는 도메인만 허용하며, 활성 도메인에
 *       운영자(is_admin·전 권한 역할)를 지정한다. 일반 사용자는 super 영역 전체가 403.
 */
describe('S4a super 영역 도메인 HTTP — 목록/생성·전환 검증·운영자 지정', () => {
  let app: INestApplication;
  let base: string;
  let dataSource: DataSource;
  let tenant: RequestTenantContext;
  let accounts: ManageAuthAccountsUseCase;
  let domainA: number;
  let superSession: HttpSession;
  let plainSession: HttpSession;
  const SUPER_PASSWORD = 'super-pass-1234';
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
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<RequestTenantContext>(TENANT_CONTEXT, { strict: false });
    accounts = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE, { strict: false });

    domainA = tenant.domainId();
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [domainA, DEFAULT_DOMAIN_NAME],
    );
    // 명시 id insert 는 시퀀스를 올리지 않는다 — 이후 auto-gen 도메인 생성이 충돌하지 않게 시퀀스를 맞춘다.
    await dataSource.query(
      `SELECT setval(pg_get_serial_sequence('domains', 'id'), (SELECT max(id) FROM domains))`,
    );
    await accounts.ensureUser({
      loginId: 'super',
      name: '플랫폼 운영자',
      password: SUPER_PASSWORD,
      isSuper: true,
    });
    await accounts.ensureUser({ loginId: 'plain', name: '일반', password: PLAIN_PASSWORD });

    base = await listen(app);
    superSession = await login(base, 'super', SUPER_PASSWORD);
    plainSession = await login(base, 'plain', PLAIN_PASSWORD);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('super 가 도메인을 만들고 목록에서 보며, 중복 이름은 거부된다', async () => {
    const before = await call(base, 'GET', '/super/domains', { session: superSession });
    expect(before.status).toBe(200);
    expect(before.body.map((d: { name: string }) => d.name)).toContain(DEFAULT_DOMAIN_NAME);

    const created = await call(base, 'POST', '/super/domains', {
      session: superSession,
      body: { name: 'acme', description: '샘플 테넌트' },
    });
    expect(created.status).toBe(201);
    expect(created.body.name).toBe('acme');
    const acmeId = created.body.id;

    const after = await call(base, 'GET', '/super/domains', { session: superSession });
    expect(after.body.map((d: { name: string }) => d.name)).toContain('acme');

    const dup = await call(base, 'POST', '/super/domains', {
      session: superSession,
      body: { name: 'acme' },
    });
    expect(dup.status).toBe(400);
    expect(dup.body.message).toContain('이미');

    // 존재하는 도메인으로는 전환 허용, 없는 도메인은 거부.
    const ok = await call(base, 'POST', '/super/active-domain', {
      session: superSession,
      body: { domainId: acmeId },
    });
    expect(ok.status).toBe(200);
    const bad = await call(base, 'POST', '/super/active-domain', {
      session: superSession,
      body: { domainId: 999999 },
    });
    expect(bad.status).toBe(400);
  });

  it('super 가 활성 도메인에 운영자(is_admin·전 권한 역할)를 지정한다', async () => {
    const created = await call(base, 'POST', '/super/domains', {
      session: superSession,
      body: { name: 'globex' },
    });
    const globexId = created.body.id;
    // 활성 도메인을 globex 로 전환한 뒤 운영자를 둔다.
    const switched = await call(base, 'POST', '/super/active-domain', {
      session: superSession,
      body: { domainId: globexId },
    });
    expect(switched.status).toBe(200);
    expect(switched.body.domainId).toBe(globexId);
    const activeNow = await call(base, 'GET', '/super/active-domain', { session: superSession });
    expect(activeNow.body.domainId).toBe(globexId);

    const designated = await call(base, 'POST', '/super/domain-admin', {
      session: superSession,
      body: { loginId: 'globexadmin', name: '글로벡스 운영자', password: 'globex-pass-1234' },
    });
    expect(designated.status).toBe(201);
    expect(designated.body.loginId).toBe('globexadmin');

    // 운영자 행이 globex 도메인에 is_admin=true 로 생성됐다.
    const [row] = await dataSource.query(
      `SELECT is_admin, domain_id FROM users WHERE login_id = 'globexadmin'`,
    );
    expect(row.is_admin).toBe(true);
    expect(Number(row.domain_id)).toBe(globexId);
    // 그 운영자가 admin 역할(전 권한)을 갖는다.
    const roles = await dataSource.query(
      `SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id
       JOIN users u ON u.id = ur.user_id WHERE u.login_id = 'globexadmin'`,
    );
    expect(roles.map((r: { name: string }) => r.name)).toContain('admin');
  });

  it('일반 사용자는 super 영역 전체가 403 이다', async () => {
    expect((await call(base, 'GET', '/super/domains', { session: plainSession })).status).toBe(403);
    expect(
      (await call(base, 'POST', '/super/domains', { session: plainSession, body: { name: 'x' } })).status,
    ).toBe(403);
    expect(
      (await call(base, 'POST', '/super/domain-admin', {
        session: plainSession,
        body: { loginId: 'a', name: 'b', password: 'cccccccccccc' },
      })).status,
    ).toBe(403);
  });
});
