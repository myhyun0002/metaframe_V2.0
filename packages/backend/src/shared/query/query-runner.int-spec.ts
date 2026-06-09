import { Column, DataSource, Entity, Index, PrimaryGeneratedColumn, Repository } from 'typeorm';
import { bigintNumberTransformer } from '../persistence/bigint-number.transformer';
import { buildDataSourceOptions } from '../persistence/data-source-options';
import {
  deleteRows,
  insertRows,
  queryOne,
  queryPage,
  updateRows,
  upsertRows,
} from './query-runner';
import { Condition, QuerySpec, WhereNode } from './query-spec';

/**
 * 실행기 통합 테스트 — 실제 Postgres('_test' DB)에서 9종 연산자·복합 정렬·페이지 clamp·테넌트 격리·
 * 인젝션 방어·CRUD(insert/update/delete/upsert 멱등)를 실 SQL 로 전수 증명한다(死 메타 0 매트릭스).
 * 전용 테스트 엔티티(q_widgets)를 synchronize 로 만들고 매 테스트 전 픽스처를 다시 심는다.
 */

const TENANT = 1;
const OTHER_TENANT = 2;

@Entity('q_widgets')
@Index(['domainId', 'name'], { unique: true })
class QWidgetOrmEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'int' })
  price!: number;

  @Column({ type: 'varchar', nullable: true })
  note!: string | null;

  @Column({ name: 'born_at', type: 'timestamptz', nullable: true })
  bornAt!: Date | null;
}

describe('query-runner (TypeORM/Postgres)', () => {
  let dataSource: DataSource;
  let repo: Repository<QWidgetOrmEntity>;
  const scope = { domainId: TENANT };

  /** 픽스처 — 대소문자 혼합·null note·다른 테넌트 행을 포함해 연산자별 결과를 갈라 검증한다. */
  const fixtures = [
    { name: 'Apple', price: 100, note: 'red', bornAt: new Date('2020-01-01T00:00:00Z'), domainId: TENANT },
    { name: 'apple', price: 50, note: null, bornAt: new Date('2021-01-01T00:00:00Z'), domainId: TENANT },
    { name: 'Banana', price: 150, note: 'yellow', bornAt: new Date('2022-01-01T00:00:00Z'), domainId: TENANT },
    { name: 'Cherry', price: 100, note: null, bornAt: null, domainId: TENANT },
    { name: 'Apple', price: 999, note: 'other', bornAt: null, domainId: OTHER_TENANT },
  ];

  beforeAll(async () => {
    dataSource = new DataSource(buildDataSourceOptions([QWidgetOrmEntity]));
    await dataSource.initialize();
    await dataSource.synchronize(true);
    repo = dataSource.getRepository(QWidgetOrmEntity);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  beforeEach(async () => {
    await repo.clear();
    await repo.save(fixtures);
  });

  /** scope=현재 테넌트로 한 조건만 걸어 매칭된 name 들을 정렬 없이 모아 돌려준다. */
  const namesWhere = async (...where: Condition<QWidgetOrmEntity>[]): Promise<string[]> => {
    const page = await queryPage(repo, { where, size: 100 }, scope);
    return page.items.map((row) => row.name).sort();
  };

  it('eq — 대소문자 구분 정확일치', async () => {
    expect(await namesWhere({ field: 'name', op: 'eq', value: 'Apple' })).toEqual(['Apple']);
  });

  it('ne — 보(complement)를 돌려준다', async () => {
    expect(await namesWhere({ field: 'name', op: 'ne', value: 'Apple' })).toEqual([
      'Banana',
      'Cherry',
      'apple',
    ]);
  });

  it('gte / lte — 수치 하한·상한', async () => {
    expect((await queryPage(repo, { where: [{ field: 'price', op: 'gte', value: 100 }], size: 100 }, scope)).total).toBe(3);
    expect((await queryPage(repo, { where: [{ field: 'price', op: 'lte', value: 100 }], size: 100 }, scope)).total).toBe(3);
  });

  it('like — 대소문자 구분 부분일치(패턴은 호출자가 만든다)', async () => {
    expect(await namesWhere({ field: 'name', op: 'like', value: '%App%' })).toEqual(['Apple']);
  });

  it('ilike — 대소문자 무시 부분일치', async () => {
    expect(await namesWhere({ field: 'name', op: 'ilike', value: '%app%' })).toEqual(['Apple', 'apple']);
  });

  it('in — 다중 값 중 하나', async () => {
    expect(await namesWhere({ field: 'name', op: 'in', value: ['Apple', 'Banana'] })).toEqual([
      'Apple',
      'Banana',
    ]);
  });

  it('between — [lo,hi] 폐구간', async () => {
    expect(await namesWhere({ field: 'price', op: 'between', value: [60, 140] })).toEqual([
      'Apple',
      'Cherry',
    ]);
  });

  it('isNull — 값이 비어있는 행', async () => {
    expect(await namesWhere({ field: 'note', op: 'isNull' })).toEqual(['Cherry', 'apple']);
  });

  it('gt / lt — 엄격 상·하한(경계 제외)', async () => {
    expect(await namesWhere({ field: 'price', op: 'gt', value: 100 })).toEqual(['Banana']);
    expect(await namesWhere({ field: 'price', op: 'lt', value: 100 })).toEqual(['apple']);
  });

  it('notLike / notIlike — 패턴의 보(case 구분·무시)', async () => {
    expect(await namesWhere({ field: 'name', op: 'notLike', value: '%pp%' })).toEqual(['Banana', 'Cherry']);
    expect(await namesWhere({ field: 'name', op: 'notIlike', value: '%apple%' })).toEqual(['Banana', 'Cherry']);
  });

  it('notIn — 집합의 보', async () => {
    expect(await namesWhere({ field: 'name', op: 'notIn', value: ['Apple', 'Banana'] })).toEqual([
      'Cherry',
      'apple',
    ]);
  });

  it('notBetween — 폐구간의 보', async () => {
    expect(await namesWhere({ field: 'price', op: 'notBetween', value: [60, 140] })).toEqual([
      'Banana',
      'apple',
    ]);
  });

  it('isNotNull — 값이 있는 행', async () => {
    expect(await namesWhere({ field: 'note', op: 'isNotNull' })).toEqual(['Apple', 'Banana']);
  });

  /** 트리 where 로 한 페이지 — 매칭된 name 들을 정렬해 돌려준다. */
  const namesTree = async (where: WhereNode<QWidgetOrmEntity>): Promise<string[]> => {
    const page = await queryPage(repo, { where, size: 100 }, scope);
    return page.items.map((row) => row.name).sort();
  };

  it('AND 그룹(명시) — 모든 자식 충족', async () => {
    expect(
      await namesTree({ and: [{ field: 'price', op: 'gte', value: 100 }, { field: 'note', op: 'isNotNull' }] }),
    ).toEqual(['Apple', 'Banana']);
  });

  it('AND 그룹 — 같은 컬럼 양쪽 범위가 모두 적용된다(폐구간)', async () => {
    expect(
      await namesTree({ and: [{ field: 'price', op: 'gte', value: 60 }, { field: 'price', op: 'lte', value: 140 }] }),
    ).toEqual(['Apple', 'Cherry']);
  });

  it('OR 그룹 — 자식 중 하나라도 충족', async () => {
    expect(
      await namesTree({ or: [{ field: 'name', op: 'eq', value: 'Cherry' }, { field: 'price', op: 'lt', value: 60 }] }),
    ).toEqual(['Cherry', 'apple']);
  });

  it('중첩 AND∘OR — price 하한 AND (note=red OR note=yellow)', async () => {
    expect(
      await namesTree({
        and: [
          { field: 'price', op: 'gte', value: 100 },
          { or: [{ field: 'note', op: 'eq', value: 'red' }, { field: 'note', op: 'eq', value: 'yellow' }] },
        ],
      }),
    ).toEqual(['Apple', 'Banana']);
  });

  it('빈 그룹 평탄화 — 조건이 사라지면 전체 조회(무효 WHERE () 없음)', async () => {
    const page = await queryPage(repo, { where: { and: [] }, size: 100 }, scope);
    expect(page.total).toBe(4);
  });

  it('단일 자식 그룹 평탄화 — 단건 조건과 동일 결과', async () => {
    expect(await namesTree({ or: [{ field: 'name', op: 'eq', value: 'Banana' }] })).toEqual(['Banana']);
  });

  it('updateRows — OR 트리로 다건을 한 번에 수정(타 테넌트 불변)', async () => {
    await updateRows(
      repo,
      { or: [{ field: 'name', op: 'eq', value: 'Apple' }, { field: 'name', op: 'eq', value: 'apple' }] },
      { price: 0 },
      scope,
    );
    const zeroed = await queryPage(repo, { where: [{ field: 'price', op: 'eq', value: 0 }], size: 100 }, scope);
    expect(zeroed.total).toBe(2);
    // 타 테넌트 Apple(price 999)은 스코프 밖이라 그대로다.
    const other = await queryPage(repo, { size: 100 }, { domainId: OTHER_TENANT });
    expect(other.items[0].price).toBe(999);
  });

  it('deleteRows — OR 트리로 다건 삭제', async () => {
    await deleteRows(
      repo,
      { or: [{ field: 'name', op: 'eq', value: 'Apple' }, { field: 'name', op: 'eq', value: 'Banana' }] },
      scope,
    );
    expect((await namesWhere()).sort()).toEqual(['Cherry', 'apple']);
  });

  it('날짜 컬럼은 Date 바인딩으로 직접 비교한다(gte)', async () => {
    const page = await queryPage(
      repo,
      { where: [{ field: 'bornAt', op: 'gte', value: new Date('2021-06-01T00:00:00Z') }], size: 100 },
      scope,
    );
    expect(page.items.map((row) => row.name)).toEqual(['Banana']);
  });

  it('복합 정렬 — price desc 후 동률은 name asc', async () => {
    const page = await queryPage(
      repo,
      { orderBy: [{ field: 'price', dir: 'desc' }, { field: 'name', dir: 'asc' }], size: 100 },
      scope,
    );
    expect(page.items.map((row) => row.name)).toEqual(['Banana', 'Apple', 'Cherry', 'apple']);
  });

  it('페이지 clamp — 초과 page 는 마지막 페이지 슬라이스(빈 결과 아님)', async () => {
    const page = await queryPage(repo, { orderBy: [{ field: 'id', dir: 'asc' }], page: 99, size: 2 }, scope);
    expect(page.total).toBe(4);
    expect(page.items).toHaveLength(2);
  });

  it('테넌트 격리 — 스코프 밖 테넌트 행은 안 보인다', async () => {
    expect((await queryPage(repo, { size: 100 }, { domainId: TENANT })).total).toBe(4);
    expect((await queryPage(repo, { size: 100 }, { domainId: OTHER_TENANT })).total).toBe(1);
  });

  it('인젝션 방어 — 악성 값은 바인딩돼 0행·무오류, 테이블 보존', async () => {
    const evil = "%'; DROP TABLE q_widgets; --%";
    const page = await queryPage(repo, { where: [{ field: 'name', op: 'ilike', value: evil }], size: 100 }, scope);
    expect(page.total).toBe(0);
    // 테이블이 살아있는지 = 픽스처가 그대로 조회되는지로 확인.
    expect((await queryPage(repo, { size: 100 }, scope)).total).toBe(4);
  });

  it('insertRows — 스코프 병합 batch insert', async () => {
    await insertRows(repo, [{ name: 'New', price: 5, note: null }], scope);
    const page = await queryPage(repo, { where: [{ field: 'name', op: 'eq', value: 'New' }], size: 10 }, scope);
    expect(page.total).toBe(1);
    expect(page.items[0].domainId).toBe(TENANT);
  });

  it('updateRows — 식별 조건+스코프로 부분 수정', async () => {
    const target = await queryOne(repo, [{ field: 'name', op: 'eq', value: 'Banana' }], scope);
    await updateRows(repo, [{ field: 'id', op: 'eq', value: target!.id }], { price: 7 }, scope);
    const after = await queryOne(repo, [{ field: 'name', op: 'eq', value: 'Banana' }], scope);
    expect(after!.price).toBe(7);
  });

  it('deleteRows — id in() 다건 삭제', async () => {
    const all = await queryPage(repo, { size: 100 }, scope);
    const ids = all.items.map((row) => row.id);
    await deleteRows(repo, [{ field: 'id', op: 'in', value: ids }], scope);
    expect((await queryPage(repo, { size: 100 }, scope)).total).toBe(0);
  });

  it('upsertRows — 같은 충돌키 두 번이면 한 행만(멱등)·값은 갱신', async () => {
    await upsertRows(repo, [{ name: 'Up', price: 1, note: null }], ['domainId', 'name'], scope);
    await upsertRows(repo, [{ name: 'Up', price: 2, note: null }], ['domainId', 'name'], scope);
    const page = await queryPage(repo, { where: [{ field: 'name', op: 'eq', value: 'Up' }], size: 10 }, scope);
    expect(page.total).toBe(1);
    expect(page.items[0].price).toBe(2);
  });
});
