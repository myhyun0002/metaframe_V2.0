import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { call, listen, login } from '../../../../../test/auth-http';
import { buildPlatformDataSourceOptions } from '../../../../platform/adapter/out/persistence/typeorm.options';
import { DEFAULT_DOMAIN_NAME } from '../../../../platform/adapter/out/tenant/static-tenant-context';
import { PlatformModule } from '../../../../platform/adapter/platform.module';
import { TENANT_CONTEXT, TenantContext } from '../../../../shared/tenant/tenant-context';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from '../../../application/port/in/manage-auth-accounts.use-case';
import { seedAuthAdmin } from '../../../auth-seed';
import { applyMetaframeHttpDefaults } from '../../../../shared/http/configure-http-server';
import { AuthModule } from '../../auth.module';

/**
 * 인증 세션 통합 테스트 — 실제 Postgres('_test')+Redis+HTTP 리슨으로 세션 인증의 사활 경로 전부.
 * 검증: seedAuthAdmin 멱등(비번 불변)·세션 라운드트립(login→쿠키→me→logout→401)·로그인 실패 단일
 *       문구·연속 실패 잠금(423)·disabled 거부·CSRF(토큰 없는 쓰기 403·정상 통과)·@Public 동작.
 */
describe('auth 세션 통합 (express-session + RedisSessionStore + argon2)', () => {
  let app: NestExpressApplication;
  let base: string;
  let dataSource: DataSource;
  let tenant: TenantContext;
  let manage: ManageAuthAccountsUseCase;

  const ADMIN_PASSWORD = 'admin-pass-123';

  beforeAll(async () => {
    // 인증 설정은 부팅 시 env 에서 1회 조립된다 — 모듈 컴파일 전에 세팅한다(잠금 임계는 빠른 검증용 3회).
    process.env.SESSION_SECRET = 'it-session-secret';
    process.env.AUTH_LOCK_THRESHOLD = '3';
    process.env.AUTH_LOCK_DURATION_SECONDS = '900';

    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        PlatformModule,
        AuthModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    // 데모·L2 부트스트랩과 동형으로 HTTP 기본값(ETag off 등)을 적용한다.
    applyMetaframeHttpDefaults(app);
    await app.init();
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    // synchronize(true) 가 부팅 때 보장된 기본 도메인 행을 지웠으므로, 해석된 id 그대로 복원한다.
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );
    manage = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE, { strict: false });
    base = await listen(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('seedAuthAdmin 은 멱등이다 — 재실행해도 행이 안 늘고 비밀번호를 덮지 않는다', async () => {
    await seedAuthAdmin(app, { loginId: 'admin', password: ADMIN_PASSWORD });
    const [before] = await dataSource.query(`SELECT password_hash FROM users WHERE login_id = 'admin'`);
    // 다른 비밀번호로 재실행 — 기존 계정은 불변이어야 한다(운영 계정 보호).
    await seedAuthAdmin(app, { loginId: 'admin', password: 'different-pass-999' });
    const users = await dataSource.query(`SELECT count(*)::int AS n FROM users WHERE login_id = 'admin'`);
    const roles = await dataSource.query(`SELECT count(*)::int AS n FROM roles WHERE name = 'admin'`);
    const links = await dataSource.query(`SELECT count(*)::int AS n FROM user_roles`);
    const [after] = await dataSource.query(`SELECT password_hash FROM users WHERE login_id = 'admin'`);
    expect(users[0].n).toBe(1);
    expect(roles[0].n).toBe(1);
    expect(links[0].n).toBe(1);
    expect(after.password_hash).toBe(before.password_hash);
    // 해시는 argon2id 형식으로 저장된다(평문 금지).
    expect(after.password_hash).toMatch(/^\$argon2id\$/);
  });

  it('ETag 비활성 — GET 응답에 etag 헤더가 없어 조건부 304 함정이 차단된다', async () => {
    // applyMetaframeHttpDefaults 미적용이면 express 가 weak ETag 를 붙여, 재방문 시 304(본문 없음)가
    // 프론트의 비-2xx 실패 처리로 "연결 실패" 가 된다. 적용했으므로 응답에 etag 헤더가 없어야 한다.
    const session = await login(base, 'admin', ADMIN_PASSWORD);
    const res = await fetch(`${base}/auth/me`, { headers: { cookie: session.cookie } });
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).toBeNull();
  });

  it('미인증 요청은 보호 라우트에서 401 이다 (AuthModule opt-in 강제)', async () => {
    const res = await call(base, 'GET', '/menus');
    expect(res.status).toBe(401);
    expect(res.body.message).toContain('로그인');
  });

  it('세션 라운드트립 — login 이 HttpOnly 쿠키를 발급하고 me 가 인증되고 logout 후 401 이다', async () => {
    const res = await call(base, 'POST', '/auth/login', {
      body: { loginId: 'admin', password: ADMIN_PASSWORD },
    });
    expect(res.status).toBe(200);
    expect(res.body.principal.loginId).toBe('admin');
    // 쿠키 정책 실측 — 이름·HttpOnly·SameSite=Lax(로컬 dev 라 Secure 없음).
    const cookie = res.setCookie.find((c) => c.startsWith('mf.sid='))!;
    expect(cookie).toBeDefined();
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');

    const sid = cookie.split(';')[0];
    const me = await call(base, 'GET', '/auth/me', { cookie: sid });
    expect(me.status).toBe(200);
    expect(me.body.principal.loginId).toBe('admin');
    expect(me.body.roles).toContain('admin');
    expect(me.body.csrfToken).toMatch(/^[0-9a-f]{64}$/);

    // 로그아웃(멱등) — 세션 파기 후 같은 쿠키는 401, 재호출도 200 이다.
    const out = await call(base, 'POST', '/auth/logout', { cookie: sid });
    expect(out.status).toBe(200);
    const meAfter = await call(base, 'GET', '/auth/me', { cookie: sid });
    expect(meAfter.status).toBe(401);
    const outAgain = await call(base, 'POST', '/auth/logout');
    expect(outAgain.status).toBe(200);
  });

  it('로그인 성공 시 세션 id 를 재발급한다(고정 방지) — 로그인 전후 sid 가 다르다', async () => {
    const first = await login(base, 'admin', ADMIN_PASSWORD);
    // 이미 인증된 세션 쿠키로 다시 로그인 — regenerate 가 새 sid 를 발급해야 한다.
    const res = await call(base, 'POST', '/auth/login', {
      cookie: first.cookie,
      body: { loginId: 'admin', password: ADMIN_PASSWORD },
    });
    expect(res.status).toBe(200);
    const renewed = res.setCookie.find((c) => c.startsWith('mf.sid='))!.split(';')[0];
    expect(renewed).not.toBe(first.cookie);
  });

  it('로그인 실패는 없는 아이디든 틀린 비번이든 같은 단일 문구 401 이다(계정 존재 비노출)', async () => {
    const wrongPassword = await call(base, 'POST', '/auth/login', {
      body: { loginId: 'admin', password: 'nope-wrong-pass' },
    });
    const unknownId = await call(base, 'POST', '/auth/login', {
      body: { loginId: 'no-such-user', password: 'whatever-123' },
    });
    expect(wrongPassword.status).toBe(401);
    expect(unknownId.status).toBe(401);
    expect(wrongPassword.body.message).toBe(unknownId.body.message);
    // 실패 카운터를 남기지 않게 정리(다른 테스트와 격리).
    await dataSource.query(`UPDATE users SET failed_login_count = 0, locked_until = NULL`);
  });

  it('연속 실패가 임계(3회)에 닿으면 잠기고, 잠금 중엔 올바른 비번도 423 이다', async () => {
    await manage.ensureUser({ loginId: 'lockme', name: '잠금 대상', password: 'lockme-pass-1' });
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await call(base, 'POST', '/auth/login', {
        body: { loginId: 'lockme', password: 'wrong-pass' },
      });
      expect(res.status).toBe(401);
    }
    const locked = await call(base, 'POST', '/auth/login', {
      body: { loginId: 'lockme', password: 'lockme-pass-1' },
    });
    expect(locked.status).toBe(423);
    expect(locked.body.message).toContain('잠겨');
    // 잠금 해제 시각이 지나면 자동 해제된다 — 과거로 돌려 성공을 확인하고 카운터 리셋을 본다.
    await dataSource.query(`UPDATE users SET locked_until = now() - interval '1 second' WHERE login_id = 'lockme'`);
    const session = await login(base, 'lockme', 'lockme-pass-1');
    expect(session.cookie).toContain('mf.sid=');
    const [row] = await dataSource.query(
      `SELECT failed_login_count, locked_until, last_login_at FROM users WHERE login_id = 'lockme'`,
    );
    expect(row.failed_login_count).toBe(0);
    expect(row.locked_until).toBeNull();
    expect(row.last_login_at).not.toBeNull();
  });

  it('disabled 계정은 올바른 비번이어도 단일 문구 401 이다', async () => {
    await manage.ensureUser({ loginId: 'gone', name: '꺼진 계정', password: 'gone-pass-123' });
    await dataSource.query(`UPDATE users SET status = 'disabled' WHERE login_id = 'gone'`);
    const res = await call(base, 'POST', '/auth/login', {
      body: { loginId: 'gone', password: 'gone-pass-123' },
    });
    expect(res.status).toBe(401);
  });

  it('CSRF — 토큰 없는 쓰기는 403, /auth/me 의 토큰을 헤더로 보내면 통과한다', async () => {
    const session = await login(base, 'admin', ADMIN_PASSWORD);
    const noToken = await call(base, 'POST', '/menus', {
      cookie: session.cookie,
      body: { name: 'csrf-blocked', path: '/csrf-blocked', menuType: 'MENU' },
    });
    expect(noToken.status).toBe(403);
    expect(noToken.body.message).toContain('CSRF');

    const withToken = await call(base, 'POST', '/menus', {
      session,
      body: { name: 'csrf-ok', path: '/csrf-ok', menuType: 'MENU' },
    });
    expect(withToken.status).toBe(201);
    // 틀린 토큰도 403 — timingSafeEqual 불일치.
    const badToken = await call(base, 'POST', '/menus', {
      session: { cookie: session.cookie, csrf: 'f'.repeat(64) },
      body: { name: 'csrf-bad', path: '/csrf-bad', menuType: 'MENU' },
    });
    expect(badToken.status).toBe(403);
  });
});
