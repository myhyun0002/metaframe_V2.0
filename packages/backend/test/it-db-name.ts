/**
 * 통합 테스트 전용 DB 이름 — dev DB(예: ecommerce_copilot)를 절대 건드리지 않도록
 * 항상 '_test' 로 끝나는 이름을 쓴다(없으면 base 에 '_test' 를 붙인다).
 */
export function testDbName(): string {
  const base = process.env.DB_NAME ?? 'ecommerce_copilot';
  return base.endsWith('_test') ? base : `${base}_test`;
}
