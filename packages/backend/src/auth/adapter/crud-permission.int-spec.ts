import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { call, HttpSession, listen, login } from '../../../test/auth-http';
import { CrudPermissionProvisionerRegistry } from '../../shared/auth/crud-permission-provisioner';
import { TENANT_CONTEXT, TenantContext } from '../../shared/tenant/tenant-context';
import { buildPlatformDataSourceOptions } from '../../platform/adapter/out/persistence/typeorm.options';
import { DEFAULT_DOMAIN_NAME } from '../../platform/adapter/out/tenant/static-tenant-context';
import { PlatformModule } from '../../platform/adapter/platform.module';
import {
  APPLY_ENTITY_DDL_USE_CASE,
  ApplyEntityDdlUseCase,
} from '../../platform/dynamic-entity/application/port/in/apply-entity-ddl.use-case';
import {
  MANAGE_ENTITY_DEFS_USE_CASE,
  ManageEntityDefsUseCase,
} from '../../platform/dynamic-entity/application/port/in/manage-entity-defs.use-case';
import { EntityDefOrmEntity } from '../../platform/dynamic-entity/adapter/out/persistence/entity-def.orm-entity';
import { DynamicEntityModule } from '../../platform/dynamic-entity/adapter/dynamic-entity.module';
import { crudPermissionKey, crudPermissionKeys } from '../domain/model/crud-permission';
import { AUTHORIZATION, Authorization } from '../application/port/in/authorization.use-case';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from '../application/port/in/manage-auth-accounts.use-case';
import { AuthModule } from './auth.module';

/**
 * CRUD 권한 가드 — /data 동작을 동작별 권한으로 게이트하되 *정의된 엔티티만*(opt-in) 막음을 실측(HTTP).
 * 핵심: 미정의 엔티티는 무가드(파리티)·정의된 엔티티는 권한 없는 역할 403·동작별(read 부여해도 create 403)·
 *       super 플래그는 CRUD 권한 없이 통과(단락)·엔티티 등록 시 4종 자동 시드(멱등)·역할 권한 조회.
 */
describe('CRUD 권한 가드 — opt-in 동작 게이트·동작별·플래그 단락·자동 시드', () => {
  let app: INestApplication;
  let base: string;
  let dataSource: DataSource;
  let tenant: TenantContext;
  let accounts: ManageAuthAccountsUseCase;
  let authorization: Authorization;
  let applyDdl: ApplyEntityDdlUseCase;
  let manageEntityDefs: ManageEntityDefsUseCase;
  let provisionerRegistry: CrudPermissionProvisionerRegistry;
  let viewerSession: HttpSession; // 권한 없는 일반 역할
  let readerSession: HttpSession; // it_crud:read 만
  let superSession: HttpSession; // isSuper(전 권한 단락)
  let adminSession: HttpSession; // roles:read 보유(역할 권한 조회용)
  let readerRoleId: string;
  const PW = 'crud-pass-1234';

  /** 빌더 use case 로 엔티티+컬럼을 만들고 DDL 적용 — saveEntities 가 CRUD 권한 4종을 자동 시드한다. 엔티티 id 반환. */
  async function seedEntity(name: string): Promise<string> {
    await manageEntityDefs.saveEntities({
      created: [
        { name, tableName: name, description: null, resourceUrl: `/data/${name}`, saveUrl: `/data/${name}/bulk`, idField: 'id', idType: 'uuid' },
      ],
      updated: [],
      deleted: [],
    });
    const def = await dataSource
      .getRepository(EntityDefOrmEntity)
      .findOneByOrFail({ name, domainId: tenant.domainId() });
    await manageEntityDefs.saveColumns(def.id, {
      created: [
        { name: 'title', description: null, colType: 'string', colSize: null, nullable: false, pk: false, rank: 1, uniqRank: 1, term: null },
      ],
      updated: [],
      deleted: [],
    });
    const result = await applyDdl.apply(def.id, false);
    expect(result?.applied).toBe(true);
    return def.id;
  }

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
    tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    accounts = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE, { strict: false });
    authorization = app.get<Authorization>(AUTHORIZATION, { strict: false });
    applyDdl = app.get<ApplyEntityDdlUseCase>(APPLY_ENTITY_DDL_USE_CASE, { strict: false });
    manageEntityDefs = app.get<ManageEntityDefsUseCase>(MANAGE_ENTITY_DEFS_USE_CASE, { strict: false });
    provisionerRegistry = app.get(CrudPermissionProvisionerRegistry, { strict: false });

    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );

    // 정의된 엔티티(자동 시드로 it_crud:read/create/update/delete 생성) + 무가드 비교용 엔티티.
    await seedEntity('it_crud');
    await seedEntity('it_open');

    // 역할/계정 — viewer(권한 0)·reader(it_crud:read)·super·admin.
    const viewerRole = await accounts.ensureRole('viewer', null);
    const viewer = await accounts.ensureUser({ loginId: 'viewer', name: '뷰어', password: PW });
    await accounts.assignRole(viewer.id, viewerRole.id);

    const readerRole = await accounts.ensureRole('reader', null);
    readerRoleId = readerRole.id;
    await accounts.grantPermissionToRole(readerRole.id, crudPermissionKey('it_crud', 'read'));
    const reader = await accounts.ensureUser({ loginId: 'reader', name: '리더', password: PW });
    await accounts.assignRole(reader.id, readerRole.id);

    await accounts.ensureUser({ loginId: 'super', name: '슈퍼', password: PW, isSuper: true });
    // admin1 — 역할 권한 조회(GET /admin/roles/:id/permissions)는 roles:read 게이트라 그 키를 가진 역할을 준다.
    const rolesReader = await accounts.ensureRole('roles-reader', 'roles:read 보유');
    await accounts.grantPermissionToRole(rolesReader.id, crudPermissionKey('roles', 'read'));
    const admin1 = await accounts.ensureUser({ loginId: 'admin1', name: '운영자', password: PW, isAdmin: true });
    await accounts.assignRole(admin1.id, rolesReader.id);

    base = await listen(app);
    viewerSession = await login(base, 'viewer', PW);
    readerSession = await login(base, 'reader', PW);
    superSession = await login(base, 'super', PW);
    adminSession = await login(base, 'admin1', PW);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('자동 시드 — 엔티티 등록 시 CRUD 권한 4종이 생기고 재등록해도 늘지 않는다(멱등)', async () => {
    const keys = crudPermissionKeys('it_crud');
    const [{ n }] = await dataSource.query(
      `SELECT count(*)::int AS n FROM permissions WHERE domain_id = $1 AND key = ANY($2)`,
      [tenant.domainId(), keys],
    );
    expect(n).toBe(4);

    // 재시드(같은 엔티티 이름) — ensurePermission 멱등이라 행이 늘지 않는다.
    await provisionerRegistry.provisionForEntity('it_crud');
    const [{ n: after }] = await dataSource.query(
      `SELECT count(*)::int AS n FROM permissions WHERE domain_id = $1 AND key = ANY($2)`,
      [tenant.domainId(), keys],
    );
    expect(after).toBe(4);
  });

  it('provisionForBase — 임의 화면 베이스의 CRUD 4키를 명시 선언(멱등)한다', async () => {
    const keys = crudPermissionKeys('sysscreen');
    const [{ n: before }] = await dataSource.query(
      `SELECT count(*)::int AS n FROM permissions WHERE domain_id = $1 AND key = ANY($2)`,
      [tenant.domainId(), keys],
    );
    expect(before).toBe(0);

    await provisionerRegistry.provisionForBase('sysscreen');
    await provisionerRegistry.provisionForBase('sysscreen'); // 멱등 — 두 번 불러도 늘지 않는다.
    const [{ n: after }] = await dataSource.query(
      `SELECT count(*)::int AS n FROM permissions WHERE domain_id = $1 AND key = ANY($2)`,
      [tenant.domainId(), keys],
    );
    expect(after).toBe(4);
  });

  it('opt-in 파리티 — 권한 미정의 엔티티는 무가드(권한 0 일반 역할도 GET 200)', async () => {
    // it_open 의 자동 시드 권한을 지워 "미시드/레거시" 상태를 만든다 → 정의 키 0 → 무가드.
    await dataSource.query(`DELETE FROM permissions WHERE domain_id = $1 AND key = ANY($2)`, [
      tenant.domainId(),
      crudPermissionKeys('it_open'),
    ]);
    await authorization.invalidateGrants(); // 정의 키 캐시 무효화
    const res = await call(base, 'GET', '/data/it_open', { session: viewerSession });
    expect(res.status).toBe(200);
  });

  it('정의된 엔티티 — 권한 없는 일반 역할은 GET 403', async () => {
    const res = await call(base, 'GET', '/data/it_crud', { session: viewerSession });
    expect(res.status).toBe(403);
  });

  it('동작별 — read 부여 시 GET 200, create 미부여 시 POST bulk(created) 403', async () => {
    expect((await call(base, 'GET', '/data/it_crud', { session: readerSession })).status).toBe(200);
    const denied = await call(base, 'POST', '/data/it_crud/bulk', {
      session: readerSession,
      body: { created: [{ title: '새 행' }] },
    });
    expect(denied.status).toBe(403);
  });

  it('플래그 단락 — super 는 CRUD 권한 없이 GET·POST 200', async () => {
    expect((await call(base, 'GET', '/data/it_crud', { session: superSession })).status).toBe(200);
    const created = await call(base, 'POST', '/data/it_crud/bulk', {
      session: superSession,
      body: { created: [{ title: 'super 행' }] },
    });
    expect(created.status).toBe(201);
  });

  it('GET /admin/roles/:id/permissions — 역할의 보유 권한 키 목록을 돌려준다', async () => {
    const res = await call(base, 'GET', `/admin/roles/${readerRoleId}/permissions`, { session: adminSession });
    expect(res.status).toBe(200);
    expect(res.body).toContain(crudPermissionKey('it_crud', 'read'));
  });
});
