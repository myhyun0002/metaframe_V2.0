import { FindOperator } from 'typeorm';
import { toFindOperator, toHavingParams, toHavingSql } from './operators';
import { QueryOp } from './query-spec';

/**
 * 연산자 레지스트리 단위 테스트 — 16종 토큰이 기대한 FindOperator(type·value)로 매핑되는지 고정한다.
 * 死 메타 0: 선언된 모든 토큰이 실제 매핑 경로를 가진다는 증명(it 테스트가 실 SQL 을 잇는다).
 */
describe('toFindOperator (연산자 레지스트리)', () => {
  // FindOperator 내부 type/value 를 읽어 매핑 형상을 검사한다(외부 경계라 접근 캐스팅 허용).
  const shapeOf = (op: FindOperator<unknown>) =>
    op as unknown as { type: string; value: unknown; child?: { type: string; value: unknown } };

  it('비교 토큰은 대응 FindOperator type 으로, 값은 그대로 바인딩된다', () => {
    expect(shapeOf(toFindOperator('eq', 7)).type).toBe('equal');
    expect(shapeOf(toFindOperator('eq', 7)).value).toBe(7);
    expect(shapeOf(toFindOperator('gt', 5)).type).toBe('moreThan');
    expect(shapeOf(toFindOperator('gte', 5)).type).toBe('moreThanOrEqual');
    expect(shapeOf(toFindOperator('lt', 5)).type).toBe('lessThan');
    expect(shapeOf(toFindOperator('lte', 5)).type).toBe('lessThanOrEqual');
  });

  it('ne 는 Equal 을 Not 으로 감싼다(실 부정 결과는 it 테스트가 고정)', () => {
    expect(shapeOf(toFindOperator('ne', 'x')).type).toBe('not');
  });

  it('like/ilike 는 값을 그대로 감싼다(와일드카드 자동 추가 없음 — 패턴은 호출자가 만든다)', () => {
    expect(shapeOf(toFindOperator('like', '%abc%')).type).toBe('like');
    expect(shapeOf(toFindOperator('like', '%abc%')).value).toBe('%abc%');
    expect(shapeOf(toFindOperator('ilike', 'abc')).type).toBe('ilike');
    expect(shapeOf(toFindOperator('ilike', 'abc')).value).toBe('abc');
  });

  it('notLike/notIlike 는 like/ilike 를 Not 으로 감싼다(와일드카드 미부착 동일)', () => {
    const notLike = shapeOf(toFindOperator('notLike', '%abc%'));
    expect(notLike.type).toBe('not');
    expect(notLike.child?.type).toBe('like');
    expect(notLike.child?.value).toBe('%abc%');
    const notIlike = shapeOf(toFindOperator('notIlike', 'abc'));
    expect(notIlike.type).toBe('not');
    expect(notIlike.child?.type).toBe('ilike');
  });

  it('in 은 배열을, notIn 은 In 을 Not 으로 감싼다', () => {
    expect(shapeOf(toFindOperator('in', [1, 2, 3])).type).toBe('in');
    expect(shapeOf(toFindOperator('in', [1, 2, 3])).value).toEqual([1, 2, 3]);
    const notIn = shapeOf(toFindOperator('notIn', [1, 2]));
    expect(notIn.type).toBe('not');
    expect(notIn.child?.type).toBe('in');
  });

  it('between 은 [lo,hi] 를, notBetween 은 Between 을 Not 으로 감싼다', () => {
    const between = shapeOf(toFindOperator('between', [10, 20]));
    expect(between.type).toBe('between');
    expect(between.value).toEqual([10, 20]);
    const notBetween = shapeOf(toFindOperator('notBetween', [10, 20]));
    expect(notBetween.type).toBe('not');
    expect(notBetween.child?.type).toBe('between');
  });

  it('isNull 은 IsNull 을, isNotNull 은 IsNull 을 Not 으로 감싼다(무인자)', () => {
    expect(shapeOf(toFindOperator('isNull')).type).toBe('isNull');
    const isNotNull = shapeOf(toFindOperator('isNotNull'));
    expect(isNotNull.type).toBe('not');
    expect(isNotNull.child?.type).toBe('isNull');
  });

  it('16종 토큰이 모두 FindOperator 를 돌려준다(死 메타 0 — 빠진 토큰 없음)', () => {
    const tokens: QueryOp[] = [
      'eq', 'ne', 'gt', 'gte', 'lt', 'lte',
      'like', 'ilike', 'notLike', 'notIlike',
      'in', 'notIn', 'between', 'notBetween', 'isNull', 'isNotNull',
    ];
    const valueFor = (token: QueryOp) =>
      token === 'between' || token === 'notBetween' ? [1, 2] : token === 'in' || token === 'notIn' ? [1] : 1;
    for (const token of tokens) {
      expect(toFindOperator(token, valueFor(token))).toBeInstanceOf(FindOperator);
    }
  });
});

/**
 * having 렌더 단위 테스트 — 같은 토큰의 두 번째 렌더(집계식 좌변 → HAVING SQL 조각 + 바인딩)가
 * 비교기호·파라미터 형태를 기대대로 낸다. 비교기호는 레지스트리에만 있고 값은 전부 명명 파라미터다.
 */
describe('toHavingSql / toHavingParams (having 렌더)', () => {
  const LHS = 'SUM(e.amount)';

  it('스칼라 비교는 좌변 기호 :param 형태로, 값은 그 파라미터에 바인딩된다', () => {
    expect(toHavingSql('eq', LHS, 'h_0')).toBe('SUM(e.amount) = :h_0');
    expect(toHavingSql('ne', LHS, 'h_0')).toBe('SUM(e.amount) <> :h_0');
    expect(toHavingSql('gt', LHS, 'h_0')).toBe('SUM(e.amount) > :h_0');
    expect(toHavingSql('gte', LHS, 'h_0')).toBe('SUM(e.amount) >= :h_0');
    expect(toHavingSql('lt', LHS, 'h_0')).toBe('SUM(e.amount) < :h_0');
    expect(toHavingSql('lte', LHS, 'h_0')).toBe('SUM(e.amount) <= :h_0');
    expect(toHavingParams('gt', 'h_0', 100)).toEqual({ h_0: 100 });
  });

  it('like 계열은 (NOT) (I)LIKE 기호로 렌더된다', () => {
    expect(toHavingSql('like', LHS, 'p')).toBe('SUM(e.amount) LIKE :p');
    expect(toHavingSql('ilike', LHS, 'p')).toBe('SUM(e.amount) ILIKE :p');
    expect(toHavingSql('notLike', LHS, 'p')).toBe('SUM(e.amount) NOT LIKE :p');
    expect(toHavingSql('notIlike', LHS, 'p')).toBe('SUM(e.amount) NOT ILIKE :p');
  });

  it('in/notIn 은 배열 확장 (:...p) 으로, 값은 배열 그대로 바인딩된다', () => {
    expect(toHavingSql('in', LHS, 'p')).toBe('SUM(e.amount) IN (:...p)');
    expect(toHavingSql('notIn', LHS, 'p')).toBe('SUM(e.amount) NOT IN (:...p)');
    expect(toHavingParams('in', 'p', [1, 2, 3])).toEqual({ p: [1, 2, 3] });
  });

  it('between/notBetween 은 두 파라미터(_lo·_hi)로 쪼개 바인딩된다', () => {
    expect(toHavingSql('between', LHS, 'p')).toBe('SUM(e.amount) BETWEEN :p_lo AND :p_hi');
    expect(toHavingSql('notBetween', LHS, 'p')).toBe('SUM(e.amount) NOT BETWEEN :p_lo AND :p_hi');
    expect(toHavingParams('between', 'p', [10, 20])).toEqual({ p_lo: 10, p_hi: 20 });
  });

  it('isNull/isNotNull 은 파라미터 없는 술어로 렌더된다', () => {
    expect(toHavingSql('isNull', LHS, 'p')).toBe('SUM(e.amount) IS NULL');
    expect(toHavingSql('isNotNull', LHS, 'p')).toBe('SUM(e.amount) IS NOT NULL');
    expect(toHavingParams('isNull', 'p')).toEqual({});
  });

  it('16종 토큰이 모두 having 렌더를 갖는다(死 메타 0 — 빠진 토큰 없음)', () => {
    const tokens: QueryOp[] = [
      'eq', 'ne', 'gt', 'gte', 'lt', 'lte',
      'like', 'ilike', 'notLike', 'notIlike',
      'in', 'notIn', 'between', 'notBetween', 'isNull', 'isNotNull',
    ];
    for (const token of tokens) {
      expect(typeof toHavingSql(token, LHS, 'p')).toBe('string');
      expect(toHavingSql(token, LHS, 'p')).toContain('SUM(e.amount)');
    }
  });
});
