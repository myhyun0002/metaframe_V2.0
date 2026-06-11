import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RequestTenantContext } from '../../shared/tenant/request-tenant-context';
import { TENANT_CONTEXT } from '../../shared/tenant/tenant-context';
import {
  LIST_MENUS_USE_CASE,
  ListMenusUseCase,
} from '../application/port/in/list-menus.use-case';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../application/port/in/manage-platform.use-case';
import { buildPlatformDataSourceOptions } from './out/persistence/typeorm.options';
import { DEFAULT_DOMAIN_NAME } from './out/tenant/static-tenant-context';
import { PlatformModule } from './platform.module';

/**
 * S1 스파이크 — 요청 테넌트 실해석(RequestTenantContext)이 platform 리포지토리 스코프를 실제로 가르는지 실측.
 * 핵심: run(domainId) 안에서 도는 동일 use case 가 그 테넌트 데이터만 보고, 바인딩 밖은 폴백(기본 도메인)으로
 *       해석된다 — 호출측(리포지토리) 코드는 그대로인데 ALS 바인딩만으로 스코프가 따라온다(파리티의 토대).
 */
describe('S1 요청 테넌트 실해석 — RequestTenantContext.run 이 데이터 스코프를 가른다', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let tenant: RequestTenantContext;
  let managePlatform: ManagePlatformUseCase;
  let listMenus: ListMenusUseCase;
  let domainA: number; // 기본 도메인(폴백)
  let domainB: number; // 두 번째 테넌트

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        PlatformModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<RequestTenantContext>(TENANT_CONTEXT, { strict: false });
    managePlatform = app.get<ManagePlatformUseCase>(MANAGE_PLATFORM_USE_CASE, { strict: false });
    listMenus = app.get<ListMenusUseCase>(LIST_MENUS_USE_CASE, { strict: false });

    // 기본 도메인(A) 한 행 — 정적 폴백이 부팅 때 보장하지만 synchronize(true) 로 비웠으니 다시 채운다.
    domainA = tenant.domainId();
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [domainA, DEFAULT_DOMAIN_NAME],
    );
    // 두 번째 테넌트(B) — 명시 id(A+1) 로 넣는다(시퀀스 충돌 회피·격리만 보면 되므로 값은 무관).
    domainB = domainA + 1;
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [domainB, 'tenant-b'],
    );
  });

  afterAll(async () => {
    await app?.close();
  });

  it('run(A)·run(B) 에서 만든 메뉴는 각 테넌트에만 보이고 서로 격리된다(저장소 직행·캐시 미사용)', async () => {
    // 각 테넌트 컨텍스트 안에서 메뉴를 만든다 — 같은 use case·같은 리포지토리, 바인딩만 다르다.
    await tenant.run(domainA, () =>
      managePlatform.createMenu({ name: 'mt-a-only', path: '/mt-a', menuType: 'MENU' }),
    );
    await tenant.run(domainB, () =>
      managePlatform.createMenu({ name: 'mt-b-only', path: '/mt-b', menuType: 'MENU' }),
    );

    // includeHidden=true 는 캐시를 거치지 않고 저장소에서 바로 조립한다 — 리포지토리 테넌트 스코프를 직접 본다.
    const aNames = (await tenant.run(domainA, () => listMenus.execute(true))).map((n) => n.name);
    expect(aNames).toContain('mt-a-only');
    expect(aNames).not.toContain('mt-b-only');

    const bNames = (await tenant.run(domainB, () => listMenus.execute(true))).map((n) => n.name);
    expect(bNames).toContain('mt-b-only');
    expect(bNames).not.toContain('mt-a-only');
  });

  it('run 바인딩이 없으면 폴백(기본 도메인 A)으로 해석한다 — 미도입·익명 파리티', async () => {
    expect(tenant.domainId()).toBe(domainA);
    const names = (await listMenus.execute(true)).map((n) => n.name);
    expect(names).toContain('mt-a-only');
    expect(names).not.toContain('mt-b-only');
  });
});
