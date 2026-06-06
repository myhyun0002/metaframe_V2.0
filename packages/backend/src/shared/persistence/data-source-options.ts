import { DataSourceOptions } from 'typeorm';

/**
 * 환경변수(DB_*)로 Postgres DataSource 옵션을 만든다(엔티티 목록은 모듈이 주입).
 * 값이 없으면 로컬 PostgreSQL(localhost:5432) 기본값을 쓴다.
 * dev 에서는 synchronize 로 스키마를 자동 반영하고, production 에서는 끈다(마이그레이션 전제).
 * 운영: 부팅 시 각 모듈의 TypeORM 설정이 이걸 호출해 커넥션 옵션을 받는다. 순수 함수라 매번 같은
 * 입력에 같은 결과 — 재호출이 안전하다. 단, jest 에서 '_test' DB 가 아니면 던져서 부팅을 막는다.
 */
export function buildDataSourceOptions(
  entities: DataSourceOptions['entities'],
): DataSourceOptions {
  // 대상 DB 이름을 먼저 확정한다 — 아래 테스트 안전장치의 판단 기준이 된다.
  const database = process.env.DB_NAME ?? 'ecommerce_copilot';
  // jest 안에서 통합 테스트는 파괴적 synchronize(true) 를 돌린다 — 전용 '_test' DB 가 아니면
  // dev DB 가 지워질 수 있으므로 즉시 중단한다(dev 데이터 실수 삭제 원천 차단).
  if (process.env.JEST_WORKER_ID !== undefined && !database.endsWith('_test')) {
    throw new Error(
      `통합 테스트는 이름이 '_test' 로 끝나는 전용 DB 에서만 돈다(파괴적 synchronize 보호). ` +
        `현재 DB_NAME=${database}. jest.it 설정이 테스트 DB 를 강제한다.`,
    );
  }
  return {
    type: 'postgres',
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    database,
    username: process.env.DB_USER ?? 'copilot',
    password: process.env.DB_PASSWORD ?? 'copilot',
    entities,
    synchronize: process.env.NODE_ENV !== 'production',
  };
}
