import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { call, HttpSession, listen, login } from '../../../test/auth-http';
import { ActionRegistry } from '../../shared/action/action-registry';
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
import { EntityColumnDefOrmEntity } from '../../platform/dynamic-entity/adapter/out/persistence/entity-column-def.orm-entity';
import { EntityDefOrmEntity } from '../../platform/dynamic-entity/adapter/out/persistence/entity-def.orm-entity';
import {
  APPLY_ENTITY_DDL_USE_CASE,
  ApplyEntityDdlUseCase,
} from '../../platform/dynamic-entity/application/port/in/apply-entity-ddl.use-case';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from '../application/port/in/manage-auth-accounts.use-case';
import { AuthModule } from './auth.module';

/**
 * 계정 플래그(is_super/is_admin) 권한 통합 테스트 — super 만 권한 체크를 단락(메뉴·화면·버튼·액션 전부 통과)하고,
 * admin 은 우회 없는 "플래그 달린 일반 사용자"라 @admin 토큰·보유 역할로만 통과함을 실측한다(HTTP 라운드트립).
 * 데이터 격리(타 도메인)는 어느 플래그로도 풀리지 않는다.
 *
 * 핵심: ① 특수 토큰 @super·@admin 메뉴 가시성(admin 은 @admin 만·@super 는 super 독점) ② 일반 역할 메뉴/화면은
 *       super 만 역할 없이 통과(admin 은 403) ③ auth 버튼은 super 만 전부(admin 은 보유 키만) ④ requiredPermission
 *       액션은 super 만 통과(admin 403) — ★super 전 권한도 "무엇을 할 수 있나"(권한)만이고 타 도메인 데이터는 못 본다(격리 단일 경로·우회 0).
 */
describe('계정 플래그 권한 — super 만 전 권한 단락, admin 은 게이팅 대상, 데이터 격리 불변', () => {
  let app: INestApplication;
  let base: string;
  let dataSource: DataSource;
  let tenant: RequestTenantContext;
  let manageAccounts: ManageAuthAccountsUseCase;
  let managePlatform: ManagePlatformUseCase;
  let applyDdl: ApplyEntityDdlUseCase;
  let domainA: number;
  let domainB: number;

  let superSession: HttpSession;
  let adminSession: HttpSession;
  let plainSession: HttpSession;
  const SUPER_PASSWORD = 'super-pass-1234';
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
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    await dataSource.query('DROP TABLE IF EXISTS it_flag');
    tenant = app.get<RequestTenantContext>(TENANT_CONTEXT, { strict: false });
    manageAccounts = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE, { strict: false });
    managePlatform = app.get<ManagePlatformUseCase>(MANAGE_PLATFORM_USE_CASE, { strict: false });
    applyDdl = app.get<ApplyEntityDdlUseCase>(APPLY_ENTITY_DDL_USE_CASE, { strict: false });

    domainA = tenant.domainId();
    domainB = domainA + 1;
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now()), ($3, $4, now(), now())`,
      [domainA, DEFAULT_DOMAIN_NAME, domainB, 'tenant-b'],
    );

    // 계정 셋 — 셋 다 홈 도메인 A. super·admin 은 플래그만 갖고 어떤 역할도 부여하지 않는다(★단락만으로 통과 증명).
    await manageAccounts.ensureUser({
      loginId: 'flagsuper',
      name: '플랫폼 운영자',
      password: SUPER_PASSWORD,
      isSuper: true,
    });
    await manageAccounts.ensureUser({
      loginId: 'flagadmin',
      name: '도메인 운영자',
      password: ADMIN_PASSWORD,
      isAdmin: true,
    });
    await manageAccounts.ensureUser({ loginId: 'plain', name: '일반', password: PLAIN_PASSWORD });

    // 도메인 A 메뉴 — 토큰·일반역할·데이터URL·버튼을 한 세트로 둔다.
    await managePlatform.createMenu({ name: 'open', path: '/open', menuType: 'SCREEN' });
    await managePlatform.createMenu({ name: 'superMenu', path: '/super-menu', menuType: 'SCREEN', authority: ['@super'] });
    await managePlatform.createMenu({ name: 'adminMenu', path: '/admin-menu', menuType: 'SCREEN', authority: ['@admin'] });
    await managePlatform.createMenu({
      name: 'secured',
      path: '/secured',
      menuType: 'SCREEN',
      template: 'grid',
      resourceUrl: '/data/itflag',
      gridSaveUrl: '/data/itflag/bulk',
      authority: ['ops'], // 아무도 가지지 않은 역할 — 플래그 단락만으로 통과하는지 본다.
    });
    const btnScreen = await managePlatform.createMenu({
      name: 'btnscreen',
      path: '/btnscreen',
      menuType: 'SCREEN',
      template: 'grid',
    });
    await managePlatform.createButton({
      menuId: btnScreen.id,
      name: 'securedBtn',
      action: 'save',
      position: 'top-right',
      auth: 'btn:secured',
    });
    await managePlatform.createButton({ menuId: btnScreen.id, name: 'openBtn', action: 'export', position: 'top-right' });
    await manageAccounts.ensurePermission({ key: 'btn:secured', name: '보호 버튼' });

    // 도메인 B 전용 메뉴 — 어떤 A 계정에게도(플래그 포함) 보이면 안 된다(테넌트 격리).
    await tenant.run(domainB, () =>
      managePlatform.createMenu({ name: 'bonly', path: '/b-only', menuType: 'SCREEN' }),
    );

    // 동적 엔티티 itflag — A 에 2행, B 에 1행. 플래그 admin 이 GET /data/itflag 로 A 2행만 보는지(격리) 본다.
    const entityId = randomUUID();
    await dataSource.getRepository(EntityDefOrmEntity).save({
      id: entityId,
      domainId: domainA,
      name: 'itflag',
      tableName: 'it_flag',
      description: null,
      resourceUrl: '/data/itflag',
      saveUrl: '/data/itflag/bulk',
      idField: 'id',
      idType: 'uuid',
      extEntity: null,
      clearPlatformCacheOnSave: false,
      creatorId: null,
      updaterId: null,
    });
    await dataSource.getRepository(EntityColumnDefOrmEntity).save({
      id: randomUUID(),
      domainId: domainA,
      entityId,
      name: 'title',
      description: null,
      colType: 'string',
      colSize: null,
      nullable: true,
      pk: false,
      rank: 1,
      uniqRank: null,
      term: null,
      refEntity: null,
      refValueField: null,
      refDisplayField: null,
    });
    const ddl = await applyDdl.apply(entityId, false);
    expect(ddl?.applied).toBe(true);
    // A 2행 + B 1행 — domain_id 로 직접 박는다(B 행은 어떤 A 요청도 못 봐야 한다).
    await dataSource.query(
      `INSERT INTO it_flag (id, title, domain_id, created_at, updated_at)
       VALUES ($1, 'a-1', $4, now(), now()), ($2, 'a-2', $4, now(), now()), ($3, 'b-1', $5, now(), now())`,
      [randomUUID(), randomUUID(), randomUUID(), domainA, domainB],
    );

    base = await listen(app);
    superSession = await login(base, 'flagsuper', SUPER_PASSWORD);
    adminSession = await login(base, 'flagadmin', ADMIN_PASSWORD);
    plainSession = await login(base, 'plain', PLAIN_PASSWORD);
  });

  afterAll(async () => {
    await app?.close();
  });

  /** 트리 응답에서 노드 이름만 뽑는다. */
  async function menuNames(session: HttpSession): Promise<string[]> {
    const res = await call(base, 'GET', '/menus', { session });
    expect(res.status).toBe(200);
    return res.body.map((node: { name: string }) => node.name);
  }

  it('@super·@admin 토큰 + 일반 역할 메뉴를 플래그가 가른다(super 만 일반 역할 단락·admin 은 @admin 만)', async () => {
    const superNames = await menuNames(superSession);
    expect(superNames).toEqual(expect.arrayContaining(['open', 'superMenu', 'adminMenu', 'secured', 'btnscreen']));

    const adminNames = await menuNames(adminSession);
    // admin 은 @admin 토큰 메뉴와 무제한 메뉴만 본다 — 일반 역할 메뉴(secured=ops)는 우회 못 해 숨고, @super 도 못 본다.
    expect(adminNames).toEqual(expect.arrayContaining(['open', 'adminMenu', 'btnscreen']));
    expect(adminNames).not.toContain('secured');
    expect(adminNames).not.toContain('superMenu');

    const plainNames = await menuNames(plainSession);
    // 일반 사용자는 무제한(open) 외엔 전부 숨는다.
    expect(plainNames).toContain('open');
    expect(plainNames).not.toContain('superMenu');
    expect(plainNames).not.toContain('adminMenu');
    expect(plainNames).not.toContain('secured');
  });

  it('화면 가드 — super 만 역할 밖 화면(secured=ops) 200, admin·일반은 403(admin 우회 없음)', async () => {
    const asSuper = await call(base, 'GET', '/menus/screen?path=/secured', { session: superSession });
    expect(asSuper.status).toBe(200);
    const asAdmin = await call(base, 'GET', '/menus/screen?path=/secured', { session: adminSession });
    expect(asAdmin.status).toBe(403);
    const asPlain = await call(base, 'GET', '/menus/screen?path=/secured', { session: plainSession });
    expect(asPlain.status).toBe(403);
  });

  it('버튼 가시성 — super 는 auth 버튼을 전부 보고, admin(보유 키 0)·일반은 숨는다', async () => {
    const asSuper = await call(base, 'GET', '/menus/screen?path=/btnscreen', { session: superSession });
    expect(asSuper.body.buttons.map((b: { name: string }) => b.name).sort()).toEqual(['openBtn', 'securedBtn']);
    // admin 은 btn:secured 키가 없어 securedBtn 이 메타에서 제거된다(우회 없음). openBtn 은 키 없어 항상 노출.
    const asAdmin = await call(base, 'GET', '/menus/screen?path=/btnscreen', { session: adminSession });
    expect(asAdmin.body.buttons.map((b: { name: string }) => b.name)).toEqual(['openBtn']);
    const asPlain = await call(base, 'GET', '/menus/screen?path=/btnscreen', { session: plainSession });
    expect(asPlain.body.buttons.map((b: { name: string }) => b.name)).toEqual(['openBtn']);
  });

  it('액션 — super 만 requiredPermission 없이 통과, admin·일반은 403(admin 우회 없음)', async () => {
    const registry = app.get(ActionRegistry, { strict: false });
    registry.register({
      key: 'it-flag-action',
      requiredPermission: 'flag:run',
      run: async () => ({ ok: true }),
    });
    const allowed = await call(base, 'POST', '/actions/it-flag-action', { session: superSession, body: { input: {} } });
    expect(allowed.status).toBe(200);
    expect(allowed.body.ok).toBe(true);
    const deniedAdmin = await call(base, 'POST', '/actions/it-flag-action', { session: adminSession, body: { input: {} } });
    expect(deniedAdmin.status).toBe(403);
    const denied = await call(base, 'POST', '/actions/it-flag-action', { session: plainSession, body: { input: {} } });
    expect(denied.status).toBe(403);
  });

  it('★super 전 권한 단락은 권한만 — 자기 도메인(A) 데이터만 보고 타 도메인(B)은 격리된다', async () => {
    // super 는 secured(=/data/itflag·authority ops) 화면 접근을 플래그로 통과하지만, 행은 홈 도메인 A 의 2행만(B 1행 격리·격리는 우회 불가).
    const rows = await call(base, 'GET', '/data/itflag', { session: superSession });
    expect(rows.status).toBe(200);
    expect(rows.body.total).toBe(2);
    expect(rows.body.items.map((r: { title: string }) => r.title).sort()).toEqual(['a-1', 'a-2']);

    // 타 도메인 전용 메뉴는 super 에게도 보이지 않는다(메뉴 격리=테넌트 스코프·플래그 무관).
    const superNames = await menuNames(superSession);
    expect(superNames).not.toContain('bonly');

    // admin 은 secured(=ops) 화면 접근부터 막힌다(데이터 라우트도 화면 authority 게이트·우회 없음) — 403.
    const adminDenied = await call(base, 'GET', '/data/itflag', { session: adminSession });
    expect(adminDenied.status).toBe(403);
  });
});
