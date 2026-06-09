import { ObjectLiteral, Repository } from 'typeorm';
import { GridPage } from './grid-query';
import {
  deleteRows,
  insertRows,
  queryOne,
  queryPage,
  updateRows,
  upsertRows,
} from './query-runner';
import { Condition, QueryOp, Scope, Sort, WhereNode } from './query-spec';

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

/** 조건/정렬을 누적하고 page/one/CRUD 로 실행하는 타입드 빌더. */
export interface TypedQuery<T extends ObjectLiteral> {
  /** 조건 트리를 조립한다 — 콜백이 받은 컬럼 접근자로 and/or·16 연산자를 표현한다. */
  where(build: (c: Columns<T>) => WhereNode<T>): TypedQuery<T>;
  /** 복합 정렬 — 콜백 순서가 곧 정렬 우선순위다. */
  orderBy(...builders: ((c: Columns<T>) => Sort<T>)[]): TypedQuery<T>;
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
