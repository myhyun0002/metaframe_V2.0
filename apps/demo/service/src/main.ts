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
  // 모바일 데모 앱(apps/demo-app·Vite :4002)은 다른 오리진에서 브라우저로 이 백엔드를 직접 친다 — CORS 허용이
  // 없으면 브라우저가 요청을 막는다. 세션 쿠키를 함께 보내므로 credentials 를 켜고 오리진을 명시한다(와일드카드는
  // credentials 와 양립 불가). 데모 웹(:4001)은 서버사이드 fetch 라 CORS 무관하므로 앱 오리진만 허용한다.
  // 여러 오리진(실기기 LAN IP 등)은 APP_ORIGIN 을 콤마로 나열한다.
  app.enableCors({
    origin: (process.env.APP_ORIGIN ?? 'http://localhost:4002').split(','),
    credentials: true,
  });
  const port = process.env.PORT ?? 4000;
  await app.listen(port);
}

void bootstrap();
