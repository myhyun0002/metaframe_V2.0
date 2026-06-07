import type { NextConfig } from 'next';

/**
 * 데모 Next.js 앱 설정. 핵심은 데모 백엔드(:4000)로의 dev↔API 프록시다.
 *
 * 역할: 브라우저가 보는 `/api/*` 요청을 같은 오리진에서 받아 데모 백엔드(`API_BASE_URL`, 기본 :4000)로
 * 되넘긴다(rewrites) — 브라우저가 백엔드를 직접 치지 않으므로 CORS 가 필요 없다. RSC 의 서버측 fetch
 * (@metaframe/web/lib/api)도 같은 `API_BASE_URL` 을 쓰도록 env 로 기본값을 주입한다(.env 없이도 :4000).
 * 운영: dev 에서 Next(:4001)와 Nest(:4000)를 따로 띄운다.
 */
const API_BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  // 워크스페이스 루트에 lockfile 이 있어 Next 의 루트 추론이 흔들릴 수 있다 — 추적 기준을 이 앱으로 고정.
  outputFileTracingRoot: import.meta.dirname,
  // 프레임워크 프론트 패키지는 TS 소스 배포 — Next 가 앱과 함께 컴파일한다(자체 빌드 0).
  transpilePackages: ['@metaframe/web'],
  // RSC fetch(@metaframe/web/lib/api)가 읽는 API_BASE_URL 의 데모 기본값(:4000)을 번들에 주입한다.
  env: { API_BASE_URL },
  async rewrites() {
    // 브라우저의 same-origin /api 호출을 데모 백엔드로 프록시 (CORS 회피 + 백엔드 경계 단일화)
    return [{ source: '/api/:path*', destination: `${API_BASE_URL}/:path*` }];
  },
  // 빌드 게이트는 타입체크·컴파일이 담당한다 — 데모엔 ESLint 설정이 없으므로 빌드에서 돌리지 않는다.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
