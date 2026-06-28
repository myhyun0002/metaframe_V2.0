# syntax=docker/dockerfile:1
#
# metaframe 데모 백엔드(NestJS) prod 이미지.
#
# monorepo 워크스페이스 전체를 받아 L1 백엔드(@metaframe/backend·dist)와 데모 service(nest build·dist)를
# 빌드한다. 컨테이너가 뜨면 멱등 시드(seed-demo)를 한 번 돌려 메타·데모 데이터를 채운 뒤 HTTP(:4000)를
# 띄운다. DB·Redis 준비는 docker-compose 의 depends_on(healthy)가 보장한다. ts-node 기반 시드를 컨테이너
# 안에서 돌려야 해 dev 의존성을 포함한 단일 스테이지로 둔다(데모 이미지 — 크기보다 단순·재현성 우선).
FROM node:20-slim
WORKDIR /app

# 워크스페이스 매니페스트가 packages/*·apps/demo/*·apps/demo-app 에 흩어져 있어 전체를 복사한 뒤 설치한다
# (.dockerignore 가 호스트 node_modules·빌드 산출물을 제외하므로 깨끗한 컨텍스트가 들어온다).
COPY . .
RUN npm ci

# L1 백엔드(dist) → 데모 service(dist) 순서로 빌드한다(service 가 @metaframe/backend 의 dist 를 소비).
RUN npm run build -w @metaframe/backend \
 && npm exec -w metaframe-demo-service -- nest build

WORKDIR /app/apps/demo/service
# NODE_ENV 는 compose 가 정한다 — 데모 service 는 synchronize 로 스키마를 만들어야 해(§3.19) production 이 아니어야 한다.
ENV PORT=4000
EXPOSE 4000

# 멱등 시드(같은 시드를 두 번 돌려도 중복이 쌓이지 않음) 후 컴파일된 서버를 띄운다.
CMD ["sh", "-c", "npm run seed && node dist/main.js"]
