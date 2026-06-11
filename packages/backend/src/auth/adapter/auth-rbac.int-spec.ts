import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { call, HttpSession, listen, login } from '../../../test/auth-http';
import { ActionRegistry } from '../../shared/action/action-registry';
import { RowScopeContributorRegistry } from '../../shared/auth/row-scope-registry';
import { TENANT_CONTEXT, TenantContext } from '../../shared/tenant/tenant-context';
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
import { seedAuthAdmin } from '../auth-seed';
import { AuthModule } from './auth.module';

/**
 * RBAC 4계층 통합 테스트 — 실제 Postgres('_test')+Redis+HTTP 리슨으로 권한 계층이 "실제로 막는" 것을 실측.
 * 검증(死메타 0 매트릭스): ① menus.authority 역할 밖 메뉴 트리 제외 ② 화면 메타/데이터 403
 *       ④ ActionHandler.requiredPermission 액션 403(+권한 부여 즉시 반영=grants 캐시 무효화)
 *       ③ permissions.row_scope='own' 내 행만·Contributor In() scope·row_scope 없으면 파리티
 *       ④' menu_buttons.auth·menu_detail_buttons.auth 버튼 가시성(화면 메타 응답 필터)
 *       + creator/updater 기록(HTTP 쓰기 경로).
 */
describe('auth RBAC 4계층 통합 (Guard·메뉴 필터·행 scope·액션 권한)', () => {
  let app: INestApplication;
  let base: string;
  let dataSource: DataSource;
  let tenant: TenantContext;
  let manageAccounts: ManageAuthAccountsUseCase;
  let managePlatform: ManagePlatformUseCase;
  let applyDdl: ApplyEntityDdlUseCase;

  let admin: HttpSession;
  let viewer: HttpSession;
  const ADMIN_PASSWORD = 'admin-pass-123';
  const VIEWER_PASSWORD = 'viewer-pass-123';
  let adminUserId: string;
  let viewerUserId: string;
  let viewerRoleId: string;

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
    await dataSource.query('DROP TABLE IF EXISTS it_rows');
    tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );
    manageAccounts = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE, { strict: false });
    managePlatform = app.get<ManagePlatformUseCase>(MANAGE_PLATFORM_USE_CASE, { strict: false });
    applyDdl = app.get<ApplyEntityDdlUseCase>(APPLY_ENTITY_DDL_USE_CASE, { strict: false });

    // 계정 — 관리자(admin 역할)와 일반 사용자(viewer 역할).
    await seedAuthAdmin(app, { loginId: 'admin', password: ADMIN_PASSWORD });
    const viewerUser = await manageAccounts.ensureUser({
      loginId: 'viewer',
      name: '일반 사용자',
      password: VIEWER_PASSWORD,
    });
    const viewerRole = await manageAccounts.ensureRole('viewer', '제한 역할');
    await manageAccounts.assignRole(viewerUser.id, viewerRole.id);
    viewerUserId = viewerUser.id;
    viewerRoleId = viewerRole.id;
    const adminUser = await manageAccounts.findUser('admin');
    adminUserId = adminUser!.id;

    // 메뉴 3종 — 무제한(open)·admin 전용(secured: 데이터 URL 보유)·ops 전용(아무도 없음).
    await managePlatform.createMenu({ name: 'open', path: '/open', menuType: 'SCREEN' });
    await managePlatform.createMenu({
      name: 'secured',
      path: '/secured',
      menuType: 'SCREEN',
      template: 'grid',
      resourceUrl: '/data/itauth',
      gridSaveUrl: '/data/itauth/bulk',
      authority: ['admin'],
    });
    await managePlatform.createMenu({ name: 'opsonly', path: '/opsonly', menuType: 'SCREEN', authority: ['ops'] });

    base = await listen(app);
    admin = await login(base, 'admin', ADMIN_PASSWORD);
    viewer = await login(base, 'viewer', VIEWER_PASSWORD);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('① 메뉴 — 트리 응답이 grants.roles 로 걸러져 권한 밖 메뉴가 숨는다(authority null 은 무제한)', async () => {
    const asViewer = await call(base, 'GET', '/menus', { session: viewer });
    expect(asViewer.status).toBe(200);
    const viewerNames = asViewer.body.map((node: { name: string }) => node.name);
    expect(viewerNames).toContain('open');
    expect(viewerNames).not.toContain('secured');
    expect(viewerNames).not.toContain('opsonly');

    const asAdmin = await call(base, 'GET', '/menus', { session: admin });
    const adminNames = asAdmin.body.map((node: { name: string }) => node.name);
    expect(adminNames).toContain('open');
    expect(adminNames).toContain('secured');
    expect(adminNames).not.toContain('opsonly');
  });

  it('② 화면 메타 — authority 밖 화면은 403(3요소 안내), 허용 역할은 200 이다', async () => {
    const denied = await call(base, 'GET', '/menus/screen?path=/secured', { session: viewer });
    expect(denied.status).toBe(403);
    expect(denied.body.message).toContain('권한');

    const allowed = await call(base, 'GET', '/menus/screen?path=/secured', { session: admin });
    expect(allowed.status).toBe(200);
    const open = await call(base, 'GET', '/menus/screen?path=/open', { session: viewer });
    expect(open.status).toBe(200);
  });

  it('② 화면 데이터 — 화면의 resource_url 에 속한 데이터 요청도 같은 authority 로 403 이다', async () => {
    const denied = await call(base, 'GET', '/data/itauth', { session: viewer });
    expect(denied.status).toBe(403);
    const deniedSave = await call(base, 'POST', '/data/itauth/bulk', { session: viewer, body: {} });
    expect(deniedSave.status).toBe(403);
  });

  it('④ 액션 — requiredPermission 핸들러는 권한 없으면 403, 권한을 부여하면 즉시 통과한다(grants 캐시 무효화)', async () => {
    const registry = app.get(ActionRegistry, { strict: false });
    registry.register({
      key: 'it-secured-action',
      requiredPermission: 'it:run',
      run: async () => ({ ok: true, message: '실행됨' }),
    });
    await manageAccounts.ensurePermission({ key: 'it:run', name: '통합 테스트 실행' });

    const denied = await call(base, 'POST', '/actions/it-secured-action', {
      session: viewer,
      body: { input: {} },
    });
    expect(denied.status).toBe(403);
    expect(denied.body.message).toContain('it:run');

    // 권한을 역할에 다는 즉시(재로그인 없이) 반영돼야 한다 — grants 캐시 무효화 실측.
    await manageAccounts.grantPermissionToRole(viewerRoleId, 'it:run');
    const allowed = await call(base, 'POST', '/actions/it-secured-action', {
      session: viewer,
      body: { input: {} },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.body.ok).toBe(true);

    const me = await call(base, 'GET', '/auth/me', { session: viewer });
    expect(me.body.permissions).toContain('it:run');

    // requiredPermission 없는 핸들러는 누구나 실행한다(무제한).
    registry.register({ key: 'it-open-action', run: async () => ({ ok: true }) });
    const open = await call(base, 'POST', '/actions/it-open-action', { session: viewer, body: {} });
    expect(open.status).toBe(200);
  });

  it('creator/updater — HTTP 쓰기 경로가 insert 에 생성자+수정자, update 에 수정자를 기록한다', async () => {
    const created = await call(base, 'POST', '/menus', {
      session: admin,
      body: { name: 'audited', path: '/audited', menuType: 'MENU' },
    });
    expect(created.status).toBe(201);
    const [afterInsert] = await dataSource.query(
      `SELECT creator_id, updater_id FROM menus WHERE name = 'audited'`,
    );
    expect(afterInsert.creator_id).toBe(adminUserId);
    expect(afterInsert.updater_id).toBe(adminUserId);

    // 다른 사용자가 수정하면 updater 만 그 사용자로 바뀐다(creator 불변).
    const patched = await call(base, 'PATCH', `/menus/${created.body.id}`, {
      session: viewer,
      body: { description: '수정됨' },
    });
    expect(patched.status).toBe(200);
    const [afterUpdate] = await dataSource.query(
      `SELECT creator_id, updater_id FROM menus WHERE name = 'audited'`,
    );
    expect(afterUpdate.creator_id).toBe(adminUserId);
    expect(afterUpdate.updater_id).toBe(viewerUserId);
  });

  describe("④' 버튼 가시성 — buttons.auth 가 화면 메타 응답에서 권한 밖 버튼을 숨긴다", () => {
    // requiredPermission(액션 실행 강제·403)과 buttons.auth(버튼 노출 권위)는 다른 계층이다 —
    // 전자는 /actions 실행을 막고(위 ④), 이 블록은 후자(화면 메타 응답의 버튼 필터)만 실측한다.
    beforeAll(async () => {
      // 화면 자체는 무제한(authority null) — 버튼 가시성만 분리해 본다. 마스터·상세 각각
      // 보호 버튼(auth=btn:secured)과 무제한 버튼(auth=null)을 둔다.
      const menu = await managePlatform.createMenu({
        name: 'btnscreen',
        path: '/btnscreen',
        menuType: 'SCREEN',
        template: 'grid',
      });
      await managePlatform.createButton({
        menuId: menu.id,
        name: 'securedBtn',
        action: 'save',
        position: 'top-right',
        auth: 'btn:secured',
      });
      await managePlatform.createButton({ menuId: menu.id, name: 'openBtn', action: 'export', position: 'top-right' });
      const detail = await managePlatform.createDetail({ menuId: menu.id, name: 'sub' });
      await managePlatform.createDetailButton({
        menuDetailId: detail.id,
        name: 'securedSub',
        action: 'save',
        position: 'top-right',
        auth: 'btn:secured',
      });
      await managePlatform.createDetailButton({
        menuDetailId: detail.id,
        name: 'openSub',
        action: 'export',
        position: 'top-right',
      });
      await manageAccounts.ensurePermission({ key: 'btn:secured', name: '보호 버튼' });
    });

    it('권한 없는 사용자에겐 auth 버튼이 응답에서 빠지고 auth=null 버튼은 항상 보인다(마스터·상세 동일)', async () => {
      const meta = await call(base, 'GET', '/menus/screen?path=/btnscreen', { session: viewer });
      expect(meta.status).toBe(200);
      expect(meta.body.buttons.map((b: { name: string }) => b.name)).toEqual(['openBtn']);
      expect(meta.body.details[0].buttons.map((b: { name: string }) => b.name)).toEqual(['openSub']);
    });

    it('권한을 역할에 부여하면 즉시(재로그인 없이) 버튼이 보인다 — grants 캐시 무효화 실측', async () => {
      await manageAccounts.grantPermissionToRole(viewerRoleId, 'btn:secured');
      const meta = await call(base, 'GET', '/menus/screen?path=/btnscreen', { session: viewer });
      expect(meta.status).toBe(200);
      expect(meta.body.buttons.map((b: { name: string }) => b.name).sort()).toEqual(['openBtn', 'securedBtn']);
      expect(meta.body.details[0].buttons.map((b: { name: string }) => b.name).sort()).toEqual([
        'openSub',
        'securedSub',
      ]);
    });
  });

  describe('③ 행 수준 scope (/data 쿼리 합성)', () => {
    beforeAll(async () => {
      // 화면(메뉴)에 묶이지 않은 동적 엔티티 — 화면 authority 와 분리해 행 scope 만 본다.
      const domainId = tenant.domainId();
      const entityId = randomUUID();
      await dataSource.getRepository(EntityDefOrmEntity).save({
        id: entityId,
        domainId,
        name: 'itrows',
        tableName: 'it_rows',
        description: null,
        resourceUrl: '/data/itrows',
        saveUrl: '/data/itrows/bulk',
        idField: 'id',
        idType: 'uuid',
        extEntity: null,
        clearPlatformCacheOnSave: false,
        creatorId: null,
        updaterId: null,
      });
      await dataSource.getRepository(EntityColumnDefOrmEntity).save([
        {
          id: randomUUID(),
          domainId,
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
        },
      ]);
      const ddl = await applyDdl.apply(entityId, false);
      expect(ddl?.applied).toBe(true);

      // 행을 두 사용자 명의로 만든다 — creator_id 가 HTTP 세션 principal 로 박힌다.
      const byAdmin = await call(base, 'POST', '/data/itrows/bulk', {
        session: admin,
        body: { created: [{ title: 'admin-row-1' }, { title: 'admin-row-2' }] },
      });
      expect(byAdmin.status).toBe(201);
      const byViewer = await call(base, 'POST', '/data/itrows/bulk', {
        session: viewer,
        body: { created: [{ title: 'viewer-row-1' }] },
      });
      expect(byViewer.status).toBe(201);
    });

    it('row_scope 권한이 없으면 기존과 동일하게 전 행이 보인다(파리티)', async () => {
      const all = await call(base, 'GET', '/data/itrows', { session: admin });
      expect(all.status).toBe(200);
      expect(all.body.total).toBe(3);
    });

    it("row_scope='own' 권한을 가진 사용자는 자기가 만든 행만 본다(읽기·쓰기 동일 scope)", async () => {
      await manageAccounts.ensurePermission({ key: 'rows:own', name: '내 행만', rowScope: 'own' });
      await manageAccounts.grantPermissionToRole(viewerRoleId, 'rows:own');

      const mine = await call(base, 'GET', '/data/itrows', { session: viewer });
      expect(mine.status).toBe(200);
      expect(mine.body.total).toBe(1);
      expect(mine.body.items[0].title).toBe('viewer-row-1');

      // 남의 행 단건 접근도 scope 에 걸려 404 다(행 자체가 안 보임).
      const [adminRow] = await dataSource.query(`SELECT id FROM it_rows WHERE title = 'admin-row-1'`);
      const denied = await call(base, 'GET', `/data/itrows/${adminRow.id}`, { session: viewer });
      expect(denied.status).toBe(404);

      // row_scope 권한이 없는 admin 은 여전히 전 행을 본다(파리티 유지).
      const all = await call(base, 'GET', '/data/itrows', { session: admin });
      expect(all.body.total).toBe(3);
    });

    it('RowScopeContributor 레지스트리 — In() 같은 FindOperator scope 도 등록만으로 동작한다(L2 확장)', async () => {
      // 'pair' 기여자 — 두 사용자의 행을 함께 보는 팀 scope(L2 가 register 로 붙이는 시나리오).
      const contributors = app.get(RowScopeContributorRegistry, { strict: false });
      contributors.register('pair', () => ({ creator_id: In([adminUserId, viewerUserId]) }));
      await manageAccounts.ensurePermission({ key: 'rows:pair', name: '둘의 행', rowScope: 'pair' });

      const pairUser = await manageAccounts.ensureUser({
        loginId: 'pairuser',
        name: '팀 사용자',
        password: 'pair-pass-1234',
      });
      const pairRole = await manageAccounts.ensureRole('pair-role', null);
      await manageAccounts.assignRole(pairUser.id, pairRole.id);
      await manageAccounts.grantPermissionToRole(pairRole.id, 'rows:pair');

      const pair = await login(base, 'pairuser', 'pair-pass-1234');
      const rows = await call(base, 'GET', '/data/itrows', { session: pair });
      expect(rows.status).toBe(200);
      // pairuser 본인 행은 없지만 In(두 사용자) scope 로 세 행 전부가 보인다.
      expect(rows.body.total).toBe(3);
    });
  });
});
