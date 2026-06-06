import type { Config } from 'jest';

/**
 * 도메인·유스케이스 단위 테스트 설정.
 * - DB·네트워크·NestJS 부팅 없이 순수 객체 + Mock 포트만 테스트한다 (ms 단위).
 * - 인프라가 필요한 통합 테스트(*.int-spec.ts)는 제외한다 → jest.it.config.ts 가 담당.
 */
const config: Config = {
  rootDir: 'src',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: '.*\\.spec\\.ts$',
  testPathIgnorePatterns: ['\\.int-spec\\.ts$'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }],
  },
  testEnvironment: 'node',
  clearMocks: true,
};

export default config;
