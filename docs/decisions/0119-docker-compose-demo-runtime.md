# ADR 0119 — Docker Compose 데모 실행 구성 (한 번에 up/down)

## 맥락
metaframe 은 라이브러리/프레임워크(L1)이고 화면 검증은 자체 데모 호스트(apps/demo·service+web)로 한다(ADR 0038). 지금까지 데모를 띄우려면 로컬에 Postgres·Redis 를 깔고 `demo:seed` → `demo:service` → `demo:web` 을 각각 손으로 돌려야 했다 — 의존(DB/Redis)·Node 버전·시드·포트를 매번 사람이 맞춰야 해 온보딩·재현이 번거로웠다. 소비 서비스(L2)는 이미 docker-compose 로 postgres·redis·backend·web 을 한 번에 기동/종료한다. 같은 경험을 데모에도 둔다.

## 결정
데모 풀스택을 docker-compose 로 묶어 `docker compose up -d --build` 한 번에 기동, `docker compose down` 으로 종료한다.

- **서비스 4개**: postgres:17 · redis:7 · service(NestJS·:4000) · web(Next.js·:4001).
- **prod 빌드 이미지**(사용자 선택): 소스 마운트·watch 가 아니라 이미지로 빌드해 실행한다. 코드 변경은 `--build` 재빌드로 반영한다.
- **시드 자동·멱등**: service 컨테이너가 뜨면 `seed-demo` 를 한 번 돌린 뒤 서버를 띄운다(같은 시드 두 번 = 중복 0·§3.11). DB·Redis 준비는 compose `depends_on(condition: service_healthy)` 가 보장한다.
- **DB**: 메타·동적 데이터가 한 DB(`metaframe_demo`)에 함께 — demo-env 가 DB_NAME 을 못 박는 기존 규약 그대로. 마이그레이션 없이 synchronize + 시드가 스키마를 소유한다(§3.19).
- **포트**: service 4000 · web 4001(기존 규약 유지) · postgres 5432 · redis 6379. 모두 `.env` 로 재정의 가능.
- **web 산출물 경로**: production build 는 `.next-build`(build-resilient·dev 의 `.next` 와 분리)라, 실행 컨테이너도 `NEXT_DIST_DIR=.next-build` 로 같은 폴더를 가리킨다.
- **백엔드 주소**: web 은 `API_BASE_URL=http://service:4000`(컨테이너 네트워크)로 RSC fetch·Next rewrites 프록시를 보낸다 — 브라우저는 same-origin `/api` 만 호출(CORS 0).
- service 이미지는 ts-node 시드를 컨테이너 안에서 돌려야 해 dev 의존성을 포함한 단일 스테이지로 둔다(데모 이미지 — 크기보다 단순·재현성 우선).

## 파일
- `docker-compose.yml`(루트) · `apps/demo/service/Dockerfile` · `apps/demo/web/Dockerfile` · `.dockerignore` · `.env.example`.

## 결과
- 한 명령으로 데모 전체가 뜨고(컨테이너 Node 20 이라 호스트 Node 버전·로컬 Postgres/Redis 설치 불필요), Docker Desktop 에서 한 번에 시작/중지된다.
- 계약 영향 0: 애플리케이션 코드·공개 표면 불변. 인프라(실행 방법) 추가일 뿐이다.

## 대안
- **dev 모드**(소스 마운트·hot reload): 개발 중 즉시 반영엔 편하나 구성이 무겁고 이미지가 깔끔하지 않아 보류. 필요해지면 compose override 파일로 후속 추가한다.
