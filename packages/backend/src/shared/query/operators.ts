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
 * 연산자 레지스트리 — 명명 연산자 토큰을 TypeORM FindOperator 로 바꾸는 단일 정의.
 *
 * 무엇: 16종 토큰(eq·ne·gt·gte·lt·lte·like·ilike·notLike·notIlike·in·notIn·between·notBetween·
 *       isNull·isNotNull)→FindOperator 팩토리 룩업. 비교의 의미(>,>=,LIKE,NOT 등)가 코드에 박히는
 *       유일한 곳 — 다른 어디에도 raw 비교기호가 없다.
 * 역할: 새 연산자는 분기를 늘리는 게 아니라 이 맵에 한 줄을 더해 는다(데이터 주도). 값은 전부
 *       FindOperator 가 파라미터로 바인딩하므로 SQL 인젝션 표면이 없다. like/ilike(및 not 변종)는
 *       값을 그대로 감싸므로(와일드카드 자동 추가 없음) 부분일치는 호출자(그리드 매퍼·빌더 사용자)가
 *       %v% 패턴을 만들어 넘긴다.
 */
const FACTORIES: Record<QueryOp, (value: unknown) => FindOperator<unknown>> = {
  eq: (value) => Equal(value),
  ne: (value) => Not(Equal(value)),
  gt: (value) => MoreThan(value as never),
  gte: (value) => MoreThanOrEqual(value as never),
  lt: (value) => LessThan(value as never),
  lte: (value) => LessThanOrEqual(value as never),
  like: (value) => Like(value as string),
  ilike: (value) => ILike(value as string),
  notLike: (value) => Not(Like(value as string)),
  notIlike: (value) => Not(ILike(value as string)),
  in: (value) => In(value as unknown[]),
  notIn: (value) => Not(In(value as unknown[])),
  // between·notBetween 은 [lo, hi] 쌍을 받는다.
  between: (value) => {
    const [lo, hi] = value as [unknown, unknown];
    return Between(lo as never, hi as never);
  },
  notBetween: (value) => {
    const [lo, hi] = value as [unknown, unknown];
    return Not(Between(lo as never, hi as never));
  },
  isNull: () => IsNull(),
  isNotNull: () => Not(IsNull()),
};

/** 토큰+값을 FindOperator 로 바꾼다 — query-runner 가 where/criteria 를 조립할 때 호출한다. */
export function toFindOperator(op: QueryOp, value?: unknown): FindOperator<unknown> {
  return FACTORIES[op](value);
}
