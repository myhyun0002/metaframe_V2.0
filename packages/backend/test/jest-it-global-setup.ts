import 'dotenv/config';
import { DataSource } from 'typeorm';
import { testDbName } from './it-db-name';

/**
 * 통합 테스트 1회 사전준비 — 전용 테스트 DB 를 만든다(이미 있으면 무시).
 * postgres 기본 DB 에 붙어 CREATE DATABASE 만 한다(파괴 작업 없음).
 */
export default async function globalSetup(): Promise<void> {
  const database = testDbName();
  const admin = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USER ?? 'copilot',
    password: process.env.DB_PASSWORD ?? 'copilot',
    database: 'postgres',
  });
  await admin.initialize();
  try {
    await admin.query(`CREATE DATABASE "${database}"`);
  } catch (err) {
    // 42P04 = duplicate_database — 이미 있으면 그대로 둔다.
    if ((err as { code?: string }).code !== '42P04') {
      throw err;
    }
  } finally {
    await admin.destroy();
  }
}
