import {
  Between,
  Equal,
  FindOperator,
  ILike,
  In,
  IsNull,
  LessThan,
  LessThanOrEqual,
  Like,
  MoreThan,
  MoreThanOrEqual,
  Not,
} from 'typeorm';
import { QueryOp } from './query-spec';

/**
 * 연산자 레지스트리 — 명명 연산자 토큰을 비교 의미로 바꾸는 단일 정의. 한 토큰이 두 렌더를 갖는다:
 * findOperator(컬럼 기반 WHERE 용 TypeORM FindOperator)와 havingSql(집계식 기반 HAVING 용 raw SQL 조각).
 *
 * 무엇: 16종 토큰(eq·ne·gt·gte·lt·lte·like·ilike·notLike·notIlike·in·notIn·between·notBetween·
 *       isNull·isNotNull)→{findOperator, havingSql, havingParams} 룩업. 비교의 의미(>,>=,LIKE,NOT,
 *       IN,BETWEEN 등)가 코드에 박히는 유일한 곳 — 다른 어디에도 raw 비교기호가 없다.
 * 역할: WHERE 는 컬럼명 기반이라 FindOperator 객체리터럴이 맞지만, HAVING 은 집계식(SUM(x))을 좌변으로
 *       하는 조건이라 FindOperator 가 안 맞는다. 그래서 같은 토큰이 SQL 조각 렌더(havingSql)도 함께
 *       갖는다 — 비교 의미는 토큰 한 곳에 단일 정의되고 중복이 0이다. 새 연산자는 분기를 늘리는 게
 *       아니라 이 맵에 한 줄을 더해 는다(데이터 주도). 값은 WHERE 는 FindOperator 가, HAVING 은
 *       havingParams 가 전부 파라미터로 바인딩하므로 SQL 인젝션 표면이 없다. like/ilike(및 not 변종)는
 *       값을 그대로 감싸므로(와일드카드 자동 추가 없음) 부분일치 패턴은 호출자가 만들어 넘긴다.
 */

/** 한 연산자 토큰의 두 렌더 — WHERE 용 FindOperator 와 HAVING 용 SQL 조각·파라미터. */
interface OperatorEntry {
  /** 컬럼 기반 WHERE 용 — 값을 바인딩하는 TypeORM FindOperator 를 만든다(isNull/isNotNull 은 값 무시). */
  findOperator: (value: unknown) => FindOperator<unknown>;
  /** 집계식 기반 HAVING 용 — 좌변식(lhs)과 파라미터명으로 raw 비교 SQL 조각을 만든다(비교기호의 유일 출처). */
  havingSql: (lhs: string, paramName: string) => string;
  /** havingSql 이 참조하는 파라미터 바인딩 — 값을 명명 파라미터 맵으로(in=배열·between=lo/hi 쌍·null=없음). */
  havingParams: (paramName: string, value: unknown) => Record<string, unknown>;
}

/** 값을 그대로 바인딩하는 단순 비교 — eq/ne/gt/.../like 처럼 파라미터 하나를 쓰는 토큰의 공통 having 형태. */
function scalarHaving(symbol: string) {
  return {
    havingSql: (lhs: string, p: string) => `${lhs} ${symbol} :${p}`,
    havingParams: (p: string, value: unknown) => ({ [p]: value }),
  };
}

/** 값이 필요 없는 비교 — isNull/isNotNull 처럼 파라미터 없는 토큰의 공통 having 형태. */
function nullaryHaving(symbol: string) {
  return {
    havingSql: (lhs: string, _p: string) => `${lhs} ${symbol}`,
    havingParams: () => ({}),
  };
}

const REGISTRY: Record<QueryOp, OperatorEntry> = {
  eq: { findOperator: (value) => Equal(value), ...scalarHaving('=') },
  ne: { findOperator: (value) => Not(Equal(value)), ...scalarHaving('<>') },
  gt: { findOperator: (value) => MoreThan(value as never), ...scalarHaving('>') },
  gte: { findOperator: (value) => MoreThanOrEqual(value as never), ...scalarHaving('>=') },
  lt: { findOperator: (value) => LessThan(value as never), ...scalarHaving('<') },
  lte: { findOperator: (value) => LessThanOrEqual(value as never), ...scalarHaving('<=') },
  like: { findOperator: (value) => Like(value as string), ...scalarHaving('LIKE') },
  ilike: { findOperator: (value) => ILike(value as string), ...scalarHaving('ILIKE') },
  notLike: { findOperator: (value) => Not(Like(value as string)), ...scalarHaving('NOT LIKE') },
  notIlike: { findOperator: (value) => Not(ILike(value as string)), ...scalarHaving('NOT ILIKE') },
  in: {
    findOperator: (value) => In(value as unknown[]),
    havingSql: (lhs, p) => `${lhs} IN (:...${p})`,
    havingParams: (p, value) => ({ [p]: value }),
  },
  notIn: {
    findOperator: (value) => Not(In(value as unknown[])),
    havingSql: (lhs, p) => `${lhs} NOT IN (:...${p})`,
    havingParams: (p, value) => ({ [p]: value }),
  },
  // between·notBetween 은 [lo, hi] 쌍을 받아 두 파라미터(p_lo·p_hi)로 바인딩한다.
  between: {
    findOperator: (value) => {
      const [lo, hi] = value as [unknown, unknown];
      return Between(lo as never, hi as never);
    },
    havingSql: (lhs, p) => `${lhs} BETWEEN :${p}_lo AND :${p}_hi`,
    havingParams: (p, value) => {
      const [lo, hi] = value as [unknown, unknown];
      return { [`${p}_lo`]: lo, [`${p}_hi`]: hi };
    },
  },
  notBetween: {
    findOperator: (value) => {
      const [lo, hi] = value as [unknown, unknown];
      return Not(Between(lo as never, hi as never));
    },
    havingSql: (lhs, p) => `${lhs} NOT BETWEEN :${p}_lo AND :${p}_hi`,
    havingParams: (p, value) => {
      const [lo, hi] = value as [unknown, unknown];
      return { [`${p}_lo`]: lo, [`${p}_hi`]: hi };
    },
  },
  isNull: { findOperator: () => IsNull(), ...nullaryHaving('IS NULL') },
  isNotNull: { findOperator: () => Not(IsNull()), ...nullaryHaving('IS NOT NULL') },
};

/** 토큰+값을 FindOperator 로 바꾼다 — query-runner 가 where/criteria 를 조립할 때 호출한다. */
export function toFindOperator(op: QueryOp, value?: unknown): FindOperator<unknown> {
  return REGISTRY[op].findOperator(value);
}

/** 토큰+좌변식+파라미터명을 HAVING SQL 조각으로 바꾼다 — 비교기호는 레지스트리 안에만 있다. */
export function toHavingSql(op: QueryOp, lhs: string, paramName: string): string {
  return REGISTRY[op].havingSql(lhs, paramName);
}

/** 토큰+파라미터명+값을 HAVING SQL 조각이 참조하는 바인딩 맵으로 바꾼다 — 값은 전부 파라미터로만 들어간다. */
export function toHavingParams(op: QueryOp, paramName: string, value?: unknown): Record<string, unknown> {
  return REGISTRY[op].havingParams(paramName, value);
}
