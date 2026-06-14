import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { call, HttpSession, listen, login } from '../../../test/auth-http';
import { crudPermissionKey } from '../domain/model/crud-permission';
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
 * 메뉴 단위 권한 — 가시성(read)=authority 토글, 버튼 action=서버 필터 통합 테스트(HTTP 라운드트립).
 *
 * 핵심: ① read=메뉴 authority 단일 출처 — 토글 API 가 역할을 더하면 메뉴가 보이고 빼면 숨는다.
 *       ② 토글 API 는 roles:update 권한 게이트 + 자기 도메인만(타도메인 404). ③ 버튼 permissionAction 이 화면
 *       권한 베이스와 합쳐 {베이스}:{동작} 키로 환원돼, 권한 없는 버튼이 화면 메타 응답에서 제거된다
 *       (시스템 화면 CUD 실강제·우회 불가). ④ super/admin 플래그는 전부 단락 통과(escalation 0·격리 불변).
 */
describe('메뉴 단위 권한 — 가시성 토글 + 버튼 action 서버 필터', () => {
  let app: INestApplication;
  let base: string;
  let dataSource: DataSource;
  let tenant: RequestTenantContext;
  let manageAccounts: ManageAuthAccountsUseCase;
  let managePlatform: ManagePlatformUseCase;
  let domainA: number;
  let domainB: number;

  let adminSession: HttpSession;
  let superSession: HttpSession;
  let viewerSession: HttpSession;
  let viewerRoleId: string;
  let toggleMenuId: string;
  let bMenuId: string;

  const ADMIN_PASSWORD = 'admin-pass-1234';
  const SUPER_PASSWORD = 'super-pass-1234';
  const VIEWER_PASSWORD = 'viewer-pass-1234';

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

    domainA = tenant.domainId();
    domainB = domainA + 1;
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now()), ($3, $4, now(), now())`,
      [domainA, DEFAULT_DOMAIN_NAME, domainB, 'tenant-b'],
    );

    // 가시성 토글(/admin/menus)은 roles:update 게이트라, 운영자에게 그 키를 가진 역할을 준다.
    const opsAdmin = await manageAccounts.ensureUser({
      loginId: 'permadmin',
      name: '운영자',
      password: ADMIN_PASSWORD,
      isAdmin: true,
    });
    const opsRole = await manageAccounts.ensureRole('menu-ops', '메뉴 가시성 토글 권한');
    await manageAccounts.grantPermissionToRole(opsRole.id, crudPermissionKey('roles', 'update'));
    await manageAccounts.assignRole(opsAdmin.id, opsRole.id);
    await manageAccounts.ensureUser({ loginId: 'permsuper', name: '플랫폼 운영자', password: SUPER_PASSWORD, isSuper: true });
    const viewer = await manageAccounts.ensureUser({ loginId: 'permviewer', name: '뷰어', password: VIEWER_PASSWORD });
    const viewerRole = await manageAccounts.ensureRole('viewer', '제한 역할');
    await manageAccounts.assignRole(viewer.id, viewerRole.id);
    viewerRoleId = viewerRole.id;

    // 가시성 토글 대상 — viewer 가 안 가진 역할로 막아 초기엔 숨겨진다(토글로 보이게 만든다).
    const toggleMenu = await managePlatform.createMenu({
      name: 'togglemenu',
      path: '/togglemenu',
      menuType: 'SCREEN',
      authority: ['nobody-role'],
    });
    toggleMenuId = toggleMenu.id;

    // 시스템 화면(resourceUrl 없음) — viewer 가 보이되, update 버튼은 권한키로 가린다.
    const sysScreen = await managePlatform.createMenu({
      name: 'sysbtn',
      path: '/sysbtn',
      menuType: 'SCREEN',
      authority: ['viewer'],
    });
    await managePlatform.createButton({
      menuId: sysScreen.id,
      name: 'editBtn',
      action: 'save',
      position: 'top-right',
      permissionAction: 'update',
    });
    await managePlatform.createButton({
      menuId: sysScreen.id,
      name: 'openBtn',
      action: 'export',
      position: 'top-right',
    });
    // sysbtn:update 는 사전 시드하지 않는다 — 시스템 화면 키가 첫 부여 시 lazy 로 생기는지(terms read 흡수) 검증한다.

    // 데이터 화면 — permissionAction='update' 가 {entity}:update 로 환원돼 가려지는지(0065 키와 동일).
    const dataScreen = await managePlatform.createMenu({
      name: 'dataperm',
      path: '/dataperm',
      menuType: 'SCREEN',
      template: 'grid',
      resourceUrl: '/data/itperm',
      authority: ['viewer'],
    });
    await managePlatform.createButton({
      menuId: dataScreen.id,
      name: 'saveBtn',
      action: 'save',
      position: 'top-right',
      permissionAction: 'update',
    });

    // 타 도메인(B) 메뉴 — A 운영자의 토글이 닿으면 안 된다(404).
    await tenant.run(domainB, async () => {
      const bMenu = await managePlatform.createMenu({ name: 'bmenu', path: '/b-menu', menuType: 'SCREEN' });
      bMenuId = bMenu.id;
    });

    base = await listen(app);
    adminSession = await login(base, 'permadmin', ADMIN_PASSWORD);
    superSession = await login(base, 'permsuper', SUPER_PASSWORD);
    viewerSession = await login(base, 'permviewer', VIEWER_PASSWORD);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function menuNames(session: HttpSession): Promise<string[]> {
    const res = await call(base, 'GET', '/menus', { session });
    expect(res.status).toBe(200);
    return res.body.map((node: { name: string }) => node.name);
  }

  async function buttonNames(session: HttpSession, path: string): Promise<string[]> {
    const res = await call(base, 'GET', `/menus/screen?path=${path}`, { session });
    expect(res.status).toBe(200);
    return (res.body.buttons as Array<{ name: string }>).map((b) => b.name).sort();
  }

  it('read=authority 토글 — 역할을 더하면 메뉴가 보이고 빼면 숨는다(단일 출처)', async () => {
    expect(await menuNames(viewerSession)).not.toContain('togglemenu');

    const added = await call(base, 'POST', `/admin/menus/${toggleMenuId}/authority`, {
      session: adminSession,
      body: { role: 'viewer' },
    });
    expect(added.status).toBe(200);
    expect(await menuNames(viewerSession)).toContain('togglemenu');

    const removed = await call(base, 'DELETE', `/admin/menus/${toggleMenuId}/authority/viewer`, {
      session: adminSession,
    });
    expect(removed.status).toBe(200);
    expect(await menuNames(viewerSession)).not.toContain('togglemenu');
  });

  it('토글 API 는 roles:update 게이트 — 권한 없는 일반 사용자는 403', async () => {
    const denied = await call(base, 'POST', `/admin/menus/${toggleMenuId}/authority`, {
      session: viewerSession,
      body: { role: 'viewer' },
    });
    expect(denied.status).toBe(403);
  });

  it('토글 API 는 자기 도메인만 — 타 도메인 메뉴는 404', async () => {
    const res = await call(base, 'POST', `/admin/menus/${bMenuId}/authority`, {
      session: adminSession,
      body: { role: 'viewer' },
    });
    expect(res.status).toBe(404);
  });

  it('시스템 화면 CUD 실강제 + 4키 lazy 보장 — 사전 시드 없는 키도 첫 부여 시 생성·링크된다', async () => {
    // viewer 는 sysbtn:update 가 없어 editBtn 이 빠진다(openBtn 은 permissionAction 없음 → 항상 노출).
    expect(await buttonNames(viewerSession, '/sysbtn')).toEqual(['openBtn']);

    // 부여 전에는 sysbtn:update 권한 행이 아예 없다(사전 시드 안 함).
    const before = await dataSource.query(`SELECT count(*)::int AS n FROM permissions WHERE key = 'sysbtn:update'`);
    expect(before[0].n).toBe(0);

    // 부여하면 lazy 로 권한 행이 생기고 역할에 링크된다 — 시스템 화면 키도 부여 가능(terms read 버그 해소).
    await manageAccounts.grantPermissionToRole(viewerRoleId, 'sysbtn:update');
    const after = await dataSource.query(`SELECT count(*)::int AS n FROM permissions WHERE key = 'sysbtn:update'`);
    expect(after[0].n).toBe(1);

    // 부여 즉시(재로그인 없이) editBtn 이 나타난다 — grants 캐시 무효화 실측.
    expect(await buttonNames(viewerSession, '/sysbtn')).toEqual(['editBtn', 'openBtn']);
  });

  it('데이터 화면 — permissionAction 이 {entity}:update 로 환원돼 권한 없으면 버튼이 제거된다', async () => {
    // viewer 는 itperm:update 가 없어 saveBtn 이 빠진다(데이터 화면도 같은 환원·CrudPermissionGuard 와 이중).
    expect(await buttonNames(viewerSession, '/dataperm')).toEqual([]);
  });

  it('super 플래그만 전부 단락 — 권한 키 없이 모든 버튼을 본다. admin 은 화면 접근부터 게이팅(우회 없음)', async () => {
    // super 는 sysbtn:update·itperm:update 없이도 플래그로 모든 버튼을 본다.
    expect(await buttonNames(superSession, '/sysbtn')).toEqual(['editBtn', 'openBtn']);
    expect(await buttonNames(superSession, '/dataperm')).toEqual(['saveBtn']);
    // admin 은 viewer 역할이 없어 화면 접근(authority)부터 막힌다 — 우회 없음(버튼 이전 단계에서 403).
    expect((await call(base, 'GET', '/menus/screen?path=/sysbtn', { session: adminSession })).status).toBe(403);
  });
});
