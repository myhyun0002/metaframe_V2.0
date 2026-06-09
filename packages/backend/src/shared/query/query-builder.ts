import { ObjectLiteral, Repository } from 'typeorm';
import { GridPage } from './grid-query';
import {
  deleteRows,
  insertRows,
  queryAggregate,
  queryOne,
  queryPage,
  updateRows,
  upsertRows,
} from './query-runner';
import {
  AggregateItem,
  AggregateRow,
  AggregateSort,
  Condition,
  HavingCondition,
  HavingNode,
  QueryOp,
  Scope,
  Sort,
  WhereNode,
} from './query-spec';

/**
 * 타입드 플루언트 쿼리 빌더(정적 엔티티 전용) — 컬럼을 타입 안전한 변수로 두고 raw 문자열·비교기호
 * 없이 모든 쿼리(16 연산자·AND/OR 중첩·복합 정렬·CRUD)를 표현하는 파사드.
 *
 * 무엇: queryFor(repo, scope) 진입점 + Proxy 컬럼 접근자 c(런타임 키 캡처) + and()/or() 자유함수 +
 *       ColumnRef 의 16 연산자/정렬 메서드. .where/.orderBy 로 조립한 선언을 page/one/CRUD 터미널이
 *       QuerySpec 으로 모아 기존 실행기 함수(query-runner)에 그대로 위임한다 — 로직 중복 0.
 * 역할: 빌더는 타입 강제(값 타입을 컬럼 타입으로, like 계열은 문자열 컬럼 한정)만 더하는 얇은 층이다.
 *       실제 SQL 생성·테넌트 스코프 병합·페이지 clamp 는 전부 실행기 한 곳에서 일어난다(단일 경로).
 *       동적 엔티티는 컴파일 타입이 없어 비대상 — 문자열 키 WhereNode IR 을 직접 구성한다.
 */

/** 컬럼 식별자를 ColumnRef 에 숨겨 싣는 키 — upsert 충돌 컬럼 추출에만 쓰고 공개 표면엔 노출하지 않는다. */
const FIELD = Symbol('field');

/** 한 컬럼에 건 연산자/정렬 메서드 — 값 타입을 컬럼 타입 T[K]로 강제한다(like 계열은 문자열 컬럼 한정). */
export interface ColumnRef<T, K extends keyof T & string> {
  eq(value: T[K]): Condition<T>;
  ne(value: T[K]): Condition<T>;
  gt(value: T[K]): Condition<T>;
  gte(value: T[K]): Condition<T>;
  lt(value: T[K]): Condition<T>;
  lte(value: T[K]): Condition<T>;
  /** 부분일치 패턴(대소문자 구분) — 문자열 컬럼에서만. %v% 는 호출자가 만든다. */
  like(value: T[K] & string): Condition<T>;
  /** 부분일치 패턴(대소문자 무시) — 문자열 컬럼에서만. */
  ilike(value: T[K] & string): Condition<T>;
  notLike(value: T[K] & string): Condition<T>;
  notIlike(value: T[K] & string): Condition<T>;
  in(values: T[K][]): Condition<T>;
  notIn(values: T[K][]): Condition<T>;
  between(range: [T[K], T[K]]): Condition<T>;
  notBetween(range: [T[K], T[K]]): Condition<T>;
  isNull(): Condition<T>;
  isNotNull(): Condition<T>;
  /** 오름차순 정렬 키. */
  asc(): Sort<T>;
  /** 내림차순 정렬 키. */
  desc(): Sort<T>;
}

/** Proxy 컬럼 접근자 형상 — 엔티티의 모든 프로퍼티명을 ColumnRef 로 노출한다. */
export type Columns<T> = { [K in keyof T & string]: ColumnRef<T, K> };

/** 한 컬럼명에 묶인 ColumnRef 를 만든다 — 각 메서드는 leaf Condition 또는 Sort 를 반환한다. */
function makeColumnRef<T extends ObjectLiteral, K extends keyof T & string>(
  field: K,
): ColumnRef<T, K> {
  const cond = (op: QueryOp, value?: unknown): Condition<T> => ({ field, op, value });
  return {
    [FIELD]: field,
    eq: (value) => cond('eq', value),
    ne: (value) => cond('ne', value),
    gt: (value) => cond('gt', value),
    gte: (value) => cond('gte', value),
    lt: (value) => cond('lt', value),
    lte: (value) => cond('lte', value),
    like: (value) => cond('like', value),
    ilike: (value) => cond('ilike', value),
    notLike: (value) => cond('notLike', value),
    notIlike: (value) => cond('notIlike', value),
    in: (values) => cond('in', values),
    notIn: (values) => cond('notIn', values),
    between: (range) => cond('between', range),
    notBetween: (range) => cond('notBetween', range),
    isNull: () => cond('isNull'),
    isNotNull: () => cond('isNotNull'),
    asc: () => ({ field, dir: 'asc' }),
    desc: () => ({ field, dir: 'desc' }),
  } as ColumnRef<T, K>;
}

/** 접근한 프로퍼티명을 런타임 캡처해 ColumnRef 를 돌려주는 Proxy — 컬럼 사전열거가 필요 없다. */
function makeColumns<T extends ObjectLiteral>(): Columns<T> {
  return new Proxy(
    {},
    {
      get: (_target, prop) => makeColumnRef<T, keyof T & string>(prop as keyof T & string),
    },
  ) as Columns<T>;
}

/** AND 결합자 — 자식 노드들을 모두 충족해야 하는 그룹으로 묶는다(빈/단일 자식은 실행기가 평탄화). */
export function and<T>(...nodes: WhereNode<T>[]): WhereNode<T> {
  return { and: nodes };
}

/** OR 결합자 — 자식 노드 중 하나라도 충족하면 되는 그룹으로 묶는다. */
export function or<T>(...nodes: WhereNode<T>[]): WhereNode<T> {
  return { or: nodes };
}

/** HAVING 의 AND 결합자 — 집계 별칭 조건 노드들을 모두 충족해야 하는 그룹으로 묶는다(집계 별칭 대상). */
export function havingAnd(...nodes: HavingNode[]): HavingNode {
  return { and: nodes };
}

/** HAVING 의 OR 결합자 — 집계 별칭 조건 노드 중 하나라도 충족하면 되는 그룹으로 묶는다. */
export function havingOr(...nodes: HavingNode[]): HavingNode {
  return { or: nodes };
}

/**
 * 집계 함수 접근자 — .agg() 콜백이 받는 a. count(별칭)=count(*), count(필드,별칭)=비-null 수,
 * sum/avg/min/max(필드,별칭). 필드는 엔티티 프로퍼티명(keyof T)으로 강제하고 별칭이 결과 집계 행의 키다.
 */
export interface AggBuilders<T> {
  count(as: string): AggregateItem<T>;
  count(field: keyof T & string, as: string): AggregateItem<T>;
  sum(field: keyof T & string, as: string): AggregateItem<T>;
  avg(field: keyof T & string, as: string): AggregateItem<T>;
  min(field: keyof T & string, as: string): AggregateItem<T>;
  max(field: keyof T & string, as: string): AggregateItem<T>;
}

/** 집계 함수 접근자 구현 — 각 메서드가 AggregateItem 을 만든다. count 만 (별칭) 단항/(필드,별칭) 이항. */
function makeAggBuilders<T extends ObjectLiteral>(): AggBuilders<T> {
  const item = (fn: AggregateItem<T>['fn'], field: (keyof T & string) | undefined, as: string): AggregateItem<T> =>
    field === undefined ? { fn, as } : { fn, field, as };
  return {
    count: (fieldOrAs: string, as?: string) =>
      as === undefined ? item('count', undefined, fieldOrAs) : item('count', fieldOrAs as keyof T & string, as),
    sum: (field, as) => item('sum', field, as),
    avg: (field, as) => item('avg', field, as),
    min: (field, as) => item('min', field, as),
    max: (field, as) => item('max', field, as),
  } as AggBuilders<T>;
}

/** 한 집계 별칭에 건 HAVING 조건 메서드 — 16 연산자가 집계 별칭 대상 leaf HavingCondition 을 만든다. */
export interface HavingRef {
  eq(value: unknown): HavingCondition;
  ne(value: unknown): HavingCondition;
  gt(value: unknown): HavingCondition;
  gte(value: unknown): HavingCondition;
  lt(value: unknown): HavingCondition;
  lte(value: unknown): HavingCondition;
  like(value: string): HavingCondition;
  ilike(value: string): HavingCondition;
  notLike(value: string): HavingCondition;
  notIlike(value: string): HavingCondition;
  in(values: unknown[]): HavingCondition;
  notIn(values: unknown[]): HavingCondition;
  between(range: [unknown, unknown]): HavingCondition;
  notBetween(range: [unknown, unknown]): HavingCondition;
  isNull(): HavingCondition;
  isNotNull(): HavingCondition;
}

/** 집계 별칭(또는 그룹 키)을 HavingRef 로 노출하는 접근자 형상 — 어떤 별칭 문자열이든 받는다. */
export type HavingColumns = Record<string, HavingRef>;

/** 한 별칭에 묶인 HavingRef 를 만든다 — 각 메서드는 그 별칭 대상 leaf HavingCondition 을 반환한다. */
function makeHavingRef(field: string): HavingRef {
  const cond = (op: QueryOp, value?: unknown): HavingCondition => ({ field, op, value });
  return {
    eq: (value) => cond('eq', value),
    ne: (value) => cond('ne', value),
    gt: (value) => cond('gt', value),
    gte: (value) => cond('gte', value),
    lt: (value) => cond('lt', value),
    lte: (value) => cond('lte', value),
    like: (value) => cond('like', value),
    ilike: (value) => cond('ilike', value),
    notLike: (value) => cond('notLike', value),
    notIlike: (value) => cond('notIlike', value),
    in: (values) => cond('in', values),
    notIn: (values) => cond('notIn', values),
    between: (range) => cond('between', range),
    notBetween: (range) => cond('notBetween', range),
    isNull: () => cond('isNull'),
    isNotNull: () => cond('isNotNull'),
  };
}

/** 접근한 별칭명을 런타임 캡처해 HavingRef 를 돌려주는 Proxy — 집계 별칭 사전열거가 필요 없다. */
function makeHavingColumns(): HavingColumns {
  return new Proxy(
    {},
    { get: (_target, prop) => makeHavingRef(prop as string) },
  ) as HavingColumns;
}

/** 집계 정렬 키 한 별칭(그룹 키/집계 별칭)에 건 방향 메서드 — asc/desc 가 AggregateSort 를 만든다. */
export interface AggSortRef {
  asc(): AggregateSort;
  desc(): AggregateSort;
}

/** 집계 정렬 기준(그룹 키/집계 별칭)을 AggSortRef 로 노출하는 접근자 형상. */
export type AggSortRefs = Record<string, AggSortRef>;

/** 접근한 별칭명을 런타임 캡처해 AggSortRef 를 돌려주는 Proxy. */
function makeAggSortRefs(): AggSortRefs {
  return new Proxy(
    {},
    {
      get: (_target, prop) => ({
        asc: () => ({ ref: prop as string, dir: 'asc' as const }),
        desc: () => ({ ref: prop as string, dir: 'desc' as const }),
      }),
    },
  ) as AggSortRefs;
}

/**
 * 집계 단계 빌더 — queryFor(...).groupBy(...) 가 반환하는 타입. 결과 모델이 엔티티 행이 아니라 집계 행이라
 * 별도 인터페이스로 분리한다(.page/.one 같은 엔티티 터미널이 없어 타입 레벨에서 혼용을 막는다). 집계 항목·
 * having·정렬을 누적한 뒤 .rows() 가 AggregateSpec 으로 모아 실행기 queryAggregate 에 위임한다(중복 0).
 */
export interface AggregateBuilder<T extends ObjectLiteral> {
  /** 집계 항목을 정한다 — 콜백이 받은 a 로 count/sum/avg/min/max 와 별칭을 표현한다. */
  agg(build: (a: AggBuilders<T>) => AggregateItem<T>[]): AggregateBuilder<T>;
  /** 그룹 필터(HAVING) — 콜백이 받은 별칭 접근자 h 로 집계 별칭에 16연산자/havingAnd·havingOr 를 건다. */
  having(build: (h: HavingColumns) => HavingNode): AggregateBuilder<T>;
  /** 복합 집계 정렬 — 그룹 키/집계 별칭 기준. 콜백 순서가 곧 정렬 우선순위다. */
  orderBy(...builders: ((o: AggSortRefs) => AggregateSort)[]): AggregateBuilder<T>;
  /** 누적 선언+스코프로 집계 행을 조회 → 그룹키+집계값의 평면 맵 배열. */
  rows(): Promise<AggregateRow[]>;
}

/**
 * 집계 단계 빌더 진입 — groupBy 키와 함께 (앞 단계의) where·스코프를 이어받아 집계 선언을 누적한다.
 * 터미널 rows() 에서 AggregateSpec 으로 모아 queryAggregate 에 위임한다.
 */
function makeAggregateBuilder<T extends ObjectLiteral>(
  repo: Repository<T>,
  scope: Scope,
  where: WhereNode<T> | undefined,
  groupBy: (keyof T & string)[],
): AggregateBuilder<T> {
  const aggApi = makeAggBuilders<T>();
  const havingCols = makeHavingColumns();
  const sortRefs = makeAggSortRefs();
  let aggregates: AggregateItem<T>[] = [];
  let having: HavingNode | undefined;
  let orderBy: AggregateSort[] = [];
  const builder: AggregateBuilder<T> = {
    agg(build) {
      aggregates = build(aggApi);
      return builder;
    },
    having(build) {
      having = build(havingCols);
      return builder;
    },
    orderBy(...builders) {
      orderBy = builders.map((build) => build(sortRefs));
      return builder;
    },
    rows() {
      return queryAggregate(repo, { where, groupBy, aggregates, having, orderBy }, scope);
    },
  };
  return builder;
}

/** 조건/정렬을 누적하고 page/one/CRUD 로 실행하는 타입드 빌더. */
export interface TypedQuery<T extends ObjectLiteral> {
  /** 조건 트리를 조립한다 — 콜백이 받은 컬럼 접근자로 and/or·16 연산자를 표현한다. */
  where(build: (c: Columns<T>) => WhereNode<T>): TypedQuery<T>;
  /** 복합 정렬 — 콜백 순서가 곧 정렬 우선순위다. */
  orderBy(...builders: ((c: Columns<T>) => Sort<T>)[]): TypedQuery<T>;
  /**
   * 그룹 키를 정해 집계 단계로 전이한다 — 누적 where 를 모집단으로 이어받아 AggregateBuilder<T> 를 연다.
   * 이후 터미널은 엔티티 행이 아니라 집계 행(.rows())이라 .page/.one 으로 돌아올 수 없다(타입 레벨 분리).
   */
  groupBy(build: (c: Columns<T>) => ColumnRef<T, keyof T & string>[]): AggregateBuilder<T>;
  /** 한 페이지 조회(검색·정렬·페이징·clamp) → {items,total}. */
  page(page: number, size: number): Promise<GridPage<T>>;
  /** 누적 조건+스코프로 단건 조회 → 없으면 null. */
  one(): Promise<T | null>;
  /** batch insert(각 행에 스코프 병합) → 저장된 행. */
  insert(rows: Partial<T>[]): Promise<T[]>;
  /** 누적 조건+스코프에 해당하는 행을 부분 수정. */
  update(values: Partial<T>): Promise<void>;
  /** 누적 조건+스코프에 해당하는 행을 삭제. */
  delete(): Promise<void>;
  /** 충돌 컬럼(접근자 배열) 기준 멱등 upsert. */
  upsert(rows: Partial<T>[], conflict: (c: Columns<T>) => ColumnRef<T, keyof T & string>[]): Promise<void>;
}

/**
 * 타입드 빌더 진입점 — repo 와 스코프(테넌트 등)를 받아 빌더를 연다. 조건/정렬을 누적한 뒤 터미널에서
 * QuerySpec 으로 모아 실행기에 위임한다. 누적 where 가 없으면 빈 배열(조건 없음)로 넘긴다.
 */
export function queryFor<T extends ObjectLiteral>(
  repo: Repository<T>,
  scope: Scope = {},
): TypedQuery<T> {
  const columns = makeColumns<T>();
  let where: WhereNode<T> | undefined;
  let orderBy: Sort<T>[] = [];
  const builder: TypedQuery<T> = {
    where(build) {
      where = build(columns);
      return builder;
    },
    orderBy(...builders) {
      orderBy = builders.map((build) => build(columns));
      return builder;
    },
    groupBy(build) {
      const groupKeys = build(columns).map(
        (ref) => (ref as unknown as { [FIELD]: keyof T & string })[FIELD],
      );
      return makeAggregateBuilder(repo, scope, where, groupKeys);
    },
    page(page, size) {
      return queryPage(repo, { where, orderBy, page, size }, scope);
    },
    one() {
      return queryOne(repo, where ?? [], scope);
    },
    insert(rows) {
      return insertRows(repo, rows as Record<string, unknown>[], scope);
    },
    update(values) {
      return updateRows(repo, where ?? [], values as Record<string, unknown>, scope);
    },
    delete() {
      return deleteRows(repo, where ?? [], scope);
    },
    upsert(rows, conflict) {
      const conflictColumns = conflict(columns).map(
        (ref) => (ref as unknown as { [FIELD]: keyof T & string })[FIELD],
      );
      return upsertRows(repo, rows as Record<string, unknown>[], conflictColumns, scope);
    },
  };
  return builder;
}
