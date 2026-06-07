import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../../../../shared/persistence/data-source-options';
import { ApiCredentialOrmEntity } from './api-credential.orm-entity';
import { TypeOrmCredentialStore } from './typeorm-credential-store';

/**
 * CredentialStore 통합 테스트 — 실제 Postgres 대상.
 * 사용자가 INSERT 하는 흐름을 모사한다: 평문 값을 행에 넣고 store.get 이 그대로 돌려주는지 검증.
 */
describe('CredentialStore (TypeORM/Postgres)', () => {
  let dataSource: DataSource;
  let store: TypeOrmCredentialStore;

  beforeAll(async () => {
    dataSource = new DataSource(buildDataSourceOptions([ApiCredentialOrmEntity]));
    await dataSource.initialize();
    await dataSource.synchronize(true);
    store = new TypeOrmCredentialStore(dataSource.getRepository(ApiCredentialOrmEntity));
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
  });

  beforeEach(async () => {
    await dataSource.getRepository(ApiCredentialOrmEntity).clear();
  });

  const seed = async (
    provider: string,
    name: string,
    value: string,
    opts: { active?: boolean; meta?: Record<string, unknown> } = {},
  ): Promise<void> => {
    await dataSource.getRepository(ApiCredentialOrmEntity).save({
      provider,
      name,
      value,
      meta: opts.meta ?? null,
      active: opts.active ?? true,
    });
  };

  it('저장한 키 값을 그대로 돌려준다', async () => {
    await seed('naver_searchad', 'secret_key', 'PLAIN-SECRET-123', {
      meta: { customerId: '123456' },
    });

    const found = await store.get('naver_searchad', 'secret_key');
    expect(found).not.toBeNull();
    expect(found!.value).toBe('PLAIN-SECRET-123');
    expect(found!.meta).toEqual({ customerId: '123456' });
  });

  it('save 시 감사 타임스탬프가 채워진다 (BaseOrmEntity)', async () => {
    await seed('claude', 'api_key', 'sk-xxx');

    const row = await dataSource
      .getRepository(ApiCredentialOrmEntity)
      .findOneByOrFail({ provider: 'claude', name: 'api_key' });
    expect(row.createdAt).toBeInstanceOf(Date);
    expect(row.updatedAt).toBeInstanceOf(Date);
  });

  it('id 를 생략한 수동 INSERT 흐름에서 DB default 가 uuid id 를 채운다', async () => {
    await seed('naver_searchad', 'access_license', 'v');

    const row = await dataSource
      .getRepository(ApiCredentialOrmEntity)
      .findOneByOrFail({ provider: 'naver_searchad', name: 'access_license' });
    expect(row.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('없는 키는 null', async () => {
    expect(await store.get('naver_searchad', 'absent')).toBeNull();
  });

  it('active=false 키는 조회되지 않는다', async () => {
    await seed('naver_datalab', 'client_secret', 'v', { active: false });
    expect(await store.get('naver_datalab', 'client_secret')).toBeNull();
  });
});
