import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TENANT_CONTEXT, TenantContext } from '../../shared/tenant/tenant-context';
import {
  GET_SCREEN_META_USE_CASE,
  GetScreenMetaUseCase,
} from '../application/port/in/get-screen-meta.use-case';
import { ColumnSpec, MenuSpec, seedScreen } from '../platform-seed';
import { DEFAULT_DOMAIN_NAME } from './out/tenant/static-tenant-context';
import { PlatformModule } from './platform.module';
import { buildPlatformDataSourceOptions } from './out/persistence/typeorm.options';

/**
 * 컬럼 라벨 term 키 분리 통합 테스트 — 같은 컬럼명('name')을 공유하는 화면들의 헤더 라벨이 안 섞임을 못박는다(I-59).
 * 헤더 라벨은 컬럼의 유효 term 키(없으면 관례 키 label.{name})로 terminologies 에서 해석되므로, term 미지정
 * 화면들은 같은 키 label.name 으로 전역 충돌해 마지막 시드가 앞을 덮는다. 명시 term 키로 가르면 안 섞인다.
 */
describe('컬럼 라벨 term 키 분리 (I-59)', () => {
  let app: TestingModule;
  let dataSource: DataSource;
  let getScreen: GetScreenMetaUseCase;

  const menu = (name: string): MenuSpec => ({
    name,
    label: name,
    path: `/${name}`,
    menuType: 'SCREEN',
    template: 'grid',
    visible: true,
  });
  const nameCol = (term: string | undefined, label: string): ColumnSpec => ({
    name: 'name',
    ...(term ? { term } : {}),
    label,
    colType: 'string',
    gridRank: 1,
    gridAlign: 'left',
  });

  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        PlatformModule,
      ],
    }).compile();
    await app.init(); // onModuleInit 이 TenantContext·Redis 캐시를 초기화한다.
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    // synchronize(true) 가 부팅 때 보장된 기본 도메인 행을 지웠으므로, 해석된 id 그대로 복원한다.
    const tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );
    getScreen = app.get<GetScreenMetaUseCase>(GET_SCREEN_META_USE_CASE, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('명시 term 키가 다르면 같은 컬럼명이라도 라벨이 안 섞인다(분리=해결)', async () => {
    await seedScreen(app, menu('sep-account'), [nameCol('label.accountName', '이름')], []);
    await seedScreen(app, menu('sep-domain'), [nameCol('label.domainName', '도메인')], []);
    await seedScreen(app, menu('sep-role'), [nameCol('label.roleName', '역할')], []);

    const account = await getScreen.execute('/sep-account');
    const domain = await getScreen.execute('/sep-domain');
    const role = await getScreen.execute('/sep-role');
    expect(account?.columns[0].label).toBe('이름');
    expect(domain?.columns[0].label).toBe('도메인');
    expect(role?.columns[0].label).toBe('역할');
  });

  it('term 미지정이면 같은 컬럼명이 관례 키 label.name 으로 전역 충돌한다(버그 재현=분리 필요 근거)', async () => {
    await seedScreen(app, menu('clash-a'), [nameCol(undefined, '에이')], []);
    await seedScreen(app, menu('clash-b'), [nameCol(undefined, '비')], []);

    const a = await getScreen.execute('/clash-a');
    const b = await getScreen.execute('/clash-b');
    // 둘 다 label.name 으로 해석되므로 마지막 시드('비')가 앞('에이')을 덮어 둘이 같아진다(충돌).
    expect(a?.columns[0].label).toBe('비');
    expect(b?.columns[0].label).toBe('비');
  });
});
