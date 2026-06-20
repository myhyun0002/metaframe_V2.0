import { randomUUID } from 'crypto';
import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MenuCache, MENU_CACHE } from '../../../../domain/port/out/menu-cache';
import { TENANT_CONTEXT, TenantContext } from '../../../../../shared/tenant/tenant-context';
import { DEFAULT_DOMAIN_NAME } from '../../../../adapter/out/tenant/static-tenant-context';
import { buildPlatformDataSourceOptions } from '../../../../adapter/out/persistence/typeorm.options';
import {
  GET_SCREEN_META_USE_CASE,
  GetScreenMetaUseCase,
} from '../../../../application/port/in/get-screen-meta.use-case';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../../../../application/port/in/manage-platform.use-case';
import {
  APPLY_ENTITY_DDL_USE_CASE,
  ApplyEntityDdlUseCase,
} from '../../../application/port/in/apply-entity-ddl.use-case';
import {
  GENERIC_DATA_USE_CASE,
  GenericDataUseCase,
} from '../../../application/port/in/generic-data.use-case';
import {
  MANAGE_ENTITY_DEFS_USE_CASE,
  ManageEntityDefsUseCase,
} from '../../../application/port/in/manage-entity-defs.use-case';
import {
  SYNC_ENTITY_SCREEN_USE_CASE,
  SyncEntityScreenUseCase,
} from '../../../application/port/in/sync-entity-screen.use-case';
import {
  REGISTER_ENTITY_USE_CASE,
  RegisterEntityUseCase,
} from '../../../application/port/in/register-entity.use-case';
import {
  DYNAMIC_ENTITY_STORE,
  DynamicEntityStore,
  DynamicJoinSpec,
} from '../../../domain/port/out/dynamic-entity-store';
import { DynamicEntityModule } from '../../dynamic-entity.module';
import { EntityColumnDefOrmEntity } from '../persistence/entity-column-def.orm-entity';
import { EntityDefOrmEntity } from '../persistence/entity-def.orm-entity';

/** 테스트용 동적 테이블들 — 매 실행 전 깨끗이 지운다(동적 테이블은 synchronize 가 안 만지므로 수동). */
const IT_TABLES = ['it_widgets', 'it_counters', 'it_strict', 'it_refs', 'it_cust', 'it_orders', 'it_tags', 'it_baskets', 'it_djl', 'it_djr', 'it_opts', 'it_catsrc', 'it_docs'];

/**
 * 동적 엔티티 엔진 통합 테스트 — 실제 Postgres('_test' DB)+Redis 위에서 엔진의 사활 경로 전부.
 * 검증: 표준 컬럼 자동 부착·DDL 게이트(가산/파괴/rename/멱등)·제네릭 CRUD(테넌트·감사 서버 권위)·
 *       grid 화이트리스트·bulk 트랜잭션 롤백·정적 테이블 불가침·편입(terminologies) DDL 0+캐시 플래그·
 *       terminologies surrogate id 안정성·buildMetadatas(private API) 버전업 감지.
 */
describe('dynamic-entity 통합 (전용 DataSource + EntitySchema 동적 등록)', () => {
  let app: TestingModule;
  let dataSource: DataSource;
  let tenant: TenantContext;
  let register: RegisterEntityUseCase;
  let applyDdl: ApplyEntityDdlUseCase;
  let data: GenericDataUseCase;
  let defs: ManageEntityDefsUseCase;
  let sync: SyncEntityScreenUseCase;
  let store: DynamicEntityStore;
  let manage: ManagePlatformUseCase;
  let getScreen: GetScreenMetaUseCase;
  let menuCache: MenuCache;

  /** 엔티티 메타(머리+컬럼)를 메인 DataSource 에 직접 시드한다 — 관리 화면 쓰기(S3) 전의 진입 경로. */
  async function seedEntity(input: {
    name: string;
    tableName: string;
    idType?: 'uuid' | 'bigint';
    clearFlag?: boolean;
    columns: Array<{
      name: string;
      colType: string;
      colSize?: number;
      nullable?: boolean;
      uniqRank?: number;
      refEntity?: string;
      refValueField?: string;
      refDisplayField?: string;
    }>;
  }): Promise<string> {
    const domainId = tenant.domainId();
    const id = randomUUID();
    await dataSource.getRepository(EntityDefOrmEntity).save({
      id,
      domainId,
      name: input.name,
      tableName: input.tableName,
      description: null,
      resourceUrl: `/data/${input.name}`,
      saveUrl: `/data/${input.name}/bulk`,
      idField: 'id',
      idType: input.idType ?? 'uuid',
      extEntity: null,
      clearPlatformCacheOnSave: input.clearFlag ?? false,
      creatorId: null,
      updaterId: null,
    });
    await dataSource.getRepository(EntityColumnDefOrmEntity).save(
      input.columns.map((column, index) => ({
        id: randomUUID(),
        domainId,
        entityId: id,
        name: column.name,
        description: null,
        colType: column.colType,
        colSize: column.colSize ?? null,
        nullable: column.nullable ?? true,
        pk: false,
        rank: index + 1,
        uniqRank: column.uniqRank ?? null,
        term: null,
        refEntity: column.refEntity ?? null,
        refValueField: column.refValueField ?? null,
        refDisplayField: column.refDisplayField ?? null,
        creatorId: null,
        updaterId: null,
      })),
    );
    return id;
  }

  /** 실 테이블 컬럼 이름 목록(psql \d 동치) — 표준 컬럼 부착·진화 검증용. */
  async function tableColumns(table: string): Promise<string[]> {
    const rows: { column_name: string }[] = await dataSource.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`,
      [table],
    );
    return rows.map((row) => row.column_name);
  }

  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        DynamicEntityModule,
      ],
    }).compile();
    await app.init();
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    // synchronize(true) 가 부팅 때 보장된 기본 도메인 행을 지웠으므로, 해석된 id 그대로 복원한다.
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );
    // 동적 테이블은 synchronize 대상이 아니라 직접 정리한다(이전 실행 잔재 제거).
    for (const table of IT_TABLES) {
      await dataSource.query(`DROP TABLE IF EXISTS ${table} CASCADE`);
    }
    register = app.get<RegisterEntityUseCase>(REGISTER_ENTITY_USE_CASE, { strict: false });
    applyDdl = app.get<ApplyEntityDdlUseCase>(APPLY_ENTITY_DDL_USE_CASE, { strict: false });
    data = app.get<GenericDataUseCase>(GENERIC_DATA_USE_CASE, { strict: false });
    defs = app.get<ManageEntityDefsUseCase>(MANAGE_ENTITY_DEFS_USE_CASE, { strict: false });
    sync = app.get<SyncEntityScreenUseCase>(SYNC_ENTITY_SCREEN_USE_CASE, { strict: false });
    store = app.get<DynamicEntityStore>(DYNAMIC_ENTITY_STORE, { strict: false });
    manage = app.get<ManagePlatformUseCase>(MANAGE_PLATFORM_USE_CASE, { strict: false });
    getScreen = app.get<GetScreenMetaUseCase>(GET_SCREEN_META_USE_CASE, { strict: false });
    menuCache = app.get<MenuCache>(MENU_CACHE, { strict: false });
    await menuCache.invalidate();
  });

  afterAll(async () => {
    await app?.close();
  });

  // ── 생성·표준 컬럼·멱등 ────────────────────────────────────────────────────────────────

  let widgetsId: string;

  it('TypeORM private API buildMetadatas 가 존재한다(버전업 감지 — 사라지면 여기서 끊긴다)', () => {
    expect(typeof (DataSource.prototype as unknown as Record<string, unknown>).buildMetadatas).toBe(
      'function',
    );
  });

  it('apply(CREATE) — 테이블이 생기고 표준 기본 컬럼 6종이 자동 부착된다', async () => {
    widgetsId = await seedEntity({
      name: 'it_widgets',
      tableName: 'it_widgets',
      columns: [
        { name: 'title', colType: 'string', uniqRank: 1 },
        { name: 'price', colType: 'number' },
        { name: 'due', colType: 'datetime' },
      ],
    });
    const result = await applyDdl.apply(widgetsId, false);
    expect(result?.applied).toBe(true);
    expect(result?.destructive).toBe(false);

    const columns = await tableColumns('it_widgets');
    for (const standard of ['id', 'domain_id', 'created_at', 'updated_at', 'creator_id', 'updater_id']) {
      expect(columns).toContain(standard);
    }
    expect(columns).toEqual(expect.arrayContaining(['title', 'price', 'due']));

    // 타입 표본 — id=uuid·domain_id=bigint·due=timestamptz(UTC).
    const types: { column_name: string; data_type: string }[] = await dataSource.query(
      `SELECT column_name, data_type FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'it_widgets'`,
    );
    const typeOf = (name: string) => types.find((t) => t.column_name === name)?.data_type;
    expect(typeOf('id')).toBe('uuid');
    expect(typeOf('domain_id')).toBe('bigint');
    expect(typeOf('due')).toBe('timestamp with time zone');
  });

  it('재적용 멱등 — 같은 메타로 다시 apply 하면 계획 0(인덱스 미러링 포함 무변경)', async () => {
    const result = await applyDdl.apply(widgetsId, false);
    expect(result?.plan).toEqual([]);
    expect(result?.applied).toBe(false);
    expect(result?.guidance).toContain('적용할 변경이 없어요');
  });

  it('정적 테이블 불가침 — 전용 DataSource 계획에 정적 테이블 문장이 0', async () => {
    const plan = await store.planDdl();
    for (const staticTable of ['menus', 'terminologies', 'common_codes', 'api_credential']) {
      expect(plan.some((sql) => sql.includes(`"${staticTable}"`))).toBe(false);
    }
  });

  // ── 제네릭 CRUD·테넌트·감사 ──────────────────────────────────────────────────────────

  let rowId: string;

  it('bulk 생성 — 표준 컬럼은 서버 권위(클라가 보낸 domain_id·creator_id 는 덮인다)', async () => {
    const saved = await data.saveBulk('it_widgets', {
      created: [
        { title: '의자', price: '1000', domain_id: 999, creator_id: 'fake' },
        { title: '책상', price: '3000' },
      ],
    });
    expect(saved).toBe(true);

    // DB 실측 — 두 행 모두 현재 테넌트로 태깅·감사 컬럼 null·id uuid 채움.
    const rows: { id: string; domain_id: string; creator_id: string | null }[] =
      await dataSource.query(`SELECT id, domain_id, creator_id FROM it_widgets ORDER BY title`);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(Number(row.domain_id)).toBe(tenant.domainId());
      expect(row.creator_id).toBeNull();
      expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it('grid — {items,total}·메타 파생 검색(like·_gte)·정렬·응답에서 테넌트·감사 컬럼 제거', async () => {
    const all = await data.getPage('it_widgets', {});
    expect(all?.total).toBe(2);
    // 응답 행: 표준 식별·시각은 남고 테넌트·감사는 빠진다. number 는 숫자로 읽힌다.
    const first = all!.items[0];
    expect(first.id).toBeTruthy();
    expect(first.created_at).toBeTruthy();
    expect(first).not.toHaveProperty('domain_id');
    expect(first).not.toHaveProperty('creator_id');
    expect(typeof first.price).toBe('number');

    const filtered = await data.getPage('it_widgets', { title: '의자', price_gte: '500' });
    expect(filtered?.total).toBe(1);
    expect(filtered?.items[0].title).toBe('의자');
    rowId = filtered!.items[0].id as string;

    // 화이트리스트 밖 키는 무시된다(거르지 않음) — domain_id 로는 못 거른다.
    const ignored = await data.getPage('it_widgets', { domain_id: '999' });
    expect(ignored?.total).toBe(2);

    const sorted = await data.getPage('it_widgets', { sort: 'price', dir: 'desc' });
    expect(sorted?.items.map((row) => row.title)).toEqual(['책상', '의자']);
  });

  it('단건 조회/수정/삭제 — colType 역직렬화·updated_at 자동 갱신', async () => {
    const one = await data.getOne('it_widgets', rowId);
    expect(one?.title).toBe('의자');

    const updated = await data.update('it_widgets', rowId, { price: '1500', updater_id: 'fake' });
    expect(updated?.price).toBe(1500);

    const [audit] = await dataSource.query(
      `SELECT updater_id, updated_at > created_at AS touched FROM it_widgets WHERE id = $1`,
      [rowId],
    );
    expect(audit.updater_id).toBeNull(); // 클라 값 무시(서버 권위 — 인증 전 null).
    expect(audit.touched).toBe(true);

    expect(await data.remove('it_widgets', rowId)).toBe(true);
    expect(await data.getOne('it_widgets', rowId)).toBeNull();
  });

  it('테넌트 자동 필터 — 다른 테넌트 행은 grid 에 안 보인다', async () => {
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES (9999, 'other', now(), now())
       ON CONFLICT DO NOTHING`,
    );
    await dataSource.query(
      `INSERT INTO it_widgets (id, domain_id, title, created_at, updated_at)
       VALUES ($1, 9999, '남의것', now(), now())`,
      [randomUUID()],
    );
    const page = await data.getPage('it_widgets', {});
    expect(page?.items.map((row) => row.title)).not.toContain('남의것');
  });

  it('미등록 엔티티 — null(=404)·예약 이름 메타는 등록 거부(§7.6)', async () => {
    expect(await data.getPage('no_such_entity', {})).toBeNull();

    const badId = await seedEntity({
      name: 'it_bad',
      tableName: 'it_bad',
      columns: [{ name: 'domain_id', colType: 'string' }],
    });
    await expect(register.registerById(badId)).rejects.toThrow(BadRequestException);
    await expect(applyDdl.apply(badId, false)).rejects.toThrow(/예약 컬럼/);
  });

  // ── DDL 진화·파괴 게이트 ────────────────────────────────────────────────────────────

  it('진화(ADD COLUMN) — 가산적이라 즉시 실행되고 기존 데이터가 보존된다', async () => {
    await data.saveBulk('it_widgets', { created: [{ title: '보존행', price: '10' }] });
    await dataSource.getRepository(EntityColumnDefOrmEntity).save({
      id: randomUUID(),
      domainId: tenant.domainId(),
      entityId: widgetsId,
      name: 'memo',
      description: null,
      colType: 'text',
      colSize: null,
      nullable: true,
      pk: false,
      rank: 9,
      uniqRank: null,
      term: null,
      creatorId: null,
      updaterId: null,
    });

    const result = await applyDdl.apply(widgetsId, false);
    expect(result?.applied).toBe(true);
    expect(result?.plan.some((sql) => /ADD "memo"/.test(sql))).toBe(true);

    expect(await tableColumns('it_widgets')).toContain('memo');
    const page = await data.getPage('it_widgets', { title: '보존행' });
    expect(page?.total).toBe(1); // ALTER 가 데이터를 보존했다.
    expect(page?.items[0].memo).toBeNull();
  });

  it('NOT NULL 컬럼 추가(기존 행 있음) — raw 500 대신 안내 4xx·테이블은 그대로(트랜잭션 롤백)', async () => {
    await dataSource.getRepository(EntityColumnDefOrmEntity).save({
      id: randomUUID(),
      domainId: tenant.domainId(),
      entityId: widgetsId,
      name: 'strict',
      description: null,
      colType: 'string',
      colSize: null,
      nullable: false, // 기존 행이 있는 테이블에 NOT NULL 추가 → PG 23502
      pk: false,
      rank: 10,
      uniqRank: null,
      term: null,
      creatorId: null,
      updaterId: null,
    });

    await expect(applyDdl.apply(widgetsId, false)).rejects.toThrow(/NULL 허용/);
    expect(await tableColumns('it_widgets')).not.toContain('strict'); // 롤백 — 어중간한 잔재 0.

    // 메타 정리 — 이후 테스트의 계획이 이 컬럼에 오염되지 않게.
    await dataSource
      .getRepository(EntityColumnDefOrmEntity)
      .delete({ entityId: widgetsId, name: 'strict' });
  });

  it('파괴(DROP COLUMN) — confirm 없이 차단(+소실 추정), confirm=true 로만 실행된다', async () => {
    await dataSource
      .getRepository(EntityColumnDefOrmEntity)
      .delete({ entityId: widgetsId, name: 'memo' });

    const blocked = await applyDdl.apply(widgetsId, false);
    expect(blocked?.applied).toBe(false);
    expect(blocked?.destructive).toBe(true);
    expect(blocked?.lossEstimate).toBeGreaterThan(0);
    expect(await tableColumns('it_widgets')).toContain('memo'); // 아직 그대로.

    const confirmed = await applyDdl.apply(widgetsId, true);
    expect(confirmed?.applied).toBe(true);
    expect(await tableColumns('it_widgets')).not.toContain('memo');
  });

  it('단일 컬럼 rename — TypeORM 이 RENAME COLUMN(데이터 보존)으로 계획·confirm 게이트로만 실행', async () => {
    await dataSource
      .getRepository(EntityColumnDefOrmEntity)
      .update({ entityId: widgetsId, name: 'title' }, { name: 'title2' });

    // 진짜 RENAME(소실 없음)이지만 스키마 계약이 바뀌므로 confirm 없이는 실행 안 된다.
    const blocked = await applyDdl.apply(widgetsId, false);
    expect(blocked?.applied).toBe(false);
    expect(blocked?.destructive).toBe(true);
    expect(blocked?.plan.some((sql) => /RENAME COLUMN/i.test(sql))).toBe(true);
    expect(await tableColumns('it_widgets')).toContain('title');

    const confirmed = await applyDdl.apply(widgetsId, true);
    expect(confirmed?.applied).toBe(true);
    // 데이터 보존 — 옛 행의 값이 새 컬럼명으로 그대로 읽힌다.
    const page = await data.getPage('it_widgets', { title2: '보존행' });
    expect(page?.total).toBe(1);

    // 메타·테이블 원복(같은 게이트) — 이후 테스트는 title 기준.
    await dataSource
      .getRepository(EntityColumnDefOrmEntity)
      .update({ entityId: widgetsId, name: 'title2' }, { name: 'title' });
    expect((await applyDdl.apply(widgetsId, true))?.applied).toBe(true);
    expect(await tableColumns('it_widgets')).toContain('title');
  });

  it('복수 컬럼 동시 rename(drop+add 계획) — confirm 으로도 실행 안 되고 절차를 안내한다', async () => {
    const columnRepo = dataSource.getRepository(EntityColumnDefOrmEntity);
    await columnRepo.update({ entityId: widgetsId, name: 'title' }, { name: 'title_b' });
    await columnRepo.update({ entityId: widgetsId, name: 'price' }, { name: 'price_b' });

    // 2개 동시 변경은 TypeORM 이 rename 으로 못 묶어 drop+add 로 계획한다 = 소실 — 절대 차단.
    const refused = await applyDdl.apply(widgetsId, true);
    expect(refused?.applied).toBe(false);
    expect(refused?.guidance).toContain('이름 바꾸기');
    expect(await tableColumns('it_widgets')).toEqual(expect.arrayContaining(['title', 'price'])); // 데이터 무사.

    // 메타 원복 — 되돌리면 계획 0(테이블과 다시 일치).
    await columnRepo.update({ entityId: widgetsId, name: 'title_b' }, { name: 'title' });
    await columnRepo.update({ entityId: widgetsId, name: 'price_b' }, { name: 'price' });
    const reverted = await applyDdl.apply(widgetsId, false);
    expect(reverted?.plan).toEqual([]);
  });

  /** it_widgets 한 컬럼의 실 PG 타입(information_schema = psql \d 동치). */
  async function pgTypeOfColumn(column: string): Promise<string> {
    const [row] = await dataSource.query(
      `SELECT data_type FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'it_widgets' AND column_name = $1`,
      [column],
    );
    return row.data_type as string;
  }

  it('타입 변경(호환) — 소실형 drop+add 가 아니라 값 변환 보존형(USING)·confirm 게이트·데이터 보존', async () => {
    const columnRepo = dataSource.getRepository(EntityColumnDefOrmEntity);
    await columnRepo.update({ entityId: widgetsId, name: 'price' }, { colType: 'string' });

    // confirm 없이는 차단 — 계획은 변환 보존문으로 재작성돼 있고(drop 0) 안내가 변환·보존을 설명한다.
    const blocked = await applyDdl.apply(widgetsId, false);
    expect(blocked?.applied).toBe(false);
    expect(blocked?.destructive).toBe(true);
    expect(blocked?.plan.some((sql) => /ALTER COLUMN "price" TYPE .+ USING/i.test(sql))).toBe(true);
    expect(blocked?.plan.some((sql) => /DROP COLUMN/i.test(sql))).toBe(false);
    expect(blocked?.guidance).toContain('변환');
    expect(await pgTypeOfColumn('price')).toBe('numeric'); // 아직 그대로.

    // confirm 실행 — 실 스키마가 바뀌고 값은 텍스트로 변환돼 남는다(소실 0).
    const confirmed = await applyDdl.apply(widgetsId, true);
    expect(confirmed?.applied).toBe(true);
    expect(await pgTypeOfColumn('price')).toBe('character varying');
    const page = await data.getPage('it_widgets', { title: '보존행' });
    expect(page?.items[0].price).toBe('10');

    // 역방향(문자→숫자)도 값이 전부 숫자 꼴이라 변환 보존으로 돌아온다 — 원상 복귀.
    await columnRepo.update({ entityId: widgetsId, name: 'price' }, { colType: 'number' });
    expect((await applyDdl.apply(widgetsId, true))?.applied).toBe(true);
    expect(await pgTypeOfColumn('price')).toBe('numeric');
    const reverted = await data.getPage('it_widgets', { title: '보존행' });
    expect(reverted?.items[0].price).toBe(10);
  });

  it('타입 변경(비호환 값) — 전체 롤백되고 복구 행동을 안내한다(침묵 실패 금지·데이터 무사)', async () => {
    const columnRepo = dataSource.getRepository(EntityColumnDefOrmEntity);
    await columnRepo.update({ entityId: widgetsId, name: 'title' }, { colType: 'number' });

    // '보존행' 같은 한글 값은 numeric 으로 못 바꾼다 — PG 가 트랜잭션을 되돌리고 게이트가 안내한다.
    const failed = await applyDdl.apply(widgetsId, true);
    expect(failed?.applied).toBe(false);
    expect(failed?.guidance).toContain('변환할 수 없는 값');
    expect(await pgTypeOfColumn('title')).toBe('character varying'); // 타입 그대로.

    // 메타 원복 — 계획 0(테이블과 다시 일치)·행도 그대로.
    await columnRepo.update({ entityId: widgetsId, name: 'title' }, { colType: 'string' });
    expect((await applyDdl.apply(widgetsId, false))?.plan).toEqual([]);
    const page = await data.getPage('it_widgets', { title: '보존행' });
    expect(page?.total).toBe(1);
  });

  // ── bigint id·트랜잭션 ──────────────────────────────────────────────────────────────

  it('id_type=bigint — id 를 DB 자동증가가 채우고 number 로 읽힌다', async () => {
    const countersId = await seedEntity({
      name: 'it_counters',
      tableName: 'it_counters',
      idType: 'bigint',
      columns: [{ name: 'label', colType: 'string' }],
    });
    expect((await applyDdl.apply(countersId, false))?.applied).toBe(true);

    await data.saveBulk('it_counters', { created: [{ label: '하나' }, { label: '둘' }] });
    const page = await data.getPage('it_counters', { sort: 'id', dir: 'asc' });
    expect(page?.total).toBe(2);
    expect(typeof page?.items[0].id).toBe('number');
    expect(page?.items.map((row) => row.id)).toEqual([1, 2]);
  });

  it('bulk 트랜잭션 — 한 행이 제약 위반이면 전체가 롤백된다(어중간한 잔재 0)', async () => {
    const strictId = await seedEntity({
      name: 'it_strict',
      tableName: 'it_strict',
      columns: [{ name: 'req', colType: 'string', nullable: false }],
    });
    expect((await applyDdl.apply(strictId, false))?.applied).toBe(true);

    await expect(
      data.saveBulk('it_strict', { created: [{ req: '정상' }, { req: null }] }),
    ).rejects.toThrow();
    const [count] = await dataSource.query(`SELECT count(*)::int AS n FROM it_strict`);
    expect(count.n).toBe(0);
  });

  // ── terminologies: surrogate id + 편입(adopt) ────────────────────────────────────────

  it('terminologies surrogate id — 같은 키 재저장에도 id 가 안정·value 만 갱신(용어 경로 회귀 0)', async () => {
    await manage.setTerminology('label', 'stableKey', '처음');
    const [first] = await dataSource.query(
      `SELECT id, value FROM terminologies WHERE category='label' AND name='stableKey'`,
    );
    await manage.setTerminology('label', 'stableKey', '갱신');
    const rows = await dataSource.query(
      `SELECT id, value FROM terminologies WHERE category='label' AND name='stableKey'`,
    );
    expect(rows).toHaveLength(1); // 중복 0(자연키 unique).
    expect(rows[0].id).toBe(first.id); // surrogate id 안정.
    expect(rows[0].value).toBe('갱신');
  });

  it('편입(adopt) — 표준 6컬럼+비즈니스 컬럼 매핑·계획 SQL 0·DDL 불가침', async () => {
    const adoptId = await seedEntity({
      name: 'it_terms',
      tableName: 'terminologies',
      clearFlag: true,
      columns: [
        { name: 'category', colType: 'string', nullable: false },
        { name: 'name', colType: 'string', nullable: false },
        { name: 'locale', colType: 'string', nullable: false },
        { name: 'value', colType: 'string', nullable: false },
      ],
    });
    await register.registerById(adoptId);

    // terminologies 는 표준 형상 테이블 — 표준 6컬럼이 전부 실존하므로 비즈니스 컬럼과 함께 모두 매핑된다.
    const entry = store.registered('it_terms');
    expect(entry?.mappedColumnNames).toEqual(
      expect.arrayContaining([
        'id',
        'domain_id',
        'created_at',
        'updated_at',
        'creator_id',
        'updater_id',
        'category',
        'value',
      ]),
    );

    // 편입 테이블의 스키마 소유는 정적 엔티티 — 메타가 실 스키마와 일치하므로 계획 SQL 0.
    const result = await applyDdl.apply(adoptId, false);
    expect(result?.plan).toEqual([]);
  });

  it('편입 진화 — 편입 테이블도 이후 컬럼 추가/삭제가 같은 게이트로 반영된다(편입=초기 계획 0일 뿐)', async () => {
    const adopt = await defs.listPage({ name: 'it_terms' });
    const adoptId = adopt.items[0].id;

    // 컬럼 추가=가산적 — 즉시 실행되고 실제 terminologies 테이블에 컬럼이 생긴다.
    await defs.saveColumns(adoptId, {
      created: [{ name: 'note', colType: 'string', rank: 9 }],
      updated: [],
      deleted: [],
    });
    const grown = await applyDdl.apply(adoptId, false);
    expect(grown?.applied).toBe(true);
    expect(await tableColumns('terminologies')).toContain('note');

    // 컬럼 삭제=파괴적 — confirm 게이트를 그대로 지나 원상 복귀(정적 소유 형상 유지).
    const note = (await defs.getDetail(adoptId))!.columns.find((column) => column.name === 'note')!;
    await defs.saveColumns(adoptId, { created: [], updated: [], deleted: [note.id] });
    const blocked = await applyDdl.apply(adoptId, false);
    expect(blocked?.applied).toBe(false);
    expect(blocked?.destructive).toBe(true);
    expect((await applyDdl.apply(adoptId, true))?.applied).toBe(true);
    expect(await tableColumns('terminologies')).not.toContain('note');
  });

  it('편입 제네릭 쓰기 — 라벨 수정이 캐시 플래그로 즉시 화면 메타에 반영된다(S4 사활 경로)', async () => {
    // 화면 메타에 라벨이 baked-in 되는 상황을 만든다.
    const menu = await manage.createMenu({ name: 'adoptCheck', path: '/adopt-check', menuType: 'SCREEN', template: 'grid' });
    await manage.createColumn({ menuId: menu.id, name: 'mystery', gridRank: 1 });
    await manage.setTerminology('label', 'mystery', '미스터리');
    expect((await getScreen.execute('/adopt-check'))?.columns[0].label).toBe('미스터리'); // 캐시 채움.

    // 제네릭 경로로 라벨 행을 수정한다(빌더 PUT 이 아니라 /data 동치 경로).
    const page = await data.getPage('it_terms', { name: 'mystery' });
    expect(page?.total).toBe(1);
    const termRowId = page!.items[0].id as string;
    await data.update('it_terms', termRowId, { value: '미스터리2' });

    // clear_platform_cache_on_save=true → 메타 캐시 무효화 → 다음 조회가 새 라벨로 조립된다.
    expect(await menuCache.getScreen('/adopt-check')).toBeNull();
    expect((await getScreen.execute('/adopt-check'))?.columns[0].label).toBe('미스터리2');

    // 기존 정적 쓰기 경로(setTerminology)도 그대로 동작한다(편입=경로 추가일 뿐).
    await manage.setTerminology('label', 'mystery', '미스터리3');
    expect((await getScreen.execute('/adopt-check'))?.columns[0].label).toBe('미스터리3');
  });

  // ── S3: 엔티티 메타 손수 계약(bulk)·화면 동기화 ─────────────────────────────────────────

  it('엔티티 bulk — 생성/수정/삭제 단일 트랜잭션·삭제는 컬럼 정의 동반 삭제', async () => {
    // 생성: REST 경로 파생값 그대로 저장.
    await defs.saveEntities({
      created: [
        { name: 'it_meta_a', tableName: 'it_meta_a', resourceUrl: '/data/it_meta_a', saveUrl: '/data/it_meta_a/bulk' },
        { name: 'it_meta_b', tableName: 'it_meta_b', resourceUrl: '/data/it_meta_b', saveUrl: '/data/it_meta_b/bulk' },
      ],
      updated: [],
      deleted: [],
    });
    const page = await defs.listPage({ name: 'it_meta_' });
    expect(page.total).toBe(2);
    const metaA = page.items.find((d) => d.name === 'it_meta_a')!;
    const metaB = page.items.find((d) => d.name === 'it_meta_b')!;

    // 자식 컬럼 bulk + 상세(dataProp 'columns') 왕복.
    expect(
      await defs.saveColumns(metaA.id, {
        created: [{ name: 'title', colType: 'string', rank: 1 }],
        updated: [],
        deleted: [],
      }),
    ).toBe(true);
    const detail = await defs.getDetail(metaA.id);
    expect(detail?.columns.map((c) => c.name)).toEqual(['title']);

    // 수정 + 삭제 한 묶음 — 삭제 엔티티의 컬럼 정의가 함께 사라진다(고아 0).
    await defs.saveEntities({
      created: [],
      updated: [{ id: metaB.id, patch: { description: '설명B' } }],
      deleted: [metaA.id],
    });
    expect(await defs.getDetail(metaA.id)).toBeNull();
    const [orphans] = await dataSource.query(
      `SELECT count(*)::int AS n FROM entity_columns WHERE entity_id = $1`,
      [metaA.id],
    );
    expect(orphans.n).toBe(0);
    expect((await defs.getDetail(metaB.id))?.description).toBe('설명B');

    // 없는 엔티티의 컬럼 bulk 는 false(컨트롤러가 404 로 바꾼다).
    expect(await defs.saveColumns(metaA.id, { created: [], updated: [], deleted: [] })).toBe(false);

    // 정리 — 다음 테스트와 무관하게.
    await defs.saveEntities({ created: [], updated: [], deleted: [metaB.id] });
  });

  it('화면 동기화 — 메뉴+컬럼(표준 노출 정책)+기본 CRUD 버튼이 행만으로 생긴다', async () => {
    const result = await sync.sync(widgetsId);
    expect(result).toMatchObject({ createdMenu: true, createdButtons: 3, path: '/settings/it_widgets' });

    const screen = await getScreen.execute('/settings/it_widgets');
    expect(screen?.menu).toMatchObject({
      template: 'grid',
      resourceUrl: '/data/it_widgets',
      gridSaveUrl: '/data/it_widgets/bulk',
      idField: 'id',
    });
    expect(screen?.buttons.map((b) => b.action).sort()).toEqual(['add', 'delete', 'save']);

    // 표준 컬럼 노출 정책 — 식별/테넌트/감사=숨김(gridRank null)·시각=읽기전용 표시.
    const byName = new Map(screen!.columns.map((c) => [c.name, c]));
    expect(byName.get('id')?.gridRank).toBeNull();
    expect(byName.get('domain_id')?.gridRank).toBeNull();
    expect(byName.get('created_at')).toMatchObject({ gridEditor: 'readonly' });
    expect(byName.get('created_at')?.gridRank).not.toBeNull();
    // 비즈니스 컬럼은 그리드 컬럼 + 문자열류 like 검색 기본.
    expect(byName.get('title')).toMatchObject({ searchOper: 'like', gridEditor: 'text' });
  });

  it('재동기화 멱등·빌더 편집 우선 — 기존 행은 안 덮고 새 메타 컬럼만 행으로 추가된다', async () => {
    // 빌더 편집 시뮬레이션 — 동기화가 만든 컬럼의 너비를 바꾼다.
    const before = await getScreen.execute('/settings/it_widgets');
    const title = before!.columns.find((c) => c.name === 'title')!;
    await manage.updateColumn(title.id, { gridWidth: 321 });

    // 같은 메타로 재동기화 = 아무것도 추가되지 않는다.
    const idem = await sync.sync(widgetsId);
    expect(idem).toMatchObject({ createdMenu: false, createdColumns: 0, createdButtons: 0 });

    // 메타에 새 컬럼 추가 → 재동기화 = 그 행만 추가, 빌더 편집(gridWidth)은 보존.
    await defs.saveColumns(widgetsId, {
      created: [{ name: 'note', colType: 'string', rank: 9 }],
      updated: [],
      deleted: [],
    });
    const grown = await sync.sync(widgetsId);
    expect(grown).toMatchObject({ createdMenu: false, createdColumns: 1 });
    const after = await getScreen.execute('/settings/it_widgets');
    expect(after?.columns.some((c) => c.name === 'note')).toBe(true);
    expect(after?.columns.find((c) => c.name === 'title')?.gridWidth).toBe(321);
  });

  it('편입 엔티티 동기화 — 표준 컬럼이 노출 정책대로 행이 된다(감사 컬럼=숨김)', async () => {
    const adopt = await defs.listPage({ name: 'it_terms' });
    const result = await sync.sync(adopt.items[0].id);
    expect(result?.createdMenu).toBe(true);

    const screen = await getScreen.execute('/settings/it_terms');
    const names = screen!.columns.map((c) => c.name);
    expect(names).toEqual(
      expect.arrayContaining(['category', 'name', 'locale', 'value', 'created_at', 'creator_id', 'updater_id']),
    );
    // 감사 컬럼은 행으로 존재하되 그리드에서 숨김(표준 컬럼 노출 정책).
    const byName = new Map(screen!.columns.map((c) => [c.name, c]));
    expect(byName.get('creator_id')?.gridRank).toBeNull();
    expect(byName.get('updater_id')?.gridRank).toBeNull();
  });

  it('참조 메타 동기화 — entity_columns 참조 3컬럼이 menu_columns 로 전파되고 재동기화 멱등', async () => {
    const refId = await seedEntity({
      name: 'it_refs',
      tableName: 'it_refs',
      columns: [
        {
          name: 'owner_code',
          colType: 'string',
          refEntity: 'it_widgets',
          refValueField: 'title',
          refDisplayField: 'title',
        },
        { name: 'plain', colType: 'string' },
      ],
    });
    expect((await applyDdl.apply(refId, false))?.applied).toBe(true);
    expect((await sync.sync(refId))?.createdMenu).toBe(true);

    // 참조 컬럼은 menu_columns 에 ref_entity·ref_value_field·ref_display_field 가 전파된다.
    const [owner] = await dataSource.query(
      `SELECT ref_entity, ref_value_field, ref_display_field FROM menu_columns mc
         JOIN menus m ON m.id = mc.menu_id
        WHERE m.path = '/settings/it_refs' AND mc.name = 'owner_code'`,
    );
    expect(owner).toMatchObject({
      ref_entity: 'it_widgets',
      ref_value_field: 'title',
      ref_display_field: 'title',
    });
    // 참조 미선언 컬럼은 null(참조 아님).
    const [plain] = await dataSource.query(
      `SELECT ref_entity FROM menu_columns mc JOIN menus m ON m.id = mc.menu_id
        WHERE m.path = '/settings/it_refs' AND mc.name = 'plain'`,
    );
    expect(plain.ref_entity).toBeNull();

    // 재동기화 멱등 — 새 컬럼 0(기존 컬럼·참조 메타 불변).
    expect((await sync.sync(refId))?.createdColumns).toBe(0);
  });

  it('참조 표시 해석 — 메타가 /data 조회를 표시명으로 조인·검색한다(死 메타 아님)', async () => {
    // 참조 대상(it_cust): code=매칭키(unique)·cust_name=표시명.
    const custId = await seedEntity({
      name: 'it_cust',
      tableName: 'it_cust',
      columns: [
        { name: 'code', colType: 'string', uniqRank: 1 },
        { name: 'cust_name', colType: 'string' },
      ],
    });
    expect((await applyDdl.apply(custId, false))?.applied).toBe(true);

    // 참조원(it_orders): cust_code 가 it_cust.code 를 가리키고 표시는 cust_name(값≠표시).
    const ordId = await seedEntity({
      name: 'it_orders',
      tableName: 'it_orders',
      columns: [
        { name: 'title', colType: 'string' },
        {
          name: 'cust_code',
          colType: 'string',
          refEntity: 'it_cust',
          refValueField: 'code',
          refDisplayField: 'cust_name',
        },
      ],
    });
    expect((await applyDdl.apply(ordId, false))?.applied).toBe(true);

    // 참조 대상을 먼저 등록·시드(buildRefSpecs 가 레지스트리에서 실 테이블명을 푼다).
    await data.saveBulk('it_cust', {
      created: [
        { code: 'C1', cust_name: '에이스상사' },
        { code: 'C2', cust_name: '베스트물산' },
      ],
    });
    await data.saveBulk('it_orders', {
      created: [
        { title: '주문1', cust_code: 'C1' },
        { title: '주문2', cust_code: 'C2' },
        { title: '주문3', cust_code: 'NOPE' },
      ],
    });

    const page = await data.getPage('it_orders', { sort: 'title', dir: 'asc' });
    const display = (title: string): unknown =>
      page!.items.find((row) => row.title === title)?.cust_code__display;
    // 매칭 행은 표시명(원본 code 아님), 미매칭(NOPE)은 null 폴백 — 조인이 실제로 돈 증거.
    expect(display('주문1')).toBe('에이스상사');
    expect(display('주문2')).toBe('베스트물산');
    expect(display('주문3')).toBeNull();
    // 원본 식별자 컬럼은 응답에 그대로 남는다(인라인 추가만·비파괴).
    expect(page!.items.find((row) => row.title === '주문1')?.cust_code).toBe('C1');

    // 참조 컬럼 URL 키 검색은 표시명 부분일치로 내려간다(원본 code 가 아니라 cust_name 기준).
    const found = await data.getPage('it_orders', { cust_code: '에이스' });
    expect(found!.items.map((row) => row.title)).toEqual(['주문1']);
  });

  it('참조 표시 해석(uuid 식별자) — text 컬럼이 담은 참조 uuid id 가 표시명으로 읽힌다(lookup 읽기 표시·死 메타 아님)', async () => {
    // 참조 대상(it_catsrc): id=uuid surrogate(기본 idType)·name=표시명. lookup 소스 표본과 같은 형상.
    const catId = await seedEntity({
      name: 'it_catsrc',
      tableName: 'it_catsrc',
      columns: [{ name: 'name', colType: 'string' }],
    });
    expect((await applyDdl.apply(catId, false))?.applied).toBe(true);

    // 참조원(it_docs): category(string)가 it_catsrc.id(uuid)를 text 로 담고 표시는 name(값=uuid≠표시).
    const docId = await seedEntity({
      name: 'it_docs',
      tableName: 'it_docs',
      columns: [
        { name: 'title', colType: 'string' },
        {
          name: 'category',
          colType: 'string',
          refEntity: 'it_catsrc',
          refValueField: 'id',
          refDisplayField: 'name',
        },
      ],
    });
    expect((await applyDdl.apply(docId, false))?.applied).toBe(true);

    await data.saveBulk('it_catsrc', { created: [{ name: '알파' }, { name: '베타' }] });
    // 저장된 분류의 uuid id 를 읽어 문서 category 에 text 로 담는다(lookup 편집기가 저장하는 꼴).
    const cats = await data.getPage('it_catsrc', { sort: 'name', dir: 'asc' });
    const alphaId = String(cats!.items.find((row) => row.name === '알파')!.id);
    await data.saveBulk('it_docs', {
      created: [
        { title: '문서1', category: alphaId },
        { title: '문서2', category: '00000000-0000-0000-0000-000000000000' },
        { title: '문서3', category: null },
      ],
    });

    const page = await data.getPage('it_docs', { sort: 'title', dir: 'asc' });
    const display = (title: string): unknown =>
      page!.items.find((row) => row.title === title)?.category__display;
    // 매칭 행은 표시명(uuid 원값 아님), 없는 uuid·null 은 null 폴백 — uuid=varchar 캐스팅 조인이 실제로 돈 증거.
    expect(display('문서1')).toBe('알파');
    expect(display('문서2')).toBeNull();
    expect(display('문서3')).toBeNull();
    // 원본 식별자 컬럼(uuid text)은 응답에 그대로 남는다(인라인 추가만·비파괴).
    expect(page!.items.find((row) => row.title === '문서1')?.category).toBe(alphaId);
  });

  it('배열 참조 표시 해석 — col_type array 컬럼이 다값 표시·EXISTS 검색을 구동한다(死 메타 아님)', async () => {
    // 참조 대상(it_tags): code=매칭키(unique)·label=표시명.
    const tagsId = await seedEntity({
      name: 'it_tags',
      tableName: 'it_tags',
      columns: [
        { name: 'code', colType: 'string', uniqRank: 1 },
        { name: 'label', colType: 'string' },
      ],
    });
    expect((await applyDdl.apply(tagsId, false))?.applied).toBe(true);

    // 참조원(it_baskets): tag_codes(col_type array)가 it_tags.code 들을 가리키고 표시는 label.
    const basketsId = await seedEntity({
      name: 'it_baskets',
      tableName: 'it_baskets',
      columns: [
        { name: 'title', colType: 'string' },
        {
          name: 'tag_codes',
          colType: 'array',
          refEntity: 'it_tags',
          refValueField: 'code',
          refDisplayField: 'label',
        },
      ],
    });
    expect((await applyDdl.apply(basketsId, false))?.applied).toBe(true);

    await data.saveBulk('it_tags', {
      created: [
        { code: 'A', label: '사과' },
        { code: 'B', label: '바나나' },
      ],
    });
    // 배열 값은 JSON 문자열로 보낸다 — text 컬럼에 그대로 저장되고 가드가 ::jsonb 로 풀어 읽는다.
    await data.saveBulk('it_baskets', {
      created: [
        { title: '바구니1', tag_codes: JSON.stringify(['A', 'B']) },
        { title: '바구니2', tag_codes: JSON.stringify(['A']) },
        { title: '바구니3', tag_codes: 'not-json' },
      ],
    });

    const page = await data.getPage('it_baskets', { sort: 'title', dir: 'asc' });
    const display = (title: string): unknown =>
      page!.items.find((row) => row.title === title)?.tag_codes__display;
    // 다값=콤마로 이은 두 표시명(정렬 순서는 DB collation 소관이라 JS 에서 모아 비교), 단값=하나,
    // invalid(가드 흡수)=null 폴백. 원본 컬럼은 그대로 남는다(인라인 추가만·비파괴).
    expect(String(display('바구니1')).split(', ').sort()).toEqual(['바나나', '사과']);
    expect(display('바구니2')).toBe('사과');
    expect(display('바구니3')).toBeNull();
    expect(page!.items.find((row) => row.title === '바구니1')?.tag_codes).toBe('["A","B"]');

    // 표시명 부분일치 EXISTS 검색 — '바나나' 는 A,B 를 가진 바구니1만(invalid 행 무오류).
    const found = await data.getPage('it_baskets', { tag_codes: '바나나' });
    expect(found!.items.map((row) => row.title)).toEqual(['바구니1']);
  });

  it('동적 엔티티 join — 두 동적 엔티티를 findPageJoined 로 묶어 표시 인라인·where·테넌트 격리(死 메타 아님)', async () => {
    // 조인 대상(it_djr): code=매칭키(unique)·r_label=표시 컬럼.
    const rId = await seedEntity({
      name: 'it_djr',
      tableName: 'it_djr',
      columns: [
        { name: 'code', colType: 'string', uniqRank: 1 },
        { name: 'r_label', colType: 'string' },
      ],
    });
    expect((await applyDdl.apply(rId, false))?.applied).toBe(true);

    // 본 엔티티(it_djl): ref_code 가 it_djr.code 를 가리킨다(참조 메타 없이 코드 API join 으로 묶는다).
    const lId = await seedEntity({
      name: 'it_djl',
      tableName: 'it_djl',
      columns: [
        { name: 'name', colType: 'string' },
        { name: 'ref_code', colType: 'string' },
      ],
    });
    expect((await applyDdl.apply(lId, false))?.applied).toBe(true);

    await data.saveBulk('it_djr', {
      created: [
        { code: 'R1', r_label: '오른쪽1' },
        { code: 'R2', r_label: '오른쪽2' },
      ],
    });
    await data.saveBulk('it_djl', {
      created: [
        { name: 'L1', ref_code: 'R1' },
        { name: 'L2', ref_code: 'R2' },
        { name: 'L3', ref_code: 'NOPE' }, // 무매칭(left join → 별칭 null)
      ],
    });

    const join: DynamicJoinSpec = {
      entity: 'it_djr',
      as: 'r',
      type: 'left',
      on: { leftField: 'ref_code', rightField: 'code' },
      select: [{ alias: 'r', field: 'r_label', as: 'r_label' }],
    };

    // 표시 인라인 — 매칭은 r_label, 무매칭(NOPE)은 null. 본 엔티티 행은 left join 으로 전부 유지된다.
    const all = await store.findPageJoined('it_djl', join, {
      orderBy: [{ alias: 'e', field: 'name', dir: 'asc' }],
    });
    expect(all.total).toBe(3);
    expect(all.items.map((row) => row.name)).toEqual(['L1', 'L2', 'L3']);
    const labelOf = (name: string): unknown => all.items.find((row) => row.name === name)?.r_label;
    expect(labelOf('L1')).toBe('오른쪽1');
    expect(labelOf('L2')).toBe('오른쪽2');
    expect(labelOf('L3')).toBeNull();

    // alias 한정 where — 조인 테이블 컬럼(r.r_label)으로 거른다(검색이 실제로 조인을 탄 증거).
    const filtered = await store.findPageJoined('it_djl', { ...join, type: 'inner' }, {
      where: { alias: 'r', field: 'r_label', op: 'ilike', value: '%2%' },
    });
    expect(filtered.items.map((row) => row.name)).toEqual(['L2']);
  });

  it('검색 동적 옵션 — 컬럼 distinct 옵션 반환(중복 제거·정렬·null 제외)·없는 컬럼 안내·미등록 404(死 메타 아님)', async () => {
    const optsId = await seedEntity({
      name: 'it_opts',
      tableName: 'it_opts',
      columns: [
        { name: 'name', colType: 'string' },
        { name: 'category', colType: 'string' },
      ],
    });
    expect((await applyDdl.apply(optsId, false))?.applied).toBe(true);

    // 중복(A 두 번)·null(r4)·미지정(r5) 을 섞어 distinct·null 제외를 확인한다.
    await data.saveBulk('it_opts', {
      created: [
        { name: 'r1', category: 'A' },
        { name: 'r2', category: 'B' },
        { name: 'r3', category: 'A' },
        { name: 'r4', category: null },
        { name: 'r5' },
      ],
    });

    // distinct 옵션 — A·B 만(중복 제거·오름차순), null 제외. 값=표시명.
    const options = await data.distinctOptions('it_opts', 'category');
    expect(options).toEqual([
      { value: 'A', label: 'A' },
      { value: 'B', label: 'B' },
    ]);

    // 엔티티에 없는 컬럼은 무엇을 고칠지 안내하며 거절한다(§7.6).
    await expect(data.distinctOptions('it_opts', 'nope')).rejects.toThrow(/컬럼이 없어요/);

    // 미등록 엔티티는 null(=컨트롤러 404).
    expect(await data.distinctOptions('it_nope', 'category')).toBeNull();
  });
});
