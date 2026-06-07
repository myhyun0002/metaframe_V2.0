import { DataSourceOptions } from 'typeorm';
import { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import { buildDataSourceOptions } from '@metaframe/backend';

/**
 * 데모 DB 접속 옵션 단일 출처 — 공유 빌더(buildDataSourceOptions)에 데모 전용 DB 이름만 입힌다.
 * 데모는 자기 엔티티가 없으므로 엔티티 목록은 빈 배열이고, 프레임워크 엔티티는 각 모듈의
 * forFeature + autoLoadEntities 로 연결에 합류한다. 앱 부팅(app.module)과 시드 스크립트가 같이 쓴다.
 */

/** 데모 전용 DB 이름 — 공유 빌더의 기본 DB 와 분리해 데모 데이터를 격리한다. */
export function demoDatabaseName(): string {
  return process.env.DB_NAME ?? 'metaframe_demo';
}

/**
 * 공유 빌더 결과에 접속 DB 만 바꿔 입힌다. 빌더는 항상 Postgres 옵션을 돌려주므로 여기 한 곳에서만
 * 그 타입으로 좁힌다(union 재정의 경계). overrides 는 관리 접속(synchronize 끔) 같은 부분 재정의용.
 */
export function withDatabase(
  database: string,
  overrides: Partial<PostgresConnectionOptions> = {},
): DataSourceOptions {
  const base = buildDataSourceOptions([]) as PostgresConnectionOptions;
  return { ...base, database, ...overrides };
}

/** 데모 백엔드의 TypeORM 접속 옵션. host·port·계정은 공유 빌더의 환경변수 해석을 그대로 쓴다. */
export function buildDemoDataSourceOptions(): DataSourceOptions {
  return withDatabase(demoDatabaseName());
}
