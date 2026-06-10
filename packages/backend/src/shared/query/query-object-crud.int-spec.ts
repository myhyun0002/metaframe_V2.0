import {
  Column,
  DataSource,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Repository,
} from 'typeorm';
import { bigintNumberTransformer } from '../persistence/bigint-number.transformer';
import { buildDataSourceOptions } from '../persistence/data-source-options';
import { queryFor } from './query-builder';

/**
 * 객체 기반 CRUD 통합 테스트 — 실제 Postgres('_test' DB)에서 queryFor 빌더의 객체형 진입
 * (insert 단건·update(obj,select)·delete(obj)·upsert(obj) PK 값 분기)을 실 SQL 로 전수 증명한다
 * (死 메타 0 매트릭스).
 *
 * PK 프로퍼티명을 일부러 'id' 가 아닌 widgetId 로 둬서, PK 를 하드코딩이 아니라 repo.metadata 에서
 * 읽는지(자동 인식)를 증명한다. 복합 PK 엔티티(q_obj_pair)로 단일 PK 전제 위반의 안내 throw 도 확인한다.
 * 전용 테스트 엔티티를 synchronize 로 만들고 매 테스트 전 픽스처를 다시 심는다.
 */

const TENANT = 1;
const OTHER_TENANT = 2;

@Entity('q_obj')
@Index(['tenant', 'name'], { unique: true })
class QObjOrmEntity {
  // PK 프로퍼티명을 'id' 가 아니라 widgetId 로 둔다(컬럼은 id) — 메타에서 PK 명을 읽는지 증명.
  @PrimaryGeneratedColumn({ name: 'id', type: 'bigint' })
  widgetId!: string;

  // 테넌트 격리 스코프 키.
  @Column({ name: 'tenant', type: 'bigint', transformer: bigintNumberTransformer })
  tenant!: number;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'int' })
  price!: number;

  @Column({ type: 'varchar', nullable: true })
  note!: string | null;
}

@Entity('q_obj_pair')
class QObjPairOrmEntity {
  // 복합 PK — 객체형 CRUD 가 단일 PK 전제를 위반했을 때 안내하며 거부하는지 확인용.
  @PrimaryColumn({ type: 'bigint', transformer: bigintNumberTransformer })
  a!: number;

  @PrimaryColumn({ type: 'bigint', transformer: bigintNumberTransformer })
  b!: number;

  @Column({ type: 'varchar' })
  label!: string;
}

describe('queryFor 객체 기반 CRUD (TypeORM/Postgres)', () => {
  let dataSource: DataSource;
  let repo: Repository<QObjOrmEntity>;
  let repoPair: Repository<QObjPairOrmEntity>;
  const scope = { tenant: TENANT };

  beforeAll(async () => {
    dataSource = new DataSource(buildDataSourceOptions([QObjOrmEntity, QObjPairOrmEntity]));
    await dataSource.initialize();
    await dataSource.synchronize(true);
    repo = dataSource.getRepository(QObjOrmEntity);
    repoPair = dataSource.getRepository(QObjPairOrmEntity);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  beforeEach(async () => {
    await repo.clear();
  });

  it('insert 단건 — 저장된 1행을 돌려주고 스코프(tenant)를 병합한다', async () => {
    const saved = await queryFor(repo, scope).insert({ name: 'Solo', price: 9, note: null });
    expect(Array.isArray(saved)).toBe(false);
    expect(saved.name).toBe('Solo');
    expect(saved.tenant).toBe(TENANT);
    expect(saved.widgetId).toBeDefined();
  });

  it('insert 배열 파리티 — 여전히 배열을 돌려준다(기존 동작 불변)', async () => {
    const saved = await queryFor(repo, scope).insert([
      { name: 'A', price: 1, note: null },
      { name: 'B', price: 2, note: null },
    ]);
    expect(Array.isArray(saved)).toBe(true);
    expect(saved).toHaveLength(2);
  });

  it('update 객체형 — PK 로 그 행을 찾아 select 한 칼럼만 바꾸고, 안 한 칼럼·다른 행은 불변', async () => {
    const a = await queryFor(repo, scope).insert({ name: 'A', price: 1, note: 'keep' });
    const b = await queryFor(repo, scope).insert({ name: 'B', price: 2, note: 'b' });

    // price 만 select — note 값도 객체에 담겨 있지만 SET 에서 빠져야 한다.
    await queryFor(repo, scope).update(
      { widgetId: a.widgetId, price: 100, note: 'SHOULD_NOT_APPLY' },
      (c) => [c.price],
    );

    const after = await queryFor(repo, scope).where((c) => c.widgetId.eq(a.widgetId)).one();
    expect(after!.price).toBe(100); // select 한 칼럼은 바뀐다.
    expect(after!.note).toBe('keep'); // select 안 한 칼럼은 불변.

    const bAfter = await queryFor(repo, scope).where((c) => c.widgetId.eq(b.widgetId)).one();
    expect(bAfter!.price).toBe(2); // 다른 행은 불변.
  });

  it('delete 객체형 — PK 로 그 한 행만 삭제한다', async () => {
    const a = await queryFor(repo, scope).insert({ name: 'A', price: 1, note: null });
    const b = await queryFor(repo, scope).insert({ name: 'B', price: 2, note: null });

    await queryFor(repo, scope).delete({ widgetId: a.widgetId });

    const left = await queryFor(repo, scope).page(1, 100);
    expect(left.items.map((row) => row.name)).toEqual(['B']);
    expect(b.widgetId).toBeDefined();
  });

  it('PK 자동 인식 — PK 프로퍼티명이 id 가 아니어도 메타에서 읽어 동작한다', async () => {
    // 이 테스트가 통과한다는 것 자체가 PK 를 'id' 로 하드코딩하지 않고 widgetId 를 메타에서 읽었다는 증명.
    const a = await queryFor(repo, scope).insert({ name: 'Meta', price: 5, note: null });
    await queryFor(repo, scope).update({ widgetId: a.widgetId, price: 6 }, (c) => [c.price]);
    const after = await queryFor(repo, scope).where((c) => c.name.eq('Meta')).one();
    expect(after!.price).toBe(6);
  });

  it('PK 값 누락 — 무엇이 빠졌는지 안내하며 거부한다', () => {
    expect(() => queryFor(repo, scope).update({ price: 9 }, (c) => [c.price])).toThrow(/PK/);
    expect(() => queryFor(repo, scope).delete({ name: 'x' })).toThrow(/PK/);
  });

  it('복합 PK — 단일 PK 전제 위반을 안내하며 거부한다', () => {
    expect(() => queryFor(repoPair, {}).delete({ a: 1, b: 2 })).toThrow(/단일 PK/);
    expect(() => queryFor(repoPair, {}).update({ a: 1, b: 2 }, (c) => [c.label])).toThrow(/단일 PK/);
  });

  it('upsert 객체형 PK 없음 — 새 행을 insert 하고(PK 자동 생성·스코프 각인) 그 1행을 돌려준다', async () => {
    const saved = await queryFor(repo, scope).upsert({ name: 'New', price: 3, note: null });
    expect(saved.widgetId).toBeDefined(); // PK 가 DB 에서 생성됐다.
    expect(saved.tenant).toBe(TENANT); // 스코프가 각인됐다.

    const found = await queryFor(repo, scope).where((c) => c.name.eq('New')).one();
    expect(found).not.toBeNull();
    expect(found!.price).toBe(3);
  });

  it('upsert 객체형 PK 있음 — 담긴 칼럼만 부분 수정하고, 안 담은 칼럼·다른 행은 불변', async () => {
    const a = await queryFor(repo, scope).insert({ name: 'A', price: 1, note: 'keep' });
    const b = await queryFor(repo, scope).insert({ name: 'B', price: 2, note: 'b' });

    // note 를 담지 않고 price 만 담아 upsert — note 는 보존돼야 한다.
    await queryFor(repo, scope).upsert({ widgetId: a.widgetId, price: 100 });

    const after = await queryFor(repo, scope).where((c) => c.widgetId.eq(a.widgetId)).one();
    expect(after!.price).toBe(100); // 담은 칼럼은 바뀐다.
    expect(after!.note).toBe('keep'); // 안 담은 칼럼은 불변.
    expect(after!.name).toBe('A');

    const bAfter = await queryFor(repo, scope).where((c) => c.widgetId.eq(b.widgetId)).one();
    expect(bAfter!.price).toBe(2); // 다른 행은 불변.

    const total = await queryFor(repo, scope).page(1, 100);
    expect(total.items).toHaveLength(2); // update 경로는 새 행을 만들지 않는다.
  });

  it('upsert 스코프 격리 — 다른 테넌트 행의 PK 를 줘도 WHERE pk AND scope 라 그 행을 못 건드린다', async () => {
    const other = await queryFor(repo, { tenant: OTHER_TENANT }).insert({ name: 'Other', price: 7, note: 'x' });

    // 현재 테넌트 스코프로 다른 테넌트 행의 PK 를 upsert — 매칭 0 으로 끝난다(insert 폴백 없음).
    await queryFor(repo, scope).upsert({ widgetId: other.widgetId, price: 0 });

    const still = await queryFor(repo, { tenant: OTHER_TENANT })
      .where((c) => c.widgetId.eq(other.widgetId))
      .one();
    expect(still!.price).toBe(7); // 다른 테넌트 행은 불변.
    const mine = await queryFor(repo, scope).page(1, 100);
    expect(mine.items).toHaveLength(0); // 현재 테넌트에 새 행도 생기지 않았다.
  });

  it('upsert PK 자동 인식 — PK 프로퍼티명이 id 가 아니어도(widgetId) 메타에서 읽어 분기한다', async () => {
    const a = await queryFor(repo, scope).upsert({ name: 'Meta', price: 5, note: null });
    await queryFor(repo, scope).upsert({ widgetId: a.widgetId, price: 6 });
    const after = await queryFor(repo, scope).where((c) => c.name.eq('Meta')).one();
    expect(after!.price).toBe(6);
  });

  it('upsert 복합 PK — 단일 PK 전제 위반을 안내하며 거부한다', () => {
    expect(() => queryFor(repoPair, {}).upsert({ a: 1, b: 2, label: 'x' })).toThrow(/단일 PK/);
  });

  it('upsert 배열형 파리티 — 충돌 컬럼 멱등 upsert 가 기존 그대로 동작한다', async () => {
    // (tenant, name) 유니크 인덱스를 충돌 컬럼으로 두 번 upsert — 행이 늘지 않고 값만 갱신된다.
    await queryFor(repo, scope).upsert([{ name: 'Dup', price: 1, note: null }], (c) => [c.tenant, c.name]);
    await queryFor(repo, scope).upsert([{ name: 'Dup', price: 9, note: null }], (c) => [c.tenant, c.name]);

    const page = await queryFor(repo, scope).page(1, 100);
    expect(page.items).toHaveLength(1);
    expect(page.items[0].price).toBe(9);
  });

  it('스코프 격리 — 다른 테넌트의 같은 PK 객체를 update/delete 해도 안 건드린다', async () => {
    const other = await queryFor(repo, { tenant: OTHER_TENANT }).insert({ name: 'Other', price: 7, note: 'x' });

    // 현재 테넌트 스코프로 다른 테넌트 행의 PK 를 넘겨도 WHERE pk AND tenant=현재 라 매칭 0.
    await queryFor(repo, scope).delete({ widgetId: other.widgetId });
    await queryFor(repo, scope).update({ widgetId: other.widgetId, price: 0 }, (c) => [c.price]);

    const still = await queryFor(repo, { tenant: OTHER_TENANT })
      .where((c) => c.widgetId.eq(other.widgetId))
      .one();
    expect(still).not.toBeNull(); // 삭제 안 됨.
    expect(still!.price).toBe(7); // 수정 안 됨.
  });
});
