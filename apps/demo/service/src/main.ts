import './demo-env';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { applyMetaframeHttpDefaults } from '@metaframe/backend';
import { AppModule } from './app.module';

/**
 * 데모 백엔드 부트스트랩 진입점.
 * 컴포지션 루트(AppModule)로 Nest 앱을 띄우고 HTTP 포트(PORT, 기본 4000)에서 수신한다.
 *
 * 운영: 프로세스 시작 시 1회 실행. create 단계에서 DB·Redis 연결을 초기화하므로 둘 중 하나라도
 * 안 떠 있으면 여기서 명확히 실패한다. listen 성공 후부터 데모 프론트(:4001)의 요청을 받는다.
 */
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // metaframe HTTP 공통 기본값(ETag off 등) — 조건부 304 가 프론트에서 연결 실패로 오인되는 함정을 차단한다.
  applyMetaframeHttpDefaults(app);
  const port = process.env.PORT ?? 4000;
  await app.listen(port);
}

void bootstrap();
