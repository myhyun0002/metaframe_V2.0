import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { call, HttpSession, listen, login } from '../../../test/auth-http';
import { crudPermissionKey, crudPermissionKeys } from '../domain/model/crud-permission';
import { AUTHORIZATION, Authorization } from '../application/port/in/authorization.use-case';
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
 * 핵심: 접근은 엔드포인트별 권한 키(accounts:*·roles:*)로 결정된다 — 그 키를 가진 운영자만 진입(없으면 403)·
 *       super 는 키 없이도 단락 통과·계정/역할/권한을 자기 도메인에서 읽고 만들며·★admin 은 우회 없는 위임자라
 *       자기가 가진 권한·역할만 부여하고(보유분 초과는 403·escalation 0·격리는 불변)·회수가 라운드트립한다.
 *       자격 해시는 응답에 절대 담기지 않는다. (super 면제는 위임 경계 use case it 이 증명한다.)
 */
describe('admin 영역 HTTP — 권한 키 게이팅·계정/역할/권한 CRUD·위임 부여·회수', () => {
  let app: INestApplication;
  let base: string;
  let tenant: RequestTenantContext;
  let accounts: ManageAuthAccountsUseCase;
  let authorization: Authorization;
  let domainA: number;
  let adminSession: HttpSession;
  let superSession: HttpSession;
  let viewerSession: HttpSession;
  let plainSession: HttpSession;
  let memberId: string;
  let targetRoleId: string; // 빈 역할(권한 부여 대상)
  let limitedRoleId: string; // p1 만(부여 가능)
  let fullRoleId: string; // p1+p2(admin 권한 초과 — 부여 거부)
  let viewerRoleId: string; // 운영 키 토글 대상(grant→진입·revoke→403)
  const P1 = 'res:p1';
  const P2 = 'res:p2';
  const ADMIN_PASSWORD = 'admin-pass-1234';
  const SUPER_PASSWORD = 'super-pass-1234';
  const VIEWER_PASSWORD = 'viewer-pass-1234';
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
    authorization = app.get<Authorization>(AUTHORIZATION, { strict: false });

    domainA = tenant.domainId();
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [domainA, DEFAULT_DOMAIN_NAME],
    );

    // 권한 p1·p2 — admin 은 p1 만 가진다(p2 는 못 가짐 → 부여 못 함).
    await accounts.ensurePermission({ key: P1, name: '권한1' });
    await accounts.ensurePermission({ key: P2, name: '권한2' });
    // 운영자 역할 — 두 운영 화면 CRUD 키(accounts:*·roles:*)로 진입하고, 위임 표본 P1 도 보유한다.
    const adminRole = await accounts.ensureRole('domain-admin', '운영 화면 CRUD + p1');
    for (const key of [...crudPermissionKeys('accounts'), ...crudPermissionKeys('roles'), P1]) {
      await accounts.grantPermissionToRole(adminRole.id, key);
    }
    const admin = await accounts.ensureUser({
      loginId: 'dadmin',
      name: '도메인 운영자',
      password: ADMIN_PASSWORD,
      isAdmin: true,
    });
    await accounts.assignRole(admin.id, adminRole.id);

    // super — 운영 키 0 이어도 단락으로 운영 영역 전체를 통과한다(부트스트랩 시작점).
    await accounts.ensureUser({ loginId: 'opssuper', name: '플랫폼 운영자', password: SUPER_PASSWORD, isSuper: true });
    // viewer — 빈 역할. 운영 키를 켜면 진입하고 끄면 403 임을 토글로 본다(권한 키가 접근 결정점).
    const viewerRole = await accounts.ensureRole('view-ops', '운영 키 토글 대상(처음엔 빈 권한)');
    viewerRoleId = viewerRole.id;
    const viewer = await accounts.ensureUser({ loginId: 'opsviewer', name: '뷰어', password: VIEWER_PASSWORD });
    await accounts.assignRole(viewer.id, viewerRole.id);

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
    superSession = await login(base, 'opssuper', SUPER_PASSWORD);
    viewerSession = await login(base, 'opsviewer', VIEWER_PASSWORD);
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

  it('★admin 은 가진 권한(p1)만 역할에 부여하고 못 가진 권한(p2)은 403 이다(escalation 0)', async () => {
    const ok = await call(base, 'POST', `/admin/roles/${targetRoleId}/permissions`, {
      session: adminSession,
      body: { permissionKey: P1 },
    });
    expect(ok.status).toBe(200);

    const beyond = await call(base, 'POST', `/admin/roles/${targetRoleId}/permissions`, {
      session: adminSession,
      body: { permissionKey: P2 },
    });
    expect(beyond.status).toBe(403);
  });

  it('★admin 은 초과 역할(full=p1+p2)은 403, 권한 범위 역할(limited=p1)은 부여·회수가 라운드트립한다', async () => {
    const beyond = await call(base, 'POST', `/admin/accounts/${memberId}/roles`, {
      session: adminSession,
      body: { roleId: fullRoleId },
    });
    expect(beyond.status).toBe(403);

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

  it('admin 계정 그리드(grid-query)는 자기 도메인 계정을 한 페이지로 돌려준다(레벨·도메인 동반·해시 비노출)', async () => {
    const page = await call(base, 'GET', '/admin/accounts/grid', { session: adminSession });
    expect(page.status).toBe(200);
    expect(typeof page.body.total).toBe('number');
    const logins = page.body.items.map((r: { loginId: string }) => r.loginId);
    expect(logins).toContain('dadmin');
    expect(logins).toContain('member');
    const dadminRow = page.body.items.find((r: { loginId: string }) => r.loginId === 'dadmin');
    expect(dadminRow.level).toBe('admin'); // is_admin → 레벨 admin 으로 환원
    expect(dadminRow.domain).toBe(DEFAULT_DOMAIN_NAME); // 소속 도메인 이름 동반
    // 자격 해시가 그리드 응답에 새지 않는다.
    expect(page.body.items.every((r: Record<string, unknown>) => !('passwordHash' in r))).toBe(true);
  });

  it('admin 계정 그리드는 검색(loginId)·정렬·페이징을 적용한다', async () => {
    const filtered = await call(base, 'GET', '/admin/accounts/grid?loginId=member', {
      session: adminSession,
    });
    expect(filtered.status).toBe(200);
    expect(filtered.body.items.every((r: { loginId: string }) => r.loginId.includes('member'))).toBe(true);

    const paged = await call(base, 'GET', '/admin/accounts/grid?size=1&page=1&sort=loginId&dir=asc', {
      session: adminSession,
    });
    expect(paged.body.items.length).toBe(1);
    expect(paged.body.total).toBeGreaterThan(1); // total 은 페이지 전 전체 건수
  });

  it('admin 도메인 배정 옵션은 현재 소속 1줄만 checked 로 돌려준다(비-super 읽기)', async () => {
    const domains = await call(base, 'GET', `/admin/accounts/${memberId}/domains`, {
      session: adminSession,
    });
    expect(domains.status).toBe(200);
    // master-detail 자식 계약 — 행 배열은 items 키에 담긴다. 비-super 는 자기 도메인 1건만.
    expect(domains.body.items.length).toBe(1);
    expect(domains.body.items[0].name).toBe(DEFAULT_DOMAIN_NAME);
    expect(domains.body.items[0].checked).toBe(true);
  });

  it('역할 그리드(grid-query)는 역할을 한 페이지로 돌려주고 이름 검색을 적용한다', async () => {
    const page = await call(base, 'GET', '/admin/roles/grid', { session: adminSession });
    expect(page.status).toBe(200);
    expect(typeof page.body.total).toBe('number');
    const names = page.body.items.map((r: { name: string }) => r.name);
    expect(names).toContain('target');
    expect(names).toContain('limited');

    const filtered = await call(base, 'GET', '/admin/roles/grid?name=target', { session: adminSession });
    expect(filtered.body.items.every((r: { name: string }) => r.name.includes('target'))).toBe(true);
  });

  it('역할의 담당 계정 조회는 그 역할을 가진 계정만 돌려준다', async () => {
    // member 에게 limited 역할을 부여한 뒤 그 역할의 담당 계정에 member 가 보인다.
    await call(base, 'POST', `/admin/accounts/${memberId}/roles`, {
      session: adminSession,
      body: { roleId: limitedRoleId },
    });
    const accounts = await call(base, 'GET', `/admin/roles/${limitedRoleId}/accounts`, {
      session: adminSession,
    });
    expect(accounts.status).toBe(200);
    expect(accounts.body.map((a: { id: string }) => a.id)).toContain(memberId);
    // 역할을 안 가진 target 의 담당 계정은 비어 있다.
    const empty = await call(base, 'GET', `/admin/roles/${targetRoleId}/accounts`, { session: adminSession });
    expect(empty.body.length).toBe(0);
  });

  // AdminController 19개 엔드포인트 전부 — 메서드·경로(파라미터는 임의: 403 은 컨트롤러 본문 전에 가드가 던진다).
  // 데코를 빠뜨린 메서드가 있으면 그 엔드포인트만 200/4xx 로 새어 이 표가 깨진다(인증만으로 열리는 구멍 0).
  const ADMIN_ENDPOINTS: Array<[string, string, unknown?]> = [
    ['GET', '/admin/accounts'],
    ['GET', '/admin/accounts/grid'],
    ['GET', '/admin/accounts/x/domains'],
    ['POST', '/admin/accounts/save', { updated: [] }],
    ['POST', '/admin/accounts/x/domain', { updated: [] }],
    ['POST', '/admin/accounts', { loginId: 'x', name: 'x', password: 'x' }],
    ['PATCH', '/admin/accounts/x', { name: 'x' }],
    ['POST', '/admin/accounts/x/password', { password: 'x' }],
    ['POST', '/admin/accounts/x/unlock', {}],
    ['GET', '/admin/accounts/x/roles'],
    ['POST', '/admin/accounts/x/roles', { roleId: 'x' }],
    ['DELETE', '/admin/accounts/x/roles/y'],
    ['GET', '/admin/roles'],
    ['GET', '/admin/roles/grid'],
    ['GET', '/admin/roles/x/accounts'],
    ['POST', '/admin/roles', { name: 'x' }],
    ['GET', '/admin/roles/x/permissions'],
    ['POST', '/admin/roles/x/permissions', { permissionKey: 'x' }],
    ['DELETE', '/admin/roles/x/permissions/y'],
    ['GET', '/admin/permissions'],
    ['POST', '/admin/permissions', { key: 'x', name: 'x' }],
  ];

  it('★권한 없는 일반 계정은 21개 운영 엔드포인트 전부 403 이다(데코 누락 0)', async () => {
    expect(ADMIN_ENDPOINTS.length).toBe(21);
    for (const [method, path, body] of ADMIN_ENDPOINTS) {
      const res = await call(base, method, path, { session: plainSession, body });
      expect([method, path, res.status]).toEqual([method, path, 403]);
    }
  });

  it('★super 는 운영 키가 없어도 운영 엔드포인트를 단락 통과한다(부트스트랩 시작점·200)', async () => {
    expect((await call(base, 'GET', '/admin/accounts', { session: superSession })).status).toBe(200);
    expect((await call(base, 'GET', '/admin/roles', { session: superSession })).status).toBe(200);
    expect((await call(base, 'GET', '/admin/permissions', { session: superSession })).status).toBe(200);
  });

  it('★운영 권한 키 부여→진입 200, 제거→403(권한 키가 접근 결정점)', async () => {
    // 처음엔 빈 역할 — roles:read 키가 없어 역할 목록 진입이 막힌다.
    expect((await call(base, 'GET', '/admin/roles', { session: viewerSession })).status).toBe(403);

    // dadmin(roles:update·roles:read 보유)이 viewer 역할에 roles:read 를 부여한다 — 위임 경계 안.
    const granted = await call(base, 'POST', `/admin/roles/${viewerRoleId}/permissions`, {
      session: adminSession,
      body: { permissionKey: crudPermissionKey('roles', 'read') },
    });
    expect(granted.status).toBe(200);
    // 부여가 grants 캐시를 무효화하므로 viewer 의 다음 요청은 새 키로 통과한다.
    expect((await call(base, 'GET', '/admin/roles', { session: viewerSession })).status).toBe(200);

    // 키를 제거하면 다시 막힌다(진입 결정이 키 보유에 정확히 묶임).
    const revoked = await call(
      base,
      'DELETE',
      `/admin/roles/${viewerRoleId}/permissions/${encodeURIComponent(crudPermissionKey('roles', 'read'))}`,
      { session: adminSession },
    );
    expect(revoked.status).toBe(200);
    await authorization.invalidateGrants();
    expect((await call(base, 'GET', '/admin/roles', { session: viewerSession })).status).toBe(403);
  });
});
