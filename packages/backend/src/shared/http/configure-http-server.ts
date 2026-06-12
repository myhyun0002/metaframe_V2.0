import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * metaframe 백엔드 HTTP 서버의 공통 기본값을 적용하는 부트스트랩 헬퍼.
 *
 * 무엇: 소비 앱(데모·L2)의 부트스트랩(main.ts)이 NestFactory.create 직후·listen 전에 1회 호출한다.
 * metaframe 백엔드가 어떤 호스트에서 뜨든 동일한 HTTP 기본값을 갖도록 한 곳에 모은 설정 지점이다.
 *
 * 운영: 호출하지 않으면 express 기본값이 그대로라 아래 ETag 함정이 남는다. 호출은 멱등(설정 덮어쓰기)이며
 * 부수효과는 app 인스턴스 설정뿐이다.
 *
 * ETag 비활성: metaframe API 응답은 세션 인증·동적·권한별이라 HTTP 조건부 캐싱(ETag/If-None-Match)이
 * 부적절하다. express 가 GET JSON 응답에 자동으로 붙이는 weak ETag 가 켜져 있으면, 브라우저가 재방문 시
 * If-None-Match 로 304(Not Modified·본문 없음)를 받는다. 프론트(@metaframe/web)의 클라이언트 fetch 는
 * 비-2xx 응답을 실패로 처리하므로, 본문 없는 304 가 "서버에 연결하지 못했어요" 로 오인된다. 끄면 항상
 * 200+본문이라 조건부 304 경로 자체가 사라진다.
 */
export function applyMetaframeHttpDefaults(app: NestExpressApplication): void {
  // express 의 자동 ETag 생성을 끈다 — 조건부 요청에 304 를 돌려주는 경로 자체를 제거한다.
  app.set('etag', false);
}
