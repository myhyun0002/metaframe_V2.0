import {
  Brackets,
  ObjectLiteral,
  Repository,
  SelectQueryBuilder,
  WhereExpressionBuilder,
} from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { GridPage } from './grid-query';
import { toFindOperator } from './operators';
import { Condition, QuerySpec, Scope, Sort, WhereNode } from './query-spec';

/**
 * SQL 푸시다운 실행기 — QuerySpec(코드 API 선언)을 TypeORM QueryBuilder 위에서 실제 SQL 로 실행한다.
 *
 * 무엇: queryPage(검색·정렬·페이징)·queryOne(단건)·insert/update/delete/upsert(쓰기)를 한 경로로 수행한다.
 *       모든 WHERE 해석은 재귀 트리 변환기(condition→FindOperator 객체리터럴, and/or 그룹→Brackets)를
 *       거쳐 QueryBuilder 로 흐른다. 컬럼은 엔티티 프로퍼티명(또는 동적 EntitySchema 컬럼명)으로만
 *       참조하고 값은 전부 파라미터 바인딩이라 SQL 인젝션 표면이 없다.
 * 역할: 정적 DataSource repo·동적 EntitySchema repo 가 둘 다 Repository<T> 라 같은 코드가 돈다.
 *       테넌트 스코프(domain_id 등)는 호출자가 scope 로 주입하고 실행기가 최상위 andWhere 로 병합한다
 *       — 실행기는 TenantContext 를 모른다(경계 보존). 빈/단일 자식 그룹은 평탄화해 무효 SQL 을 막는다.
 */

/** 기본 페이지 크기 — 매퍼가 size 를 항상 채우지만 누락 시의 방어적 폴백. */
const DEFAULT_PAGE_SIZE = 20;

/** QueryBuilder 별칭 — 정렬 키를 별칭.프로퍼티명으로 적어 TypeORM 이 컬럼으로 해석하게 한다. */
const ALIAS = 'e';

/** 양의 정수면 그대로, 아니면 fallback. 0·음수·소수·NaN 을 걸러낸다. */
function positiveIntOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : fallback;
}

/** 노드가 단일 조건(leaf)인지 — and/or 그룹이 아니면 leaf 다. */
function isLeaf<T>(node: WhereNode<T>): node is Condition<T> {
  return !('and' in node) && !('or' in node);
}

/**
 * 조건 트리를 정규화한다 — Condition[] 은 암묵 AND 그룹으로 승격하고, 빈 그룹은 드롭, 단일 자식 그룹은
 * 평탄화한다. 결과가 없으면(조건 전무) undefined. 이 평탄화가 무효 SQL(WHERE ())을 원천 차단한다.
 */
export function normalizeWhere<T>(
  where: Condition<T>[] | WhereNode<T> | undefined,
): WhereNode<T> | undefined {
  if (where === undefined) return undefined;
  if (Array.isArray(where)) {
    return where.length === 0 ? undefined : normalizeNode<T>({ and: where });
  }
  return normalizeNode(where);
}

/** 한 노드를 재귀 정규화한다 — 그룹은 자식을 정규화·드롭한 뒤 빈/단일 자식을 평탄화한다. */
function normalizeNode<T>(node: WhereNode<T>): WhereNode<T> | undefined {
  if (isLeaf(node)) return node;
  const isAnd = 'and' in node;
  const children = ('and' in node ? node.and : node.or)
    .map((child) => normalizeNode(child))
    .filter((child): child is WhereNode<T> => child !== undefined);
  if (children.length === 0) return undefined;
  if (children.length === 1) return children[0];
  return isAnd ? { and: children } : { or: children };
}

/**
 * 정규화된 노드를 QueryBuilder 가 받는 조건으로 바꾼다 — leaf 는 FindOperator 객체리터럴, and/or
 * 그룹은 자식들을 andWhere/orWhere 로 묶은 Brackets. 컬럼은 프로퍼티명, 비교는 FindOperator 뿐이다.
 */
function nodeToCriteria<T>(node: WhereNode<T>): ObjectLiteral | Brackets {
  if (isLeaf(node)) {
    return { [node.field]: toFindOperator(node.op, node.value) };
  }
  const isAnd = 'and' in node;
  const children = 'and' in node ? node.and : node.or;
  return new Brackets((qb) => {
    children.forEach((child, index) => {
      const criteria = nodeToCriteria(child);
      if (index === 0) qb.where(criteria);
      else if (isAnd) qb.andWhere(criteria);
      else qb.orWhere(criteria);
    });
  });
}

/**
 * where 트리와 스코프를 QueryBuilder 에 적용한다 — 트리를 최상위 where 로, 스코프(테넌트 등)는 최상위
 * andWhere 로 병합한다(덮어쓰기 방지·테넌트 격리). 조건도 스코프도 없으면 .where 를 호출하지 않는다(전체 조회).
 */
function applyWhere<T>(
  qb: WhereExpressionBuilder,
  where: Condition<T>[] | WhereNode<T> | undefined,
  scope: Scope,
): void {
  const node = normalizeWhere(where);
  const hasScope = Object.keys(scope).length > 0;
  if (node) {
    qb.where(nodeToCriteria(node));
    if (hasScope) qb.andWhere(scope);
  } else if (hasScope) {
    qb.where(scope);
  }
}

/** 정렬 키 목록을 QueryBuilder order 로 — 배열 순서가 곧 복합 정렬 우선순위다(별칭.프로퍼티명). */
function applyOrder<T extends ObjectLiteral>(qb: SelectQueryBuilder<T>, sorts: Sort<T>[]): void {
  sorts.forEach((sort, index) => {
    const path = `${ALIAS}.${sort.field}`;
    const dir = sort.dir === 'desc' ? 'DESC' : 'ASC';
    if (index === 0) qb.orderBy(path, dir);
    else qb.addOrderBy(path, dir);
  });
}

/**
 * 한 페이지를 SQL 로 조회한다 — getCount 로 총건수·마지막 페이지를 구해 요청 page 를 [1,lastPage] 로
 * clamp 한 뒤 해당 슬라이스만 getMany 한다(초과 page 는 마지막 페이지를 돌려준다 — 빈 결과 아님).
 */
export async function queryPage<T extends ObjectLiteral>(
  repo: Repository<T>,
  spec: QuerySpec<T>,
  scope: Scope = {},
): Promise<GridPage<T>> {
  const qb = repo.createQueryBuilder(ALIAS);
  applyWhere(qb, spec.where, scope);
  applyOrder(qb, spec.orderBy ?? []);
  const size = positiveIntOr(spec.size, DEFAULT_PAGE_SIZE);
  const total = await qb.getCount();
  const lastPage = Math.max(1, Math.ceil(total / size));
  const page = Math.min(positiveIntOr(spec.page, 1), lastPage);
  const items = await qb.skip((page - 1) * size).take(size).getMany();
  return { items, total };
}

/** 식별 조건+스코프로 1건을 조회한다 — 없으면 null. */
export async function queryOne<T extends ObjectLiteral>(
  repo: Repository<T>,
  idConditions: Condition<T>[] | WhereNode<T>,
  scope: Scope = {},
): Promise<T | null> {
  const qb = repo.createQueryBuilder(ALIAS);
  applyWhere(qb, idConditions, scope);
  return qb.getOne();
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

/** 식별 조건+스코프에 해당하는 행을 부분 수정한다 — 보낸 값만 덮는다(where 트리 가능). */
export async function updateRows<T extends ObjectLiteral>(
  repo: Repository<T>,
  idConditions: Condition<T>[] | WhereNode<T>,
  values: Record<string, unknown>,
  scope: Scope = {},
): Promise<void> {
  const qb = repo.createQueryBuilder().update().set(values as QueryDeepPartialEntity<T>);
  applyWhere(qb, idConditions, scope);
  await qb.execute();
}

/** 식별 조건+스코프에 해당하는 행을 삭제한다 — id in() 다건 삭제는 in 토큰으로 표현한다(where 트리 가능). */
export async function deleteRows<T extends ObjectLiteral>(
  repo: Repository<T>,
  idConditions: Condition<T>[] | WhereNode<T>,
  scope: Scope = {},
): Promise<void> {
  const qb = repo.createQueryBuilder().delete();
  applyWhere(qb, idConditions, scope);
  await qb.execute();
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
