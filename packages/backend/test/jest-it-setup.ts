import { testDbName } from './it-db-name';

/**
 * 각 jest 워커에서 dotenv/config 로 .env 를 올린 뒤 실행된다.
 * DB_NAME 을 전용 테스트 DB 로 강제해, 통합 테스트의 파괴적 synchronize 가
 * dev DB 가 아니라 '_test' DB 에만 닿게 한다.
 */
process.env.DB_NAME = testDbName();
