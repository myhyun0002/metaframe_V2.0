import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { COMMON_CODE_CACHE, CommonCodeCache } from '../../../domain/port/out/common-code-cache';
import { TENANT_CONTEXT, TenantContext } from '../../../domain/port/out/tenant-context';
import { DEFAULT_DOMAIN_NAME } from '../tenant/static-tenant-context';
import {
  LIST_COMMON_CODES_USE_CASE,
  ListCommonCodesUseCase,
} from '../../../application/port/in/list-common-codes.use-case';
import {
  MANAGE_COMMON_CODES_USE_CASE,
  ManageCommonCodesUseCase,
} from '../../../application/port/in/manage-common-codes.use-case';
import { PlatformModule } from '../../platform.module';
import { buildPlatformDataSourceOptions } from './typeorm.options';

/**
 * 공통코드 영속·캐시 통합 테스트 — 실제 Postgres('_test' DB) + 실제 Redis 대상.
 * 검증: 그룹 CRUD 왕복(삭제 시 코드값 동반), 코드값 bulk(created/updated/deleted) 단일 반영·rank 정렬,
 *       Redis read-through 캐시 적중·쓰기 무효화, domain_id 태깅·테넌트 격리.
 * Redis 가 떠 있어야 한다(brew services start redis).
 */
describe('공통코드 통합 (TypeORM/Postgres + Redis)', () => {
  let app: TestingModule;
  let dataSource: DataSource;
  let list: ListCommonCodesUseCase;
  let manage: ManageCommonCodesUseCase;
  let cache: CommonCodeCache;
  let tenant: TenantContext;

  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        PlatformModule,
      ],
    }).compile();
    await app.init(); // Redis 캐시 어댑터들이 여기서 Redis 연결을 확인한다.
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    // synchronize(true) 가 부팅 때 보장된 기본 도메인 행을 지웠으므로, 해석된 id 그대로 복원한다.
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );
    list = app.get<ListCommonCodesUseCase>(LIST_COMMON_CODES_USE_CASE, { strict: false });
    manage = app.get<ManageCommonCodesUseCase>(MANAGE_COMMON_CODES_USE_CASE, { strict: false });
    cache = app.get<CommonCodeCache>(COMMON_CODE_CACHE, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM common_code_details');
    await dataSource.query('DELETE FROM common_codes');
    await dataSource.query('DELETE FROM domains WHERE name <> $1', [DEFAULT_DOMAIN_NAME]);
    await cache.invalidate();
  });

  it('그룹 생성 + 코드값 bulk → 그룹 상세가 rank 순으로 읽힌다', async () => {
    const group = await manage.createGroup({ name: 'ALIGNMENT', description: '셀 정렬' });
    expect(group.id).toBeTruthy();

    await manage.saveDetails(group.id, {
      created: [
        { name: 'right', description: '오른쪽', rank: 30 },
        { name: 'left', description: '왼쪽', rank: 10 },
        { name: 'center', description: '가운데', rank: 20 },
      ],
      updated: [],
      deleted: [],
    });

    const detail = await list.getGroup(group.id);
    expect(detail?.name).toBe('ALIGNMENT');
    // 입력 순서와 무관하게 rank 오름차순으로 정렬돼 온다.
    expect(detail?.details.map((d) => d.name)).toEqual(['left', 'center', 'right']);
  });

  it('그룹 그리드 페이지 — 이름 like 필터·name asc 정렬로 {items,total} 이 나온다', async () => {
    await manage.createGroup({ name: 'STATUS', description: '상태' });
    await manage.createGroup({ name: 'ALIGNMENT', description: '셀 정렬' });
    await manage.createGroup({ name: 'SEARCH_OPER', description: '연산자' });

    const page = await list.listGroupsPage({
      filters: [{ field: 'name', op: 'like', value: 's' }],
    });
    expect(page.total).toBe(2);
    expect(page.items.map((g) => g.name)).toEqual(['SEARCH_OPER', 'STATUS']);
  });

  it('코드값 bulk 의 updated/deleted 가 한 번에 반영된다', async () => {
    const group = await manage.createGroup({ name: 'BOOLEAN' });
    await manage.saveDetails(group.id, {
      created: [
        { name: 'true', description: '예', rank: 10 },
        { name: 'false', description: '아니오', rank: 20 },
        { name: 'maybe', description: '글쎄', rank: 30 },
      ],
      updated: [],
      deleted: [],
    });
    const before = (await list.getGroup(group.id))!.details;
    const maybe = before.find((d) => d.name === 'maybe')!;
    const yes = before.find((d) => d.name === 'true')!;

    await manage.saveDetails(group.id, {
      created: [],
      updated: [{ id: yes.id, patch: { description: '참' } }],
      deleted: [maybe.id],
    });

    const after = (await list.getGroup(group.id))!.details;
    expect(after.map((d) => [d.name, d.description])).toEqual([
      ['true', '참'],
      ['false', '아니오'],
    ]);
  });

  it('그룹 bulk — created/updated/deleted 가 한 번에 반영되고 삭제 그룹의 코드값도 지워진다', async () => {
    const keep = await manage.createGroup({ name: 'ALIGNMENT', description: '셀 정렬' });
    const drop = await manage.createGroup({ name: 'OBSOLETE' });
    await manage.saveDetails(drop.id, {
      created: [{ name: 'x', description: '폐기 코드값', rank: 10 }],
      updated: [],
      deleted: [],
    });

    await manage.saveGroups({
      created: [{ name: 'STATUS', description: '상태' }],
      updated: [{ id: keep.id, patch: { description: '정렬(수정)' } }],
      deleted: [drop.id],
    });

    expect((await list.listGroups()).map((g) => [g.name, g.description])).toEqual([
      ['ALIGNMENT', '정렬(수정)'],
      ['STATUS', '상태'],
    ]);
    // 삭제 그룹의 코드값까지 같은 트랜잭션에서 지워진다(고아 행 0).
    const [row] = await dataSource.query('SELECT count(*)::int AS total FROM common_code_details');
    expect(row.total).toBe(0);
  });

  it('그룹 삭제는 딸린 코드값도 함께 지운다(고아 행 0)', async () => {
    const group = await manage.createGroup({ name: 'ALIGNMENT' });
    await manage.saveDetails(group.id, {
      created: [{ name: 'left', description: '왼쪽', rank: 10 }],
      updated: [],
      deleted: [],
    });

    await manage.deleteGroup(group.id);

    expect(await list.getGroup(group.id)).toBeNull();
    const [row] = await dataSource.query('SELECT count(*)::int AS total FROM common_code_details');
    expect(row.total).toBe(0);
  });

  it('Redis read-through — 그룹 상세 조회가 캐시를 채우고, 쓰기가 무효화해 즉시 반영된다', async () => {
    const group = await manage.createGroup({ name: 'ALIGNMENT' });
    await manage.saveDetails(group.id, {
      created: [{ name: 'left', description: '왼쪽', rank: 10 }],
      updated: [],
      deleted: [],
    });

    // 첫 조회 → 그룹명 키 캐시에 채워진다(read-through).
    await list.getGroup(group.id);
    expect(await cache.getGroup('ALIGNMENT')).not.toBeNull();

    // 코드값 추가(쓰기) → 캐시 무효화.
    await manage.saveDetails(group.id, {
      created: [{ name: 'center', description: '가운데', rank: 20 }],
      updated: [],
      deleted: [],
    });
    expect(await cache.getGroup('ALIGNMENT')).toBeNull();

    // 다음 조회는 최신 코드값으로 다시 조립된다.
    expect((await list.getGroup(group.id))?.details.map((d) => d.name)).toEqual(['left', 'center']);
  });

  it('쓰기 시 domain_id 가 기본 도메인으로 채워지고, 다른 도메인 그룹은 조회에 안 보인다', async () => {
    const group = await manage.createGroup({ name: 'ALIGNMENT' });
    await manage.saveDetails(group.id, {
      created: [{ name: 'left', description: '왼쪽', rank: 10 }],
      updated: [],
      deleted: [],
    });

    // 두 테이블 모두 행이 기본 도메인 id 로 태그됐는지 직접 센다.
    const domainId = tenant.domainId();
    for (const table of ['common_codes', 'common_code_details']) {
      const [row] = await dataSource.query(
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE domain_id = $1)::int AS tagged FROM ${table}`,
        [domainId],
      );
      expect(row.total).toBeGreaterThan(0);
      expect(row.tagged).toBe(row.total);
    }

    // 둘째 도메인 그룹을 직접 시드 — 기본 도메인 목록에 안 섞인다(테넌트 격리).
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES (9999, 'other', now(), now())`,
    );
    await dataSource.query(
      `INSERT INTO common_codes (id, domain_id, name, created_at, updated_at)
       VALUES ('33333333-3333-3333-3333-333333333333', 9999, 'THEIRS', now(), now())`,
    );
    expect((await list.listGroups()).map((g) => g.name)).toEqual(['ALIGNMENT']);
  });
});
