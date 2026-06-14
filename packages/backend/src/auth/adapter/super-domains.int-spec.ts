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

  describe('도메인 관리 화면 전용 저장(POST /super/domains/save) — bulk 팬아웃·빈 도메인만 삭제·escalation 0', () => {
    it('created→생성, updated→수정 — 생성한 도메인은 곧 목록(선택기 소스)에도 뜬다(死메타0)', async () => {
      // created: 새 도메인 → 같은 cross-domain 소스(/super/domains)와 그리드(/super/domains/grid)에 반영.
      const save = await call(base, 'POST', '/super/domains/save', {
        session: superSession,
        body: { created: [{ name: 'save-new', description: '신규' }], updated: [], deleted: [] },
      });
      expect(save.status).toBe(200);

      const list = await call(base, 'GET', '/super/domains', { session: superSession });
      const created = list.body.find((d: { name: string }) => d.name === 'save-new');
      expect(created).toBeDefined();

      const grid = await call(base, 'GET', '/super/domains/grid?name=save-new', { session: superSession });
      expect(grid.status).toBe(200);
      expect(grid.body.items.map((d: { name: string }) => d.name)).toContain('save-new');

      // updated: 같은 도메인 이름·설명 수정.
      const upd = await call(base, 'POST', '/super/domains/save', {
        session: superSession,
        body: { created: [], updated: [{ id: created.id, name: 'save-new2', description: '수정' }], deleted: [] },
      });
      expect(upd.status).toBe(200);
      const after = await call(base, 'GET', '/super/domains', { session: superSession });
      expect(after.body.find((d: { id: number }) => d.id === created.id).name).toBe('save-new2');
    });

    it('deleted — 빈 도메인은 삭제(200), 계정이 남은 도메인은 400', async () => {
      // 빈 도메인 생성 → 삭제 200.
      const empty = (
        await call(base, 'POST', '/super/domains', { session: superSession, body: { name: 'to-delete-empty' } })
      ).body;
      const del = await call(base, 'POST', '/super/domains/save', {
        session: superSession,
        body: { created: [], updated: [], deleted: [String(empty.id)] },
      });
      expect(del.status).toBe(200);
      expect(
        (await call(base, 'GET', '/super/domains', { session: superSession })).body.some(
          (d: { id: number }) => d.id === empty.id,
        ),
      ).toBe(false);

      // 계정이 있는 도메인 → 삭제 400(빈 도메인만 허용).
      const withUser = (
        await call(base, 'POST', '/super/domains', { session: superSession, body: { name: 'to-delete-busy' } })
      ).body;
      await tenant.run(withUser.id, () =>
        accounts.ensureUser({ loginId: 'tenant-user', name: '테넌트 사용자', password: 'tenant-pass-1234' }),
      );
      const blocked = await call(base, 'POST', '/super/domains/save', {
        session: superSession,
        body: { created: [], updated: [], deleted: [String(withUser.id)] },
      });
      expect(blocked.status).toBe(400);
      expect(blocked.body.message).toContain('계정');
      // 막혔으니 도메인은 그대로 남아 있다.
      expect(
        (await call(base, 'GET', '/super/domains', { session: superSession })).body.some(
          (d: { id: number }) => d.id === withUser.id,
        ),
      ).toBe(true);
    });

    it('deleted — 역할만 남은 도메인도 400(계정 0·역할 1)', async () => {
      const withRole = (
        await call(base, 'POST', '/super/domains', { session: superSession, body: { name: 'to-delete-role' } })
      ).body;
      // 계정 없이 역할만 만든다 — 빈 도메인이 아니므로 삭제가 막혀야 한다.
      await tenant.run(withRole.id, () => accounts.ensureRole('lonely-role', '계정 없는 역할'));
      const blocked = await call(base, 'POST', '/super/domains/save', {
        session: superSession,
        body: { created: [], updated: [], deleted: [String(withRole.id)] },
      });
      expect(blocked.status).toBe(400);
      expect(blocked.body.message).toContain('역할');
    });

    it('비-super 는 도메인 저장이 막힌다 — 라우트 403(@RequireSuper·application 단언 이중)', async () => {
      const denied = await call(base, 'POST', '/super/domains/save', {
        session: plainSession,
        body: { created: [{ name: 'sneak' }], updated: [], deleted: [] },
      });
      expect(denied.status).toBe(403);
      // 막혔으니 도메인은 안 생겼다(서버 최종 강제).
      expect(
        (await call(base, 'GET', '/super/domains', { session: superSession })).body.some(
          (d: { name: string }) => d.name === 'sneak',
        ),
      ).toBe(false);
    });
  });
});
