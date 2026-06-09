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
import { Condition, QuerySpec, RefSpec, Scope, Sort, WhereNode } from './query-spec';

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
 * raw SQL 에 식별자(테이블·컬럼·별칭)를 직접 끼워 넣는 유일 지점의 안전 가드 — 값은 전부 바인딩되지만
 * 참조 메타의 이름은 SQL 토큰으로 들어가므로 안전 패턴만 통과시킨다(인젝션 0). 어긋나면 잘못된 SQL 을
 * 조용히 만들지 않고 무엇을 고칠지 알 수 있게 던진다.
 */
const SAFE_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
function assertSafeIdentifier(name: string): string {
  if (!SAFE_IDENTIFIER.test(name)) {
    throw new Error(`안전하지 않은 SQL 식별자 '${name}' — 참조 메타의 테이블/컬럼 이름을 확인하세요.`);
  }
  return name;
}

/** 본 컬럼명 → 참조 명세+인덱스 룩업 — where/orderBy 의 field 가 참조 컬럼이면 표시 표현식으로 치환한다. */
function refIndex(refs: RefSpec[]): Map<string, { ref: RefSpec; index: number }> {
  const map = new Map<string, { ref: RefSpec; index: number }>();
  refs.forEach((ref, index) => map.set(ref.column, { ref, index }));
  return map;
}

/** 참조측을 본 행과 같은 스코프(테넌트)로 좁히는 SQL 조각 + 바인딩 — 키는 식별자, 값은 파라미터. */
function refScopeSql(
  alias: string,
  scope: Scope,
  paramPrefix: string,
): { sql: string; params: ObjectLiteral } {
  const params: ObjectLiteral = {};
  let sql = '';
  Object.keys(scope).forEach((key, k) => {
    const param = `${paramPrefix}_${k}`;
    sql += ` AND ${alias}.${assertSafeIdentifier(key)} = :${param}`;
    params[param] = scope[key];
  });
  return { sql, params };
}

/**
 * 배열 참조 본 컬럼의 ::jsonb 가드 — text 가 '['(앞 공백 허용)로 시작하는 JSON 배열일 때만 캐스팅하고,
 * 아니면 빈 배열로 흡수한다. invalid·null·빈 문자열이 섞여도 string_agg·EXISTS 가 폭발하지 않게 한다.
 */
function arrayGuard(colPath: string): string {
  return `CASE WHEN ${colPath} ~ '^\\s*\\[' THEN ${colPath}::jsonb ELSE '[]'::jsonb END`;
}

/** 배열 참조 상관 서브쿼리의 테이블·별칭·매칭 골격(표시·검색이 공유) — 가드된 배열 원소가 참조키와 같은 행. */
function arrayCorrelation(ref: RefSpec, index: number): { table: string; alias: string; member: string } {
  const table = assertSafeIdentifier(ref.refTable);
  const alias = `a${index}`;
  const value = assertSafeIdentifier(ref.valueField);
  const column = assertSafeIdentifier(ref.column);
  // 본 행 배열의 각 원소(text)가 참조측 매칭 컬럼과 같은 참조 행을 고른다(상관 서브쿼리).
  const member = `${alias}.${value} = ANY(SELECT jsonb_array_elements_text(${arrayGuard(`${ALIAS}.${column}`)}))`;
  return { table, alias, member };
}

/**
 * 단일 참조의 표시 — leftJoin + 표시 컬럼 addSelect. ON 은 본 컬럼=참조키 + 스코프(테넌트) 일치.
 * value_field 가 스코프 내 unique 라 본 테이블 행이 증식하지 않아 getCount·페이징이 정확하다.
 */
function applySingleDisplay<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  ref: RefSpec,
  scope: Scope,
  index: number,
): void {
  const j = `ref${index}`;
  const table = assertSafeIdentifier(ref.refTable);
  const value = assertSafeIdentifier(ref.valueField);
  const display = assertSafeIdentifier(ref.displayField);
  const alias = assertSafeIdentifier(ref.displayAlias);
  const column = assertSafeIdentifier(ref.column);
  const { sql: scopeSql, params } = refScopeSql(j, scope, `ref_${index}`);
  qb.leftJoin(table, j, `${j}.${value} = ${ALIAS}.${column}${scopeSql}`, params);
  qb.addSelect(`${j}.${display}`, alias);
}

/**
 * 배열 참조의 표시 — 상관 스칼라 서브쿼리를 addSelect 한다. 가드된 JSON 배열 원소와 매칭되는 참조 행들의
 * 표시 컬럼을 콤마로 이어(string_agg) 한 문자열로 싣는다. 스코프 파라미터를 바인딩한다(조인 없음 → count 무영향).
 */
function applyArrayDisplay<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  ref: RefSpec,
  scope: Scope,
  index: number,
): void {
  const display = assertSafeIdentifier(ref.displayField);
  const alias = assertSafeIdentifier(ref.displayAlias);
  const { table, alias: a, member } = arrayCorrelation(ref, index);
  const { sql: scopeSql, params } = refScopeSql(a, scope, `arr_${index}`);
  const sub =
    `(SELECT string_agg(${a}.${display}, ', ' ORDER BY ${a}.${display}) ` +
    `FROM ${table} ${a} WHERE ${member}${scopeSql})`;
  qb.addSelect(sub, alias);
  // addSelect 는 파라미터 인자가 없어 표시 서브쿼리의 스코프 값을 직접 바인딩한다(EXISTS 검색이 같은 이름 참조).
  Object.entries(params).forEach(([key, value]) => qb.setParameter(key, value));
}

/** 단일 참조 검색 조각 — 조인 별칭.표시 ILIKE(조인이 이미 스코프됨). 값은 바인딩. */
function singleSearchSql(ref: RefSpec, index: number, qParam: string): string {
  return `ref${index}.${assertSafeIdentifier(ref.displayField)} ILIKE :${qParam}`;
}

/** 배열 참조 검색 조각 — 배열 원소가 가리키는 참조 행 중 표시명이 부분일치하는 게 있으면 매칭(EXISTS). */
function arraySearchSql(ref: RefSpec, index: number, qParam: string, scope: Scope): string {
  const display = assertSafeIdentifier(ref.displayField);
  const { table, alias: a, member } = arrayCorrelation(ref, index);
  const { sql: scopeSql } = refScopeSql(a, scope, `arr_${index}`); // 스코프 값은 표시 addSelect 가 이미 바인딩.
  return `EXISTS (SELECT 1 FROM ${table} ${a} WHERE ${member}${scopeSql} AND ${a}.${display} ILIKE :${qParam})`;
}

/**
 * 참조 갈래별 SQL 조립 전략 레지스트리 — 새 갈래는 분기 추가가 아니라 이 맵에 항목을 더한다(§데이터 주도).
 * applyDisplay=표시 컬럼을 qb 에 단다, searchSql=참조 컬럼 검색 leaf 의 WHERE 조각(값은 호출부가 바인딩).
 */
const REF_KIND: Record<
  RefSpec['kind'],
  {
    applyDisplay(qb: SelectQueryBuilder<ObjectLiteral>, ref: RefSpec, scope: Scope, index: number): void;
    searchSql(ref: RefSpec, index: number, qParam: string, scope: Scope): string;
  }
> = {
  single: { applyDisplay: applySingleDisplay, searchSql: (ref, index, qParam) => singleSearchSql(ref, index, qParam) },
  array: { applyDisplay: applyArrayDisplay, searchSql: arraySearchSql },
};

/**
 * 정규화된 노드를 참조 인지 조건으로 바꾼다 — 참조 컬럼 leaf 는 갈래별 표시명 검색 조각(단일=조인 ILIKE,
 * 배열=EXISTS ILIKE), 그 밖의 leaf 는 기존 FindOperator 객체리터럴. 별칭·컬럼만 식별자, 검색 값은 바인딩된다.
 */
function nodeToCriteriaRefs<T>(
  node: WhereNode<T>,
  refs: Map<string, { ref: RefSpec; index: number }>,
  scope: Scope,
  counter: { n: number },
): ObjectLiteral | Brackets {
  if (isLeaf(node)) {
    const entry = refs.get(node.field);
    if (entry) {
      const qParam = `refq_${counter.n++}`;
      const sql = REF_KIND[entry.ref.kind].searchSql(entry.ref, entry.index, qParam, scope);
      return new Brackets((qb) => qb.where(sql, { [qParam]: node.value }));
    }
    return { [node.field]: toFindOperator(node.op, node.value) };
  }
  const isAnd = 'and' in node;
  const children = 'and' in node ? node.and : node.or;
  return new Brackets((qb) => {
    children.forEach((child, index) => {
      const criteria = nodeToCriteriaRefs(child, refs, scope, counter);
      if (index === 0) qb.where(criteria);
      else if (isAnd) qb.andWhere(criteria);
      else qb.orWhere(criteria);
    });
  });
}

/** 참조 경로의 where 적용 — 트리는 참조 인지 변환, 스코프는 최상위 andWhere 병합(비참조 경로와 동형). */
function applyWhereRefs<T>(
  qb: WhereExpressionBuilder,
  where: Condition<T>[] | WhereNode<T> | undefined,
  scope: Scope,
  refs: Map<string, { ref: RefSpec; index: number }>,
): void {
  const node = normalizeWhere(where);
  const hasScope = Object.keys(scope).length > 0;
  const counter = { n: 0 };
  if (node) {
    qb.where(nodeToCriteriaRefs(node, refs, scope, counter));
    if (hasScope) qb.andWhere(scope);
  } else if (hasScope) {
    qb.where(scope);
  }
}

/** 참조 경로의 정렬 — 참조 컬럼은 표시 별칭(단일=조인 표시·배열=string_agg) 기준, 그 밖은 본 테이블 컬럼 기준. */
function applyOrderRefs<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  sorts: Sort<T>[],
  refs: Map<string, { ref: RefSpec; index: number }>,
): void {
  sorts.forEach((sort, index) => {
    const entry = refs.get(sort.field);
    // 참조 컬럼은 addSelect 한 표시 별칭으로 정렬한다 — 조인 컬럼 직접 정렬은 페이징 distinct 래퍼와 충돌.
    const path = entry ? assertSafeIdentifier(entry.ref.displayAlias) : `${ALIAS}.${sort.field}`;
    const dir = sort.dir === 'desc' ? 'DESC' : 'ASC';
    if (index === 0) qb.orderBy(path, dir);
    else qb.addOrderBy(path, dir);
  });
}

/** raw 가상 컬럼(표시값)을 같은 순서의 엔티티에 인라인한다 — 미매칭(참조 부재·null 키)은 null 폴백. */
function mergeDisplays<T extends ObjectLiteral>(
  entity: T,
  rawRow: ObjectLiteral | undefined,
  refs: RefSpec[],
): T {
  for (const ref of refs) {
    (entity as ObjectLiteral)[ref.displayAlias] = rawRow?.[ref.displayAlias] ?? null;
  }
  return entity;
}

/**
 * 한 페이지를 SQL 로 조회한다 — getCount 로 총건수·마지막 페이지를 구해 요청 page 를 [1,lastPage] 로
 * clamp 한 뒤 해당 슬라이스만 가져온다(초과 page 는 마지막 페이지를 돌려준다 — 빈 결과 아님).
 *
 * refs 가 비면 단일 테이블 경로(getMany) 그대로다. 참조 메타가 있으면 갈래별로 표시 컬럼을 가상 컬럼으로
 * 싣고(단일=leftJoin·배열=상관 string_agg 서브쿼리, 둘 다 getRawAndEntities), 참조 컬럼 검색·정렬을 표시
 * 표현식으로 치환한 뒤 응답 행에 `col__display` 를 인라인한다.
 */
export async function queryPage<T extends ObjectLiteral>(
  repo: Repository<T>,
  spec: QuerySpec<T>,
  scope: Scope = {},
  refs: RefSpec[] = [],
): Promise<GridPage<T>> {
  const qb = repo.createQueryBuilder(ALIAS);
  const size = positiveIntOr(spec.size, DEFAULT_PAGE_SIZE);

  if (refs.length === 0) {
    applyWhere(qb, spec.where, scope);
    applyOrder(qb, spec.orderBy ?? []);
    const total = await qb.getCount();
    const lastPage = Math.max(1, Math.ceil(total / size));
    const page = Math.min(positiveIntOr(spec.page, 1), lastPage);
    const items = await qb.skip((page - 1) * size).take(size).getMany();
    return { items, total };
  }

  refs.forEach((ref, index) =>
    REF_KIND[ref.kind].applyDisplay(qb as SelectQueryBuilder<ObjectLiteral>, ref, scope, index),
  );
  const bindings = refIndex(refs);
  applyWhereRefs(qb, spec.where, scope, bindings);
  applyOrderRefs(qb, spec.orderBy ?? [], bindings);
  const total = await qb.getCount();
  const lastPage = Math.max(1, Math.ceil(total / size));
  const page = Math.min(positiveIntOr(spec.page, 1), lastPage);
  const { entities, raw } = await qb.skip((page - 1) * size).take(size).getRawAndEntities();
  const items = entities.map((entity, i) => mergeDisplays(entity, raw[i], refs));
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
