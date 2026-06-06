import type { Config } from 'jest';

/**
 * 통합 테스트 설정 — 실제 인프라(Postgres)가 필요한 어댑터 검증.
 * 선행: 로컬 PostgreSQL(localhost:5432)에 copilot 역할이 있어야 한다.
 * 전용 테스트 DB(<DB_NAME>_test)는 globalSetup 이 자동 생성하며, dev DB 는 절대 건드리지 않는다.
 * 단위 테스트(`npm test`)와 분리해, 인프라 없이도 단위 게이트가 항상 도는 것을 보장한다.
 */
const config: Config = {
  rootDir: 'src',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: '.*\\.int-spec\\.ts$',
  // 1) dotenv 로 .env DB_* 를 올리고 2) DB_NAME 을 전용 '_test' DB 로 강제한다(순서 중요).
  setupFiles: ['dotenv/config', '<rootDir>/../test/jest-it-setup.ts'],
  // 테스트 전용 DB 를 1회 생성한다(이미 있으면 무시).
  globalSetup: '<rootDir>/../test/jest-it-global-setup.ts',
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }],
  },
  testEnvironment: 'node',
  clearMocks: true,
  // 통합 테스트는 단일 공유 Postgres 를 쓴다. 병렬 워커가 동시에 synchronize(DDL) 하면
  // CREATE TYPE/TABLE 가 충돌하므로 직렬로 돈다.
  maxWorkers: 1,
};

export default config;
