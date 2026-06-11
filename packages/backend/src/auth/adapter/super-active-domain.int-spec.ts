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
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../../platform/application/port/in/manage-platform.use-case';
import { DynamicEntityModule } from '../../platform/dynamic-entity/adapter/dynamic-entity.module';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from '../application/port/in/manage-auth-accounts.use-case';
import { AuthModule } from './auth.module';

/**
 * S2 스파이크 — is_super 활성 도메인 전환이 데이터 격리를 가르되 우회하지 않음을 실측(HTTP 라운드트립).
 * 핵심: super 가 활성 A면 A 데이터만·B 격리 / 활성 전환 후 B 만·A 격리(단일 경로) / 일반 사용자는 전환 불가(403)·
 *       활성 고정. 격리는 항상 활성 테넌트 한 곳으로만 좁혀진다 — super 도 두 도메인을 동시에 보지 못한다.
 */
describe('S2 super 활성 도메인 전환 — 격리는 가르되 우회하지 않는다', () => {
  let app: INestApplication;
  let base: string;
  let dataSource: DataSource;
  let tenant: RequestTenantContext;
  let manageAccounts: ManageAuthAccountsUseCase;
  let managePlatform: ManagePlatformUseCase;
  let domainA: number;
  let domainB: number;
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
    manageAccounts = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE, { strict: false });
    managePlatform = app.get<ManagePlatformUseCase>(MANAGE_PLATFORM_USE_CASE, { strict: false });

    // 도메인 A(기본·로그인 realm)·B(전환 대상).
    domainA = tenant.domainId();
    domainB = domainA + 1;
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now()), ($3, $4, now(), now())`,
      [domainA, DEFAULT_DOMAIN_NAME, domainB, 'tenant-b'],
    );

    // 계정 — super(is_super)·일반 사용자. 둘 다 홈 도메인 A(기본 realm)에 둔다.
    await manageAccounts.ensureUser({
      loginId: 'super',
      name: '플랫폼 운영자',
      password: SUPER_PASSWORD,
      isSuper: true,
    });
    await manageAccounts.ensureUser({ loginId: 'plain', name: '일반 사용자', password: PLAIN_PASSWORD });

    // 무제한(authority=null) 메뉴를 A·B 각각에 둔다 — RBAC 우회 없이도 보이므로 테넌트 격리만 깨끗이 본다.
    await managePlatform.createMenu({ name: 'a-open', path: '/a-open', menuType: 'MENU' });
    await tenant.run(domainB, () =>
      managePlatform.createMenu({ name: 'b-open', path: '/b-open', menuType: 'MENU' }),
    );

    base = await listen(app);
    superSession = await login(base, 'super', SUPER_PASSWORD);
    plainSession = await login(base, 'plain', PLAIN_PASSWORD);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('super 활성 A(기본)면 A 메뉴만 보이고 B 는 격리된다', async () => {
    const active = await call(base, 'GET', '/super/active-domain', { session: superSession });
    expect(active.status).toBe(200);
    expect(active.body.domainId).toBe(domainA);

    const menus = await call(base, 'GET', '/menus', { session: superSession });
    const names = menus.body.map((n: { name: string }) => n.name);
    expect(names).toContain('a-open');
    expect(names).not.toContain('b-open');
  });

  it('super 가 B 로 전환하면 그 뒤부터 B 메뉴만 보이고 A 는 격리된다(전환=좁힐 도메인 선택·우회 아님)', async () => {
    const switched = await call(base, 'POST', '/super/active-domain', {
      session: superSession,
      body: { domainId: domainB },
    });
    expect(switched.status).toBe(200);
    expect(switched.body.domainId).toBe(domainB);

    const active = await call(base, 'GET', '/super/active-domain', { session: superSession });
    expect(active.body.domainId).toBe(domainB);

    const menus = await call(base, 'GET', '/menus', { session: superSession });
    const names = menus.body.map((n: { name: string }) => n.name);
    expect(names).toContain('b-open');
    expect(names).not.toContain('a-open');
  });

  it('일반 사용자는 활성 도메인을 전환할 수 없고(403) 항상 자기 홈(A) 으로 고정된다', async () => {
    const denied = await call(base, 'POST', '/super/active-domain', {
      session: plainSession,
      body: { domainId: domainB },
    });
    expect(denied.status).toBe(403);

    // 전환이 거부됐으니 일반 사용자는 여전히 홈 A 의 메뉴만 본다(격리 단일 경로).
    const menus = await call(base, 'GET', '/menus', { session: plainSession });
    const names = menus.body.map((n: { name: string }) => n.name);
    expect(names).toContain('a-open');
    expect(names).not.toContain('b-open');

    // super 영역 조회도 일반 사용자에겐 막힌다(@RequireSuper).
    const active = await call(base, 'GET', '/super/active-domain', { session: plainSession });
    expect(active.status).toBe(403);
  });
});
