# syntax=docker/dockerfile:1
#
# metaframe 데모 프론트(Next.js) prod 이미지.
#
# @metaframe/web 은 TS 소스로 배포되므로 Next 가 앱과 함께 컴파일한다(transpilePackages·자체 빌드 0).
# production build 산출물은 .next-build 로 분리되므로(build-resilient + next.config 의 NEXT_DIST_DIR),
# 실행(next start)도 같은 NEXT_DIST_DIR=.next-build 를 가리켜야 한다. API_BASE_URL 은 컨테이너 네트워크의
# service(:4000)를 가리키고(RSC fetch + Next rewrites 프록시), 브라우저는 same-origin /api 만 호출한다(CORS 0).
FROM node:20-slim
WORKDIR /app

# 컨테이너 네트워크상의 백엔드 주소 — 빌드 시 번들(next.config env)과 런타임(RSC fetch·rewrites)에 함께 쓰인다.
ARG API_BASE_URL=http://service:4000
ENV API_BASE_URL=$API_BASE_URL

# 워크스페이스 전체 복사 후 설치(매니페스트가 흩어져 있고 transpilePackages 가 packages/web 소스를 컴파일한다).
COPY . .
RUN npm ci

# prebuild(gen:screens) → next build. 비결정 빌드 워커 레이스만 한정 재시도하는 래퍼(build-resilient)다.
RUN npm run build -w metaframe-demo-web

WORKDIR /app/apps/demo/web
ENV NODE_ENV=production
ENV PORT=4001
# 실행이 production build 산출물(.next-build)을 가리키게 한다(dev 의 .next 와 분리된 폴더).
ENV NEXT_DIST_DIR=.next-build
EXPOSE 4001

CMD ["npm", "run", "start"]
