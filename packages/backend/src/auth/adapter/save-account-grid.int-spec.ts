import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { call, HttpSession, listen, login } from '../../../test/auth-http';
import { crudPermissionKey, crudPermissionKeys } from '../domain/model/crud-permission';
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
 * 계정 관리 전용 저장(메타 master-detail 의 grid_save_url·detail save_url) 엔드포인트를 실측(HTTP 라운드트립).
 * 핵심: 표준 bulk 엔벨로프({created,updated,deleted})를 받아 op 별 전용 use-case 로 팬아웃하고, 권한을 서버가
 *       최종 강제한다 — isAdmin(레벨)=super 독점·active(상태)=accounts:update·도메인 이동=super·단일선택(checked)≠1
 *       =400·active 저장은 locked_until 미접근(死메타 0·escalation 0). 표시 칸이 실제로 DB 를 바꾸는지를 고정한다.
 */
describe('계정 관리 전용 저장 — bulk 팬아웃·op 별 권한 강제·radio 단일선택·active⊥locked', () => {
  let app: INestApplication;
  let base: string;
  let dataSource: DataSource;
  let tenant: RequestTenantContext;
  let accounts: ManageAuthAccountsUseCase;
  let domainA: number;
  let domainB: number;
  let superSession: HttpSession;
  let adminSession: HttpSession; // isAdmin + accounts CRUD(비-super)
  let readerSession: HttpSession; // isAdmin + accounts:read 만(update 없음)

  let superAdminTarget: string; // super 가 isAdmin 토글
  let adminActiveTarget: string; // admin 이 active 토글(accounts:update 로 충분)
  let escalAdminTarget: string; // admin 의 isAdmin 토글 시도(403)
  let readerActiveTarget: string; // reader 의 active 토글 시도(403)
  let moveTarget: string; // super 가 도메인 이동
  let lockedTarget: string; // 잠긴 계정 — active 저장이 locked_until 을 건드리지 않음
  let optionsTarget: string; // super 의 도메인 옵션 조회 대상

  const SUPER_PASSWORD = 'super-pass-1234';
  const ADMIN_PASSWORD = 'admin-pass-1234';
  const READER_PASSWORD = 'reader-pass-1234';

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
    domainB = domainA + 1;
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now()), ($3, $4, now(), now())`,
      [domainA, DEFAULT_DOMAIN_NAME, domainB, 'tenant-b'],
    );

    // super — 키 없이 단락 통과(레벨 변경·도메인 이동 모두 가능).
    await accounts.ensureUser({
      loginId: 'super',
      name: '플랫폼 운영자',
      password: SUPER_PASSWORD,
      isSuper: true,
      isAdmin: true,
    });
    // admin — accounts CRUD 4키 보유(active 가능)·비-super(isAdmin·도메인 변경 불가).
    const adminRole = await accounts.ensureRole('domain-admin', '계정 CRUD');
    for (const key of crudPermissionKeys('accounts')) await accounts.grantPermissionToRole(adminRole.id, key);
    const admin = await accounts.ensureUser({
      loginId: 'dadmin',
      name: '도메인 운영자',
      password: ADMIN_PASSWORD,
      isAdmin: true,
    });
    await accounts.assignRole(admin.id, adminRole.id);
    // reader — accounts:read 만(update 없음 → active 저장 403).
    const readerRole = await accounts.ensureRole('account-reader', '계정 읽기만');
    await accounts.grantPermissionToRole(readerRole.id, crudPermissionKey('accounts', 'read'));
    const reader = await accounts.ensureUser({
      loginId: 'reader',
      name: '읽기 운영자',
      password: READER_PASSWORD,
      isAdmin: true,
    });
    await accounts.assignRole(reader.id, readerRole.id);

    // 토글 대상 일반 계정들(전부 도메인 A·active).
    const mk = async (loginId: string) =>
      (await accounts.ensureUser({ loginId, name: loginId, password: `${loginId}-pass-1234` })).id;
    superAdminTarget = await mk('t-superadmin');
    adminActiveTarget = await mk('t-adminactive');
    escalAdminTarget = await mk('t-escal');
    readerActiveTarget = await mk('t-readeractive');
    moveTarget = await mk('t-move');
    lockedTarget = await mk('t-locked');
    optionsTarget = await mk('t-options');
    // 잠긴 계정 — locked_until 을 미래로 박는다(잠금 상태). active 저장이 이 값을 건드리지 않아야 한다.
    await dataSource.query(
      `UPDATE users SET locked_until = now() + interval '1 hour', failed_login_count = 5 WHERE id = $1`,
      [lockedTarget],
    );

    base = await listen(app);
    superSession = await login(base, 'super', SUPER_PASSWORD);
    adminSession = await login(base, 'dadmin', ADMIN_PASSWORD);
    readerSession = await login(base, 'reader', READER_PASSWORD);
  });

  afterAll(async () => {
    await app?.close();
  });

  /** 계정 한 행의 현재 DB 상태(레벨 플래그·상태·잠금·도메인). */
  async function rowOf(id: string): Promise<{
    is_admin: boolean;
    is_super: boolean;
    status: string;
    locked_until: Date | null;
    domain_id: number;
  }> {
    const [row] = await dataSource.query(
      `SELECT is_admin, is_super, status, locked_until, domain_id FROM users WHERE id = $1`,
      [id],
    );
    return row;
  }

  it('★super 의 isAdmin 토글 저장 → 레벨(is_admin) 반영(死메타 0)', async () => {
    const res = await call(base, 'POST', '/admin/accounts/save', {
      session: superSession,
      body: { updated: [{ id: superAdminTarget, isAdmin: true, active: true, level: 'normal', status: 'active' }] },
    });
    expect(res.status).toBe(200);
    expect((await rowOf(superAdminTarget)).is_admin).toBe(true);
  });

  it('★admin 의 active 토글 저장 → 상태 반영(accounts:update 로 충분·비-super)', async () => {
    const res = await call(base, 'POST', '/admin/accounts/save', {
      session: adminSession,
      body: { updated: [{ id: adminActiveTarget, isAdmin: false, active: false, level: 'normal', status: 'active' }] },
    });
    expect(res.status).toBe(200);
    expect((await rowOf(adminActiveTarget)).status).toBe('disabled');
  });

  it('★비-super 의 isAdmin 토글 저장 → 403(레벨 변경은 super 독점·escalation 0)', async () => {
    const res = await call(base, 'POST', '/admin/accounts/save', {
      session: adminSession,
      body: { updated: [{ id: escalAdminTarget, isAdmin: true, active: true, level: 'normal', status: 'active' }] },
    });
    expect(res.status).toBe(403);
    // 거부됐으니 DB 는 그대로다.
    expect((await rowOf(escalAdminTarget)).is_admin).toBe(false);
  });

  it('★accounts:update 없는 운영자의 active 저장 → 403(상태 변경 권한 단언)', async () => {
    const res = await call(base, 'POST', '/admin/accounts/save', {
      session: readerSession,
      body: { updated: [{ id: readerActiveTarget, isAdmin: false, active: false, level: 'normal', status: 'active' }] },
    });
    expect(res.status).toBe(403);
    expect((await rowOf(readerActiveTarget)).status).toBe('active');
  });

  it('★active 저장은 locked_until 을 건드리지 않는다(active ⊥ locked)', async () => {
    const before = (await rowOf(lockedTarget)).locked_until;
    expect(before).not.toBeNull();
    const res = await call(base, 'POST', '/admin/accounts/save', {
      session: superSession,
      body: { updated: [{ id: lockedTarget, isAdmin: false, active: false, level: 'normal', status: 'active' }] },
    });
    expect(res.status).toBe(200);
    const after = await rowOf(lockedTarget);
    expect(after.status).toBe('disabled'); // 상태만 바뀌고
    expect(after.locked_until).not.toBeNull(); // 잠금은 그대로(잠금 해제 버튼 소관)
  });

  it('계정 추가·삭제가 엔벨로프로 오면 400(이 화면은 토글 저장만 다룬다)', async () => {
    const created = await call(base, 'POST', '/admin/accounts/save', {
      session: superSession,
      body: { created: [{ loginId: 'x' }], updated: [] },
    });
    expect(created.status).toBe(400);
    const deleted = await call(base, 'POST', '/admin/accounts/save', {
      session: superSession,
      body: { updated: [], deleted: ['x'] },
    });
    expect(deleted.status).toBe(400);
  });

  it('★super 의 도메인 옵션 조회는 전체 도메인 + 현재 소속 checked 를 돌려준다', async () => {
    const res = await call(base, 'GET', `/admin/accounts/${optionsTarget}/domains`, {
      session: superSession,
    });
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBe(2); // 활성 도메인 2개 전체
    const checked = res.body.items.filter((r: { checked: boolean }) => r.checked);
    expect(checked.length).toBe(1); // 현재 소속(A) 1건만 체크
    expect(checked[0].domainId).toBe(domainA);
  });

  it('★super 의 도메인 배정 저장(checked 1건) → 소속 이동(死메타 0)', async () => {
    const res = await call(base, 'POST', `/admin/accounts/${moveTarget}/domain`, {
      session: superSession,
      body: {
        updated: [
          { id: String(domainA), domainId: domainA, checked: false },
          { id: String(domainB), domainId: domainB, checked: true },
        ],
      },
    });
    expect(res.status).toBe(200);
    expect(Number((await rowOf(moveTarget)).domain_id)).toBe(domainB);
  });

  it('★도메인 배정 저장의 checked 가 0건·2건이면 400(radio 단일선택 서버 강제)', async () => {
    const zero = await call(base, 'POST', `/admin/accounts/${optionsTarget}/domain`, {
      session: superSession,
      body: { updated: [{ id: String(domainA), domainId: domainA, checked: false }] },
    });
    expect(zero.status).toBe(400);
    const two = await call(base, 'POST', `/admin/accounts/${optionsTarget}/domain`, {
      session: superSession,
      body: {
        updated: [
          { id: String(domainA), domainId: domainA, checked: true },
          { id: String(domainB), domainId: domainB, checked: true },
        ],
      },
    });
    expect(two.status).toBe(400);
  });

  it('★비-super 의 도메인 배정 저장(checked 1건) → 403(이동은 super 독점)', async () => {
    const res = await call(base, 'POST', `/admin/accounts/${optionsTarget}/domain`, {
      session: adminSession,
      body: { updated: [{ id: String(domainB), domainId: domainB, checked: true }] },
    });
    expect(res.status).toBe(403);
    // 거부됐으니 소속은 그대로(A).
    expect(Number((await rowOf(optionsTarget)).domain_id)).toBe(domainA);
  });
});
