import { ObjectLiteral, Repository } from 'typeorm';
import { GridPage } from './grid-query';
import {
  ALIAS,
  deleteRows,
  insertRows,
  queryAggregate,
  queryJoinPage,
  queryOne,
  queryPage,
  updateRows,
  upsertRows,
} from './query-runner';
import {
  AggregateItem,
  AggregateRow,
  AggregateSort,
  AliasCondition,
  Condition,
  HavingCondition,
  HavingNode,
  JoinOn,
  JoinQuerySpec,
  JoinSelectItem,
  JoinSort,
  JoinSpec,
  JoinType,
  JoinWhereNode,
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

/**
 * AND 결합자 — 자식 노드들을 모두 충족해야 하는 그룹으로 묶는다(빈/단일 자식은 실행기가 평탄화).
 * 세 문맥에 같은 결합자를 쓴다: 단일 테이블 where(WhereNode), join where(JoinWhereNode·alias 한정 leaf),
 * 복합 join ON(JoinOn·등식 leaf). 오버로드 순서는 더 좁은 leaf(alias 필수·등식 전용)를 먼저 시도해
 * 문맥별로 올바른 노드 타입을 돌려준다 — 명시 `<T>` 호출은 제네릭 WhereNode 오버로드로만 해석된다.
 */
export function and(...nodes: JoinWhereNode[]): JoinWhereNode;
export function and(...nodes: JoinOn[]): JoinOn;
export function and<T>(...nodes: WhereNode<T>[]): WhereNode<T>;
export function and(...nodes: unknown[]): unknown {
  return { and: nodes };
}

/** OR 결합자 — 자식 노드 중 하나라도 충족하면 되는 그룹으로 묶는다(단일 테이블·join where 공용). */
export function or(...nodes: JoinWhereNode[]): JoinWhereNode;
export function or<T>(...nodes: WhereNode<T>[]): WhereNode<T>;
export function or(...nodes: unknown[]): unknown {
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
  /** 단건 insert(스코프 병합) → 저장된 1행. */
  insert(row: Partial<T>): Promise<T>;
  /** 누적 조건+스코프에 해당하는 행을 부분 수정. */
  update(values: Partial<T>): Promise<void>;
  /**
   * 객체의 PK 로 그 한 행을 찾아 select 가 지정한 칼럼만 수정한다(누적 where 와 무관·스코프 병합).
   * PK 는 엔티티 메타에서 자동 인식하고(단일 PK 전제), select 는 바꿀 칼럼을 칼럼 변수로 명시한다.
   */
  update(obj: Partial<T>, select: (c: Columns<T>) => ColumnRef<T, keyof T & string>[]): Promise<void>;
  /** 누적 조건+스코프에 해당하는 행을 삭제. */
  delete(): Promise<void>;
  /** 객체의 PK 로 그 한 행만 삭제한다(누적 where 와 무관·스코프 병합·단일 PK 전제). */
  delete(obj: Partial<T>): Promise<void>;
  /** 충돌 컬럼(접근자 배열) 기준 멱등 upsert. */
  upsert(rows: Partial<T>[], conflict: (c: Columns<T>) => ColumnRef<T, keyof T & string>[]): Promise<void>;
  /**
   * 객체 한 건 upsert — PK 값 유무로 분기한다(PK 는 전부 DB 생성이라 값이 있으면 곧 기존 행).
   * PK 값이 있으면 그 행을 객체에 담긴 칼럼만(undefined·PK 제외) 부분 수정하고(스코프 병합·테넌트 격리),
   * 없으면 새 행을 insert(PK 자동 생성·스코프 각인)한다. 저장된 1행을 돌려준다(단일 PK 전제).
   */
  upsert(obj: Partial<T>): Promise<T>;
  /**
   * 다른 정적 엔티티(B)와 join 한다 — 본 테이블(A)과 B 를 칼럼 변수로 묶어 join 빌더로 전이한다.
   * ON 은 `on(a.fk, b.key)` 등식(복합은 and), 종류는 inner|left(기본 left). 이후 다시 .join 으로 엔티티를
   * 누적할 수 있고, where/orderBy/select 콜백은 누적된 모든 테이블의 alias 컬럼을 받는다.
   */
  join<B extends ObjectLiteral>(
    repoB: Repository<B>,
    on: (...cols: AliasColsTuple<readonly [T, B]>) => JoinOn,
    options: { as: string; type?: JoinType },
  ): TypedJoinQuery<readonly [T, B]>;
}

/**
 * 엔티티의 단일 PK 프로퍼티명을 메타에서 읽는다 — 객체 기반 CRUD 가 객체에서 PK 값을 뽑는 기준.
 * TypeORM repo.metadata.primaryColumns 의 propertyName(클래스 프로퍼티명 = Condition.field 규약)을 쓴다.
 * 객체형은 단일 PK 전제라 복합 PK·PK 부재면 무엇을 키로 쓸지 모호하므로 안내하며 던진다(누적 where 형을 쓰라는 신호).
 */
function primaryKeyField<T extends ObjectLiteral>(repo: Repository<T>): keyof T & string {
  const pks = repo.metadata.primaryColumns;
  if (pks.length !== 1) {
    throw new Error(
      `객체 기반 CRUD 는 단일 PK 엔티티만 지원합니다 — '${repo.metadata.name}' 의 PK 가 ${pks.length}개입니다. where 누적형 CRUD 를 쓰세요.`,
    );
  }
  return pks[0].propertyName as keyof T & string;
}

/**
 * 객체에서 단일 PK 등식 조건을 만든다 — 객체형 update/delete 가 공유하는 WHERE pk 조립.
 * PK 값이 객체에 없으면(undefined·null) 무엇이 빠졌는지 안내하며 던진다(死 메타 방지·행동 가능한 메시지).
 */
function pkCondition<T extends ObjectLiteral>(repo: Repository<T>, obj: Partial<T>, action: string): Condition<T> {
  const field = primaryKeyField(repo);
  const value = (obj as Record<string, unknown>)[field];
  if (value === undefined || value === null) {
    throw new Error(`객체 기반 ${action} 는 PK '${field}' 값이 필요합니다 — 대상 객체에 PK 를 담으세요.`);
  }
  return { field, op: 'eq', value };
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
    insert: ((rowOrRows: Partial<T> | Partial<T>[]) => {
      if (Array.isArray(rowOrRows)) {
        return insertRows(repo, rowOrRows as Record<string, unknown>[], scope);
      }
      // 단건: 한 행만 저장하고 그 1행을 돌려준다(스코프 병합은 insertRows 가 한다).
      return insertRows(repo, [rowOrRows] as Record<string, unknown>[], scope).then((saved) => saved[0]);
    }) as TypedQuery<T>['insert'],
    update: ((values: Partial<T>, select?: (c: Columns<T>) => ColumnRef<T, keyof T & string>[]) => {
      // 1인자(where 누적형): 누적 조건에 보낸 값을 덮는다.
      if (!select) {
        return updateRows(repo, where ?? [], values as Record<string, unknown>, scope);
      }
      // 2인자(객체 PK형): 객체의 PK 로 대상 행을 찾고, select 가 고른 칼럼만 객체 값으로 SET 한다.
      const obj = values as Record<string, unknown>;
      const fields = select(columns).map(
        (ref) => (ref as unknown as { [FIELD]: keyof T & string })[FIELD],
      );
      const setValues: Record<string, unknown> = {};
      for (const field of fields) setValues[field] = obj[field];
      return updateRows(repo, [pkCondition(repo, values, 'update')], setValues, scope);
    }) as TypedQuery<T>['update'],
    delete: ((obj?: Partial<T>) => {
      // 0인자(where 형): 누적 조건에 해당하는 행을 삭제. 1인자(객체 PK형): 객체의 PK 로 그 한 행만 삭제.
      if (obj === undefined) {
        return deleteRows(repo, where ?? [], scope);
      }
      return deleteRows(repo, [pkCondition(repo, obj, 'delete')], scope);
    }) as TypedQuery<T>['delete'],
    upsert: ((
      rowsOrObj: Partial<T>[] | Partial<T>,
      conflict?: (c: Columns<T>) => ColumnRef<T, keyof T & string>[],
    ) => {
      // 배열형(충돌 컬럼 멱등 upsert): 충돌 컬럼 접근자에서 필드명을 추출해 그대로 위임.
      if (Array.isArray(rowsOrObj)) {
        const conflictColumns = conflict!(columns).map(
          (ref) => (ref as unknown as { [FIELD]: keyof T & string })[FIELD],
        );
        return upsertRows(repo, rowsOrObj as Record<string, unknown>[], conflictColumns, scope);
      }
      // 객체형(PK 값 분기): PK 값이 없으면 새 행 insert, 있으면 그 행 부분 update.
      const pk = primaryKeyField(repo);
      const obj = rowsOrObj as Record<string, unknown>;
      const pkValue = obj[pk];
      if (pkValue === undefined || pkValue === null) {
        // 새 행: PK 자동 생성·스코프 각인 — 저장된 1행을 돌려준다.
        return insertRows(repo, [obj], scope).then((saved) => saved[0]);
      }
      // 기존 행: 객체에 담긴 칼럼만(undefined·PK 제외) SET — WHERE pk 에 스코프가 병합돼 테넌트 격리.
      const setValues: Record<string, unknown> = {};
      for (const [field, value] of Object.entries(obj)) {
        if (field !== pk && value !== undefined) setValues[field] = value;
      }
      return updateRows(repo, [{ field: pk, op: 'eq', value: pkValue }], setValues, scope).then(
        () => rowsOrObj as T,
      );
    }) as TypedQuery<T>['upsert'],
    join<B extends ObjectLiteral>(
      repoB: Repository<B>,
      on: (...cols: AliasColsTuple<readonly [T, B]>) => JoinOn,
      options: { as: string; type?: JoinType },
    ) {
      const aCols = makeAliasColumns<T>(ALIAS);
      const bCols = makeAliasColumns<B>(options.as);
      const cols = [aCols, bCols] as unknown as AliasColsTuple<readonly [T, B]>;
      const joinSpec: JoinSpec = {
        table: repoB.metadata.tableName,
        as: options.as,
        type: options.type ?? 'left',
        on: on(...cols),
        select: [],
      };
      const colsList = [aCols, bCols] as unknown as AliasColumns<ObjectLiteral>[];
      return makeJoinQuery(
        repo as unknown as Repository<ObjectLiteral>,
        [joinSpec],
        colsList,
        scope,
      ) as TypedJoinQuery<readonly [T, B]>;
    },
  };
  return builder;
}

/** 식별자(컬럼)·alias 를 ColumnRef 에 숨겨 싣는 키 — on()·select 가 별칭/필드를 추출하는 데 쓴다. */
const ALIAS_SYM = Symbol('alias');

/**
 * join 한쪽 테이블의 alias 한정 컬럼 — 연산자는 alias 를 실은 AliasCondition 을, 정렬은 JoinSort 를 낸다.
 * 값 타입 T[K]를 강제하고(단일 빌더와 동일), 결과 select 별칭의 값 타입을 환영 필드 __col 로 실어 나른다.
 */
export interface AliasColumnRef<T, K extends keyof T & string> {
  eq(value: T[K]): AliasCondition;
  ne(value: T[K]): AliasCondition;
  gt(value: T[K]): AliasCondition;
  gte(value: T[K]): AliasCondition;
  lt(value: T[K]): AliasCondition;
  lte(value: T[K]): AliasCondition;
  like(value: T[K] & string): AliasCondition;
  ilike(value: T[K] & string): AliasCondition;
  notLike(value: T[K] & string): AliasCondition;
  notIlike(value: T[K] & string): AliasCondition;
  in(values: T[K][]): AliasCondition;
  notIn(values: T[K][]): AliasCondition;
  between(range: [T[K], T[K]]): AliasCondition;
  notBetween(range: [T[K], T[K]]): AliasCondition;
  isNull(): AliasCondition;
  isNotNull(): AliasCondition;
  asc(): JoinSort;
  desc(): JoinSort;
  /** select 별칭의 결과 값 타입을 싣는 환영 필드 — 런타임 없음(타입 추론 전용). */
  readonly __col?: T[K];
}

/** Proxy alias 컬럼 접근자 형상 — 엔티티의 모든 프로퍼티명을 alias 한정 ColumnRef 로 노출한다. */
export type AliasColumns<T> = { [K in keyof T & string]: AliasColumnRef<T, K> };

/** 한 alias·컬럼에 묶인 AliasColumnRef 를 만든다 — 각 메서드가 alias 를 실은 leaf 를 반환한다. */
function makeAliasColumnRef<T extends ObjectLiteral, K extends keyof T & string>(
  alias: string,
  field: K,
): AliasColumnRef<T, K> {
  const cond = (op: QueryOp, value?: unknown): AliasCondition => ({ alias, field, op, value });
  return {
    [FIELD]: field,
    [ALIAS_SYM]: alias,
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
    asc: () => ({ alias, field, dir: 'asc' }),
    desc: () => ({ alias, field, dir: 'desc' }),
  } as AliasColumnRef<T, K>;
}

/** 접근한 프로퍼티명을 런타임 캡처해 alias 한정 ColumnRef 를 돌려주는 Proxy. */
function makeAliasColumns<T extends ObjectLiteral>(alias: string): AliasColumns<T> {
  return new Proxy(
    {},
    { get: (_target, prop) => makeAliasColumnRef<T, keyof T & string>(alias, prop as keyof T & string) },
  ) as AliasColumns<T>;
}

/** AliasColumnRef 에 숨긴 alias·field 를 꺼낸다 — on()·select 가 컬럼 식별자를 IR 로 옮기는 단일 경로. */
function refParts(ref: unknown): { alias: string; field: string } {
  const r = ref as { [FIELD]: string; [ALIAS_SYM]: string };
  return { alias: r[ALIAS_SYM], field: r[FIELD] };
}

/**
 * ON 등식 한 쌍 — 한 컬럼 = 다른 컬럼. 복합 ON 은 and(on(...), on(...)) 로 묶는다. 양쪽의 alias 를 함께
 * 실어 다중 join 체인에서 후속 join 이 앞서 묶인 임의 테이블 컬럼을 ON 좌·우변으로 가리킬 수 있게 한다
 * (단일 join 에선 좌=본 테이블·우=조인 테이블이라 실행기 기본값과 같은 SQL).
 */
export function on<A, KA extends keyof A & string, B, KB extends keyof B & string>(
  left: AliasColumnRef<A, KA>,
  right: AliasColumnRef<B, KB>,
): JoinOn {
  const l = refParts(left);
  const r = refParts(right);
  return { leftField: l.field, rightField: r.field, leftAlias: l.alias, rightAlias: r.alias };
}

/** AliasColumnRef 의 환영 값 타입을 꺼내 select 별칭의 결과 값 타입을 만든다. */
type InlineValue<R> = R extends AliasColumnRef<infer T, infer K>
  ? K extends keyof T
    ? T[K]
    : unknown
  : unknown;

/** select 빌더가 반환한 {별칭: ColumnRef} 맵을 {별칭: 값타입} 결과 인라인 타입으로 바꾼다. */
type InlineOf<S> = { [P in keyof S]: InlineValue<S[P]> };

/** 누적 엔티티 튜플 E 를 각 엔티티의 alias 컬럼 접근자 튜플로 매핑한다 — 콜백이 모든 테이블의 컬럼을 펼쳐 받는다. */
type AliasColsTuple<E extends readonly ObjectLiteral[]> = { [I in keyof E]: AliasColumns<E[I]> };

/** 누적 엔티티 튜플의 첫 엔티티(본 테이블 A) — 결과 행의 베이스 타입. */
type HeadOf<E extends readonly ObjectLiteral[]> = E extends readonly [infer A, ...unknown[]] ? A : never;

/**
 * 누적된 모든 엔티티의 AliasColumnRef 유니온 — select 빌더가 받는 ref 타입. 각 엔티티의 컬럼별 ref 를 보존해
 * (`AliasColumns<E[I]>[keyof E[I]&string]`) 결과 인라인 값 타입이 무너지지 않게 한다(컬럼 K 통째 유니온화 금지).
 */
type AnyAliasRefOf<E extends readonly ObjectLiteral[]> = {
  [I in keyof E]: AliasColumns<E[I]>[keyof E[I] & string];
}[number];

/**
 * join 빌더 — 누적 엔티티 튜플 E(본 테이블 A + 조인된 테이블들)를 묶어 where/orderBy/select 를 모든 alias
 * 컬럼으로 누적한 뒤 page/one 으로 실행한다. 결과는 A 엔티티 + select 별칭 인라인(타입 Inlined). 런타임은
 * 실행기 queryJoinPage 에 위임한다. .join 으로 엔티티를 더 누적하면 콜백이 받는 컬럼 튜플이 늘어나고,
 * select 를 거치면 결과 타입이 별칭을 포함하도록 진화한다(타입 레벨).
 */
export interface TypedJoinQuery<E extends readonly ObjectLiteral[], Inlined = unknown> {
  /** 다른 정적 엔티티(N)를 체인에 더 묶는다 — ON 콜백이 누적된 모든 alias 컬럼(N 포함)을 받는다. */
  join<N extends ObjectLiteral>(
    repoN: Repository<N>,
    on: (...cols: AliasColsTuple<readonly [...E, N]>) => JoinOn,
    options: { as: string; type?: JoinType },
  ): TypedJoinQuery<readonly [...E, N], Inlined>;
  /** alias 한정 조건 트리 — 콜백이 누적된 모든 alias 컬럼을 받아 and/or·16 연산자로 표현한다. */
  where(build: (...cols: AliasColsTuple<E>) => JoinWhereNode): TypedJoinQuery<E, Inlined>;
  /** 복합 정렬 — 콜백 순서가 곧 정렬 우선순위(누적된 모든 alias 컬럼 가능). */
  orderBy(...builders: ((...cols: AliasColsTuple<E>) => JoinSort)[]): TypedJoinQuery<E, Inlined>;
  /** 결과에 실을 컬럼을 별칭에 매핑한다 — 결과 타입이 그 별칭들을 포함하도록 진화한다. */
  select<S extends Record<string, AnyAliasRefOf<E>>>(
    build: (...cols: AliasColsTuple<E>) => S,
  ): TypedJoinQuery<E, InlineOf<S>>;
  /** 한 페이지 조회(검색·정렬·페이징·clamp) → {items,total}, 각 행에 select 별칭 인라인. */
  page(page: number, size: number): Promise<GridPage<HeadOf<E> & Inlined>>;
  /** 누적 조건+스코프로 단건 조회 → 없으면 null(별칭 인라인 포함). */
  one(): Promise<(HeadOf<E> & Inlined) | null>;
  /**
   * 외부에서 만든 JoinQuerySpec(alias 한정 where·정렬·페이징)을 누적된 join·select·스코프에 얹어 한
   * 페이지를 조회한다 — 빌더가 구조(join·select)를 고정하고, 검색·정렬·페이징은 호출자가 런타임에 준다.
   * 등록 쿼리 노출 층이 사용자 입력 파라미터를 실행기에 위임하는 진입점이다(.where/.orderBy 누적과 독립).
   */
  pageWith(spec: JoinQuerySpec): Promise<GridPage<HeadOf<E> & Inlined>>;
}

/** join 빌더 콜백의 런타임 형태 — 누적된 alias 컬럼 접근자들을 펼쳐 받는다(타입은 공개 인터페이스가 강제). */
type JoinCallback<R> = (...cols: AliasColumns<ObjectLiteral>[]) => R;

/**
 * join 빌더 구현 — 누적된 join 명세(joins)와 alias 컬럼 접근자(colsList)를 들고 where/orderBy/select 를 모아
 * page/one 에서 queryJoinPage 에 위임한다. .join 은 새 엔티티의 alias 컬럼을 만들어 콜백에 펼쳐 넣고 명세를
 * 누적한 새 빌더를 돌려준다. 누적 select 는 첫 join 에 실어 실행기가 모든 join 의 select 를 평탄 병합하게 한다.
 */
function makeJoinQuery(
  repoA: Repository<ObjectLiteral>,
  joins: JoinSpec[],
  colsList: AliasColumns<ObjectLiteral>[],
  scope: Scope,
): TypedJoinQuery<readonly ObjectLiteral[]> {
  let where: JoinWhereNode | undefined;
  let orderBy: JoinSort[] = [];
  let select: JoinSelectItem[] = [];
  const pageArgs: { page?: number; size?: number } = {};
  const run = (): Promise<GridPage<ObjectLiteral>> => {
    const specJoins = joins.map((j, index) => (index === 0 ? { ...j, select } : j));
    return queryJoinPage(repoA, specJoins, { where, orderBy, page: pageArgs.page, size: pageArgs.size }, scope);
  };
  const builder = {
    join(repoN: Repository<ObjectLiteral>, on: JoinCallback<JoinOn>, options: { as: string; type?: JoinType }) {
      const nCols = makeAliasColumns<ObjectLiteral>(options.as);
      const nextCols = [...colsList, nCols];
      const joinSpec: JoinSpec = {
        table: repoN.metadata.tableName,
        as: options.as,
        type: options.type ?? 'left',
        on: on(...nextCols),
        select: [],
      };
      return makeJoinQuery(repoA, [...joins, joinSpec], nextCols, scope);
    },
    where(build: JoinCallback<JoinWhereNode>) {
      where = build(...colsList);
      return builder;
    },
    orderBy(...builders: JoinCallback<JoinSort>[]) {
      orderBy = builders.map((b) => b(...colsList));
      return builder;
    },
    select(build: JoinCallback<Record<string, unknown>>) {
      const map = build(...colsList);
      select = Object.entries(map).map(([as, ref]) => {
        const { alias, field } = refParts(ref);
        return { alias, field, as };
      });
      return builder;
    },
    page(page: number, size: number) {
      pageArgs.page = page;
      pageArgs.size = size;
      return run();
    },
    async one() {
      pageArgs.page = 1;
      pageArgs.size = 1;
      const { items } = await run();
      return items[0] ?? null;
    },
    pageWith(spec: JoinQuerySpec) {
      // 누적 select 를 첫 join 에 실어, 외부가 준 where·정렬·페이징으로 그대로 실행한다(빌더 누적 where/orderBy 와 독립).
      const specJoins = joins.map((j, index) => (index === 0 ? { ...j, select } : j));
      return queryJoinPage(repoA, specJoins, spec, scope);
    },
  };
  return builder as unknown as TypedJoinQuery<readonly ObjectLiteral[]>;
}
