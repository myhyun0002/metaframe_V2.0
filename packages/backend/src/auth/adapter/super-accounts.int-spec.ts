import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { call, HttpSession, listen, login } from '../../../test/auth-http';
import { crudPermissionKeys } from '../domain/model/crud-permission';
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
 * 통합 계정 관리 s1 — super 전역 계정 스코프 + 권한레벨 변경(escalation 0)·계정 운영을 실측(HTTP 라운드트립).
 * 핵심: super 만 전 도메인 계정을 보고(도메인 동반·필터)·레벨을 바꾼다(활성 도메인 안·타도메인 404·자기강등 400)·
 *       admin 은 super 영역 전부 403(레벨 못 올림 = escalation 0)·admin 계정 목록엔 super 가 숨고·비번 리셋/
 *       잠금 해제가 실제로 로그인을 가른다(死메타 0).
 */
describe('통합 계정 관리 s1 — super 전역 스코프·레벨 변경·escalation·계정 운영', () => {
  let app: INestApplication;
  let base: string;
  let dataSource: DataSource;
  let tenant: RequestTenantContext;
  let accounts: ManageAuthAccountsUseCase;
  let domainA: number;
  let domainB: number;
  let superSession: HttpSession;
  let adminSession: HttpSession;
  let promoteId: string; // A 의 일반 계정(레벨 승격 대상)
  let resetId: string; // A 의 일반 계정(비번 리셋 대상)
  let lockId: string; // A 의 일반 계정(잠금 해제 대상)
  let moveId: string; // A 의 일반 계정(도메인 이동 대상 — 역할 보유)
  let dupId: string; // A 의 일반 계정(B 에 같은 아이디 존재 — 이동 충돌 대상)
  let superId: string;
  let userBId: string; // B 의 일반 계정(타 도메인)
  const SUPER_PASSWORD = 'super-pass-1234';
  const ADMIN_PASSWORD = 'admin-pass-1234';
  const RESET_OLD = 'reset-old-1234';
  const LOCK_PASSWORD = 'lock-pass-1234';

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

    // 홈 도메인 A — super·admin·일반 계정 3종(승격/리셋/잠금 대상). super 는 admin 을 포함하므로(super ⊃ admin·0068)
    // isAdmin 도 함께 둔다(super 는 키 없이 단락 통과). 계정 그리드 cross-domain 보기 등 운영 영역 진입.
    const sup = await accounts.ensureUser({
      loginId: 'super',
      name: '플랫폼 운영자',
      password: SUPER_PASSWORD,
      isSuper: true,
      isAdmin: true,
    });
    superId = sup.id;
    // dadmin — 운영 화면 접근은 권한 키로 결정되므로 계정 관리 CRUD(accounts:*) 키를 가진 역할을 준다.
    const dadmin = await accounts.ensureUser({
      loginId: 'dadmin',
      name: '도메인 운영자',
      password: ADMIN_PASSWORD,
      isAdmin: true,
    });
    const opsRole = await accounts.ensureRole('account-ops', '계정 관리 CRUD');
    for (const key of crudPermissionKeys('accounts')) {
      await accounts.grantPermissionToRole(opsRole.id, key);
    }
    await accounts.assignRole(dadmin.id, opsRole.id);
    promoteId = (await accounts.ensureUser({ loginId: 'promote', name: '승격대상', password: 'promote-1234' })).id;
    resetId = (await accounts.ensureUser({ loginId: 'resettarget', name: '리셋대상', password: RESET_OLD })).id;
    lockId = (await accounts.ensureUser({ loginId: 'locktarget', name: '잠금대상', password: LOCK_PASSWORD })).id;

    // 도메인 이동 대상 — A 에 역할('mover')을 부여해 둔다(이동하면 이 역할이 끊기는지 본다 = 死메타 0).
    moveId = (await accounts.ensureUser({ loginId: 'movetarget', name: '이동대상', password: 'move-1234' })).id;
    const moverRole = await accounts.ensureRole('mover', '이동대상 역할');
    await accounts.assignRole(moveId, moverRole.id);

    // 같은 아이디 'dupacct' 를 A·B 양쪽에 둔다 — A→B 이동 시 (domain_id, login_id) 유일 제약 충돌(409) 확인용.
    dupId = (await accounts.ensureUser({ loginId: 'dupacct', name: '중복A', password: 'dup-1234' })).id;

    // 도메인 B 의 일반 계정 — super 전역 목록에 잡히되, 활성 A 에선 레벨 변경 대상이 못 된다(404).
    userBId = (await tenant.run(domainB, () =>
      accounts.ensureUser({ loginId: 'userb', name: 'B 사용자', password: 'userb-1234' }),
    )).id;
    await tenant.run(domainB, () =>
      accounts.ensureUser({ loginId: 'dupacct', name: '중복B', password: 'dup-1234' }),
    );

    base = await listen(app);
    superSession = await login(base, 'super', SUPER_PASSWORD);
    adminSession = await login(base, 'dadmin', ADMIN_PASSWORD);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('super 는 전 도메인 계정을 도메인 동반으로 보고 도메인 필터가 먹는다', async () => {
    const all = await call(base, 'GET', '/super/accounts', { session: superSession });
    expect(all.status).toBe(200);
    const byLogin = new Map<string, any>(all.body.map((a: any) => [a.loginId, a]));
    expect(byLogin.has('super')).toBe(true);
    expect(byLogin.has('userb')).toBe(true);
    expect(byLogin.get('userb').domainId).toBe(domainB);
    expect(byLogin.get('super').level).toBe('super');
    expect(byLogin.get('promote').level).toBe('normal');
    // 자격 해시가 새지 않는다.
    expect(all.body.every((a: Record<string, unknown>) => !('passwordHash' in a))).toBe(true);

    const onlyB = await call(base, 'GET', `/super/accounts?domainId=${domainB}`, { session: superSession });
    // B 소속(loginId ASC) — 이동 충돌 픽스처 dupacct(B) + userb.
    expect(onlyB.body.map((a: any) => a.loginId)).toEqual(['dupacct', 'userb']);
  });

  it('계정 그리드(grid-query)는 super 엔 cross-domain·admin 엔 자기 도메인만 보인다(스코프 강제)', async () => {
    // super: 전 도메인 — 도메인 B 의 userb 가 소속 도메인 동반으로 그리드에 보인다.
    const superGrid = await call(base, 'GET', '/admin/accounts/grid', { session: superSession });
    expect(superGrid.status).toBe(200);
    const superRow = superGrid.body.items.find((r: any) => r.loginId === 'userb');
    expect(superRow).toBeDefined();
    expect(superRow.domainId).toBe(domainB);
    // admin: 자기(활성 A) 도메인만 — 타 도메인 userb 는 그리드에 안 나온다(서버 스코프 강제·死메타 0).
    const adminGrid = await call(base, 'GET', '/admin/accounts/grid', { session: adminSession });
    expect(adminGrid.status).toBe(200);
    expect(adminGrid.body.items.map((r: any) => r.loginId)).not.toContain('userb');
  });

  it('super 가 일반 계정을 admin 으로 올리면 목록에 반영된다(200)', async () => {
    const promoted = await call(base, 'POST', `/super/accounts/${promoteId}/level`, {
      session: superSession,
      body: { level: 'admin' },
    });
    expect(promoted.status).toBe(200);

    const all = await call(base, 'GET', '/super/accounts', { session: superSession });
    const promote = all.body.find((a: any) => a.loginId === 'promote');
    expect(promote.level).toBe('admin');
  });

  it('super 는 본인 계정의 레벨을 못 바꾼다(400 — 자기강등 방지)', async () => {
    const denied = await call(base, 'POST', `/super/accounts/${superId}/level`, {
      session: superSession,
      body: { level: 'normal' },
    });
    expect(denied.status).toBe(400);
  });

  it('super 는 활성 도메인(A) 밖 계정의 레벨을 못 바꾼다(404 — 전환 먼저)', async () => {
    const denied = await call(base, 'POST', `/super/accounts/${userBId}/level`, {
      session: superSession,
      body: { level: 'admin' },
    });
    expect(denied.status).toBe(404);
  });

  it('★admin 은 super 영역이 전부 403 이다(레벨 못 올림 = escalation 0)', async () => {
    expect((await call(base, 'GET', '/super/accounts', { session: adminSession })).status).toBe(403);
    const escalate = await call(base, 'POST', `/super/accounts/${resetId}/level`, {
      session: adminSession,
      body: { level: 'super' },
    });
    expect(escalate.status).toBe(403);
  });

  it('admin 계정 목록에는 super 가 숨고 admin·일반은 보인다', async () => {
    const list = await call(base, 'GET', '/admin/accounts', { session: adminSession });
    expect(list.status).toBe(200);
    const logins = list.body.map((a: any) => a.loginId);
    expect(logins).not.toContain('super');
    expect(logins).toContain('dadmin');
    expect(logins).toContain('resettarget');
  });

  it('admin 이 계정 비번을 리셋하면 옛 비번은 막히고 새 비번으로 로그인된다(死메타 0)', async () => {
    const reset = await call(base, 'POST', `/admin/accounts/${resetId}/password`, {
      session: adminSession,
      body: { password: 'reset-new-9999' },
    });
    expect(reset.status).toBe(200);

    const oldLogin = await call(base, 'POST', '/auth/login', { body: { loginId: 'resettarget', password: RESET_OLD } });
    expect(oldLogin.status).toBe(401);
    const newLogin = await call(base, 'POST', '/auth/login', { body: { loginId: 'resettarget', password: 'reset-new-9999' } });
    expect(newLogin.status).toBe(200);
  });

  it('admin 이 잠긴 계정을 풀면 다시 로그인된다(死메타 0)', async () => {
    // 잠금 상태를 결정적으로 만든다(임계 횟수 무관) — 미래 시각까지 잠근다.
    await dataSource.query(
      `UPDATE users SET locked_until = now() + interval '1 hour', failed_login_count = 9 WHERE id = $1`,
      [lockId],
    );
    const locked = await call(base, 'POST', '/auth/login', { body: { loginId: 'locktarget', password: LOCK_PASSWORD } });
    expect(locked.status).toBe(423);

    const unlocked = await call(base, 'POST', `/admin/accounts/${lockId}/unlock`, { session: adminSession });
    expect(unlocked.status).toBe(200);

    const after = await call(base, 'POST', '/auth/login', { body: { loginId: 'locktarget', password: LOCK_PASSWORD } });
    expect(after.status).toBe(200);
  });

  it('★admin 은 계정 도메인 이동이 403 이다(super 독점 = escalation 0)', async () => {
    const denied = await call(base, 'POST', `/super/accounts/${moveId}/domain`, {
      session: adminSession,
      body: { domainId: domainB },
    });
    expect(denied.status).toBe(403);
  });

  it('super 는 본인 계정의 도메인을 못 바꾼다(400 — 자기 이동 방지)', async () => {
    const denied = await call(base, 'POST', `/super/accounts/${superId}/domain`, {
      session: superSession,
      body: { domainId: domainB },
    });
    expect(denied.status).toBe(400);
  });

  it('super 는 활성 도메인(A) 밖 계정을 못 옮긴다(404 — 전환 먼저)', async () => {
    const denied = await call(base, 'POST', `/super/accounts/${userBId}/domain`, {
      session: superSession,
      body: { domainId: domainA },
    });
    expect(denied.status).toBe(404);
  });

  it('super 는 없는 도메인으로는 못 옮긴다(400)', async () => {
    const denied = await call(base, 'POST', `/super/accounts/${moveId}/domain`, {
      session: superSession,
      body: { domainId: 999999 },
    });
    expect(denied.status).toBe(400);
  });

  it('대상 도메인에 같은 아이디가 있으면 못 옮긴다(409 — 유일 제약)', async () => {
    const denied = await call(base, 'POST', `/super/accounts/${dupId}/domain`, {
      session: superSession,
      body: { domainId: domainB },
    });
    expect(denied.status).toBe(409);
    // 충돌로 막혔으니 A 소속 그대로다(부분 적용 없음).
    const all = await call(base, 'GET', '/super/accounts', { session: superSession });
    expect(all.body.find((a: any) => a.id === dupId).domainId).toBe(domainA);
  });

  it('★super 가 계정을 다른 도메인으로 옮기면 소속이 바뀌고 이전 역할이 모두 끊긴다(死메타 0)', async () => {
    // 옮기기 전: A 도메인에서 역할 'mover' 보유.
    const rolesBefore = await dataSource.query(
      `SELECT count(*)::int AS n FROM user_roles WHERE user_id = $1`,
      [moveId],
    );
    expect(rolesBefore[0].n).toBe(1);

    const moved = await call(base, 'POST', `/super/accounts/${moveId}/domain`, {
      session: superSession,
      body: { domainId: domainB },
    });
    expect(moved.status).toBe(200);

    // 소속 도메인이 B 로 바뀐다(super 전역 목록에 반영 — 死메타 0).
    const all = await call(base, 'GET', '/super/accounts', { session: superSession });
    expect(all.body.find((a: any) => a.id === moveId).domainId).toBe(domainB);
    // 이전 도메인(A)의 역할 배정은 모두 끊겼다 — 새 도메인엔 그 역할이 없어 잔여 권한 0.
    const rolesAfter = await dataSource.query(
      `SELECT count(*)::int AS n FROM user_roles WHERE user_id = $1`,
      [moveId],
    );
    expect(rolesAfter[0].n).toBe(0);
  });
});
