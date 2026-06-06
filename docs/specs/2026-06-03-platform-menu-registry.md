# platform 모듈 — 메뉴 메타 레지스트리 (Postgres + Redis) + 메뉴 관리 화면

- 날짜: 2026-06-03
- 단계: 1단계 — 어드민 설정 레지스트리(I, 메뉴 부분)
- 관련: [ADR 0020](../decisions/0020-platform-menu-registry.md), [어드민 역량 백로그](2026-06-03-admin-capabilities-backlog.md), [ARCHITECTURE](../../ARCHITECTURE.md), [CLAUDE.md §7](../../CLAUDE.md)
- 상태: 🟡 설계 완료 / 구현 전 — **다음 `/next` = 사이클 1**

## 목적
메뉴를 코드 하드코딩(`web/lib/config/navigation.ts`)이 아니라 **데이터(Postgres+Redis)**로 관리하고, 메뉴를 만드는 **관리 화면**을 둔다. 모든 화면 공통 설정의 첫 기둥(설정 레지스트리 I). 특정 화면 전용 아님.

## 빌드 순서 (각 = /next 1회 + 실측 게이트)

### 사이클 1 — platform 백엔드 (← **이번 /next**)
1. **새 모듈 `src/platform/`**(헥사고날: domain/application/adapter). AppModule 에 `PlatformModule` 등록.
2. **도메인**: `Menu` 순수 모델(`id·label·path·icon·parentId·sortOrder·visible·permission?`) + 플랫 목록→트리 조립 순수 함수(parentId 기준, sortOrder 정렬). 단위 테스트(트리 조립·정렬·중첩).
3. **영속(Postgres)**: `MenuOrmEntity`(`menu` 테이블, `BaseOrmEntity` 상속, 컬럼별 운영 주석)·`TypeOrmMenuRepository`(CRUD). DataSource 에 엔티티 추가(`autoLoadEntities`/모듈 forFeature).
4. **캐시(Redis)**: out-port `MenuCache` + `RedisMenuCache`(ioredis 또는 @nestjs/cache) — `GET /menus` read-through(키 `platform:menus:tree`), CRUD 쓰기 시 무효화. env `REDIS_URL`(기본 `redis://localhost:6379`). **Redis 로컬 네이티브 필요**(도커 없음) — 미가동 시 부팅 명확 실패.
5. **API**(in/web `MenuController`): `GET /menus`(캐시된 트리)·`POST /menus`·`PATCH /menus/:id`·`DELETE /menus/:id`. DTO+검증(class-validator). 유스케이스: `ListMenus`(읽기)·`ManageMenu`(CRUD).
6. **시드**: 기존 `브랜드 랭킹 → /brands` 1행을 메뉴로 적재(스크립트 또는 마이그레이션·멱등). 네비 안 끊기게.
7. **게이트(사이클1)**: 단위(트리·유스케이스)·통합(Postgres CRUD 왕복·Redis 캐시/무효화)·depcruise(platform 경계·shared 규칙)·build green. 🔴 실측: 서버 띄워 `GET /menus` 트리 반환→`POST` 로 메뉴 추가→`GET` 에 반영(캐시 무효화 확인, redis-cli/curl/psql).

### 사이클 2 — 셸이 API 소비
- 셸 사이드바·⌘K 가 `GET /menus`(RSC fetch)로 렌더, `navigation.ts` 하드코딩 대체. **중첩 메뉴**(상위/하위 그룹) 표시. 게이트: DB 메뉴가 셸에 뜸·중첩·현재경로 활성.

### 사이클 3 — 메뉴 관리 화면 (첫 CRUD 화면)
- `/settings/menus`(또는 `/menus`): 풀 CRUD UI — 트리 목록·생성/수정 폼(label·path·icon·parent·order·visible)·삭제·중첩·정렬. 폼=react-hook-form+zod(첫 폼 패턴, 재사용 자산). 게이트: 브라우저서 생성/수정/삭제→셸 즉시 반영(캐시 무효화) 실측.

## 경계·원칙
- platform 은 프론트가 HTTP API 로만 소비(§7.2). 다른 백엔드 모듈은 platform 에 의존 안 함. 메뉴 `path` 는 문자열(프론트 라우트) — 모듈 간 결합 없음.
- 도메인 순수(Redis/TypeORM 은 어댑터). Redis 값·연결 비밀은 로그 금지(§3.3/3.4). 메뉴는 비밀 아님.
- 토큰·메시지 단일출처(프론트). CRUD 화면 문구도 `lib/messages.ts`.

## 비범위 / 다음
- 그리드 메타·용어 레지스트리(설정 I 나머지) — platform 모듈에 이후 확장.
- 화면 레지스트리(path→config 렌더 화면) = 캡스톤(메뉴는 기존 라우트만 가리킴).
- 서버사이드 그리드(ADR 0019) — 메뉴 시스템 다음으로 재배치.
- 권한(permission) 실제 강제 — 인증(H) 빌드 때.
