import {
  FindOptionsOrder,
  FindOptionsWhere,
  ObjectLiteral,
  Repository,
} from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { GridPage } from './grid-query';
import { toFindOperator } from './operators';
import { Condition, QuerySpec, Scope, Sort } from './query-spec';

/**
 * SQL 푸시다운 실행기 — QuerySpec(코드 API 선언)을 TypeORM Repository 위에서 실제 SQL 로 실행한다.
 *
 * 무엇: queryPage(검색·정렬·페이징)·queryOne(단건)·insert/update/delete/upsert(쓰기)를
 *       FindOperator+find/count/save/update/delete/upsert 로 수행한다. 컬럼은 엔티티 프로퍼티명(또는
 *       동적 EntitySchema 컬럼명)으로만 참조하고 값은 전부 파라미터 바인딩이라 SQL 인젝션 표면이 없다.
 * 역할: 정적 DataSource repo·동적 EntitySchema repo 가 둘 다 Repository<T> 라 같은 코드가 돈다.
 *       테넌트 스코프(domain_id 등)는 호출자가 scope 로 주입하고 실행기가 where·insert/update 에
 *       병합한다 — 실행기는 TenantContext 를 모른다(경계 보존).
 */

/** 기본 페이지 크기 — 매퍼가 size 를 항상 채우지만 누락 시의 방어적 폴백. */
const DEFAULT_PAGE_SIZE = 20;

/** 양의 정수면 그대로, 아니면 fallback. 0·음수·소수·NaN 을 걸러낸다. */
function positiveIntOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : fallback;
}

/** 조건 목록을 FindOperator where 로 — 스코프를 마지막에 병합해 테넌트 격리를 보장한다(덮어쓰기 방지). */
function buildWhere<T extends ObjectLiteral>(
  conditions: Condition<T>[],
  scope: Scope,
): FindOptionsWhere<T> {
  const where: Record<string, unknown> = {};
  for (const condition of conditions) {
    where[condition.field] = toFindOperator(condition.op, condition.value);
  }
  return { ...where, ...scope } as FindOptionsWhere<T>;
}

/** 정렬 키 목록을 TypeORM order 객체로 — 배열 순서가 곧 복합 정렬 우선순위다. */
function buildOrder<T extends ObjectLiteral>(sorts: Sort<T>[]): FindOptionsOrder<T> {
  const order: Record<string, 'ASC' | 'DESC'> = {};
  for (const sort of sorts) {
    order[sort.field] = sort.dir === 'desc' ? 'DESC' : 'ASC';
  }
  return order as FindOptionsOrder<T>;
}

/**
 * 한 페이지를 SQL 로 조회한다 — count 로 총건수·마지막 페이지를 구해 요청 page 를 [1,lastPage] 로
 * clamp 한 뒤 해당 슬라이스만 find 한다(초과 page 는 마지막 페이지를 돌려준다 — 빈 결과 아님).
 */
export async function queryPage<T extends ObjectLiteral>(
  repo: Repository<T>,
  spec: QuerySpec<T>,
  scope: Scope = {},
): Promise<GridPage<T>> {
  const where = buildWhere(spec.where ?? [], scope);
  const order = buildOrder(spec.orderBy ?? []);
  const size = positiveIntOr(spec.size, DEFAULT_PAGE_SIZE);
  const total = await repo.count({ where });
  const lastPage = Math.max(1, Math.ceil(total / size));
  const page = Math.min(positiveIntOr(spec.page, 1), lastPage);
  const items = await repo.find({ where, order, skip: (page - 1) * size, take: size });
  return { items, total };
}

/** 식별 조건+스코프로 1건을 조회한다 — 없으면 null. */
export async function queryOne<T extends ObjectLiteral>(
  repo: Repository<T>,
  idConditions: Condition<T>[],
  scope: Scope = {},
): Promise<T | null> {
  return repo.findOne({ where: buildWhere(idConditions, scope) });
}

/** 행들을 batch 로 insert 한다 — 각 행에 스코프(테넌트 등)를 병합한다. 저장된 행을 돌려준다. */
export async function insertRows<T extends ObjectLiteral>(
  repo: Repository<T>,
  rows: Record<string, unknown>[],
  scope: Scope = {},
): Promise<T[]> {
  const scoped = rows.map((row) => ({ ...row, ...scope }));
  return repo.save(scoped as never[]);
}

/** 식별 조건+스코프에 해당하는 행을 부분 수정한다 — 보낸 값만 덮는다. */
export async function updateRows<T extends ObjectLiteral>(
  repo: Repository<T>,
  idConditions: Condition<T>[],
  values: Record<string, unknown>,
  scope: Scope = {},
): Promise<void> {
  await repo.update(
    buildWhere(idConditions, scope),
    values as QueryDeepPartialEntity<T>,
  );
}

/** 식별 조건+스코프에 해당하는 행을 삭제한다 — id in() 다건 삭제는 in 토큰으로 표현한다. */
export async function deleteRows<T extends ObjectLiteral>(
  repo: Repository<T>,
  idConditions: Condition<T>[],
  scope: Scope = {},
): Promise<void> {
  await repo.delete(buildWhere(idConditions, scope));
}

/** 충돌 컬럼 기준 upsert(멱등) — 같은 입력을 두 번 넣어도 한 행만 남는다. 각 행에 스코프를 병합한다. */
export async function upsertRows<T extends ObjectLiteral>(
  repo: Repository<T>,
  rows: Record<string, unknown>[],
  conflictColumns: (keyof T & string)[],
  scope: Scope = {},
): Promise<void> {
  const scoped = rows.map((row) => ({ ...row, ...scope }));
  await repo.upsert(scoped as QueryDeepPartialEntity<T>[], conflictColumns);
}
