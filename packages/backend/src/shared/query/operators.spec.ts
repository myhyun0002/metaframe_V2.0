import { FindOperator } from 'typeorm';
import { toFindOperator } from './operators';
import { QueryOp } from './query-spec';

/**
 * 연산자 레지스트리 단위 테스트 — 9종 토큰이 기대한 FindOperator(type·value)로 매핑되는지 고정한다.
 * 死 메타 0: 선언된 모든 토큰이 실제 매핑 경로를 가진다는 증명(it 테스트가 실 SQL 을 잇는다).
 */
describe('toFindOperator (연산자 레지스트리)', () => {
  // FindOperator 내부 type/value 를 읽어 매핑 형상을 검사한다(외부 경계라 접근 캐스팅 허용).
  const shapeOf = (op: FindOperator<unknown>) =>
    op as unknown as { type: string; value: unknown };

  it('비교 토큰은 대응 FindOperator type 으로, 값은 그대로 바인딩된다', () => {
    expect(shapeOf(toFindOperator('eq', 7)).type).toBe('equal');
    expect(shapeOf(toFindOperator('eq', 7)).value).toBe(7);
    expect(shapeOf(toFindOperator('gte', 5)).type).toBe('moreThanOrEqual');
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

  it('in 은 배열을, between 은 [lo,hi] 를 받는다', () => {
    expect(shapeOf(toFindOperator('in', [1, 2, 3])).type).toBe('in');
    expect(shapeOf(toFindOperator('in', [1, 2, 3])).value).toEqual([1, 2, 3]);
    const between = shapeOf(toFindOperator('between', [10, 20]));
    expect(between.type).toBe('between');
    expect(between.value).toEqual([10, 20]);
  });

  it('isNull 은 값 없이 IsNull 을 만든다', () => {
    expect(shapeOf(toFindOperator('isNull')).type).toBe('isNull');
  });

  it('9종 토큰이 모두 FindOperator 를 돌려준다(死 메타 0 — 빠진 토큰 없음)', () => {
    const tokens: QueryOp[] = ['eq', 'ne', 'gte', 'lte', 'like', 'ilike', 'in', 'between', 'isNull'];
    for (const token of tokens) {
      expect(toFindOperator(token, token === 'between' ? [1, 2] : 1)).toBeInstanceOf(FindOperator);
    }
  });
});
