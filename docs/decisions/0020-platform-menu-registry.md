# ADR 0020 — platform 모듈: 메뉴 메타 레지스트리 (Postgres + Redis) + 메뉴 관리 화면

- 상태: 채택됨
- 날짜: 2026-06-03
- 관련: [어드민 역량 백로그](../specs/2026-06-03-admin-capabilities-backlog.md), [0018 어드민 파운데이션](0018-admin-foundation-adoption.md), [ARCHITECTURE §4·§5](../../ARCHITECTURE.md), [CLAUDE.md §7](../../CLAUDE.md)

## 맥락

목표는 "모든 화면 공통 → 궁극엔 설정으로 화면 구성"이다. 그 첫 기둥으로 **메뉴를 코드(`web/lib/config/navigation.ts` 하드코딩)가 아니라 데이터(DB)로** 관리한다(설정 레지스트리 I 의 메뉴 부분). 특정 화면 전용이 아니라 **앱 전역 공통 설정**이다. 사용자 결정: 새 `platform` 모듈 + Postgres + Redis(지금 둘 다) + 풀 CRUD 관리 화면.

## 결정

### ① 새 `platform` 모듈 (헥사고날) — 앱 설정 레지스트리
- `src/platform/` 신설. 앱 전역 설정(지금=메뉴, 이후=그리드 메타·용어, 설정 레지스트리 I)을 소유하는 모듈. 다른 도메인 모듈(sourcing/catalog/recommendation)과 독립 — 프론트가 HTTP API 로 소비(§7.2). 다른 백엔드 모듈은 platform 에 의존하지 않는다.

### ② 메뉴 모델 — flat 행 + parentId 트리
- `Menu`(도메인 순수 모델): `id`·`label`·`path`(기존 라우트 문자열)·`icon`(아이콘 이름)·`parentId`(nullable, 중첩)·`sortOrder`·`visible`·`permission?`(향후 RBAC). 플랫 행으로 저장, 읽을 때 `parentId` 로 **트리 조립**(도메인 순수 함수).
- 영속: TypeORM `MenuOrmEntity`(`menu` 테이블, `BaseOrmEntity` 상속). 컬럼마다 운영 의미 주석.

### ③ Postgres = 단일 원천, Redis = read-through 캐시
- 쓰기(CRUD)는 Postgres. 읽기(`GET /menus` 네비 트리)는 **Redis 캐시**(키 예 `platform:menus:tree`) → 미스 시 Postgres 로드·트리 조립·캐시. **CRUD 쓰기마다 캐시 무효화**(write-invalidate). 멱등·재실행 안전.
- 포트: out `MenuRepository`(Postgres)·`MenuCache`(Redis). Redis 연결은 env `REDIS_URL`(기본 `redis://localhost:6379`) — Postgres 처럼 **로컬 네이티브**(도커 없음). Redis 미가동이면 부팅 시 명확히 실패(맥락 로그).

### ④ API — 읽기(셸용)·CRUD(관리용)
- `GET /menus` → 네비 트리(캐시). 프론트 셸·⌘K 가 이걸 읽어 렌더(하드코딩 `navigation.ts` 대체).
- `POST /menus`·`PATCH /menus/:id`·`DELETE /menus/:id`·정렬/중첩 변경 — 메뉴 관리 화면이 호출.

### ⑤ 프론트 — 셸이 API 로 메뉴 렌더 + 메뉴 관리 화면(첫 CRUD 화면)
- 셸 사이드바·⌘K 가 `GET /menus`(RSC fetch)로 렌더. **중첩 메뉴**(상위/하위 그룹) 지원. `navigation.ts` 하드코딩 제거(또는 폴백만).
- **메뉴 관리 화면**(`/settings/menus` 등): 풀 CRUD — 목록(트리)·생성·수정·삭제·중첩·순서. 이 프로젝트 **첫 쓰기 화면**이라 폼(react-hook-form + zod)·CRUD·낙관적 갱신/무효화 패턴을 여기서 처음 세워 **재사용 자산**으로 남긴다.

### ⑥ 시드 — 기존 메뉴 이관(빈 시작 아님)
- 현재 하드코딩된 `브랜드 랭킹 → /brands` 를 **메뉴 시드 행**으로 이관(네비 안 끊기게). denylist 와 달리 메뉴는 기존 화면을 등록해야 하므로 시드 필요. 이후 관리 화면에서 추가.

### ⑦ 범위(정직) — "메뉴 빌더" ≠ "화면 빌더"
- 이 화면은 **네비 트리(라벨·중첩·순서·어느 *기존* 라우트)를 관리**한다. 메뉴 추가로 *없던 기능 화면*이 생기진 않는다 — 그건 화면 레지스트리 캡스톤(path→config 렌더 화면). 지금은 메뉴 빌더, 궁극은 화면 빌더(단계 다름).

## 빌드 순서 (각 사이클 = /next 1회 + 실측 게이트)
1. **platform 백엔드**: 모듈 + `Menu` 도메인/트리 + Postgres + **Redis 배선**(read-through·무효화) + `GET /menus`·CRUD API + 시드. 게이트: API 로 메뉴 트리 반환·CRUD 동작·Redis 캐시/무효화 실측(psql·curl·redis-cli).
2. **셸이 API 소비**: 사이드바·⌘K 가 `/menus` 로 렌더(navigation.ts 대체), 중첩 표시. 게이트: DB 메뉴가 셸에 뜸·중첩.
3. **메뉴 관리 화면**: 풀 CRUD UI(폼·트리·정렬·삭제). 게이트: 브라우저서 메뉴 생성/수정/삭제→셸 즉시 반영(캐시 무효화) 실측.

## 결과
- 메뉴가 DB+Redis 로 관리되고 화면(셸)은 그걸 렌더 → 메뉴는 더 이상 화면별 코드가 아니라 **공통 데이터**. 이후 그리드 메타·용어도 같은 platform 모듈로 확장(설정 레지스트리 I 완성).
- 첫 CRUD/폼 화면이 서서 프레임워크 쓰기 역량(폼·검증·낙관적 갱신)을 확보.
- 서버사이드 그리드(ADR 0019)는 **이 다음으로 재배치**(메뉴 공통화 우선).

## 대안 / 기각
- **navigation.ts 하드코딩 유지**: 화면마다·배포마다 코드 수정. 공통화 목표와 배치. 기각.
- **완전 제네릭 데이터 엔드포인트**(아무 테이블): 모듈 경계 위반(ARCHITECTURE). platform 은 "앱 설정"이라는 명확한 도메인만 소유. 기각.
- **Redis 나중**: 사용자가 지금 DB+Redis 패턴 확립 원함 → 채택(메뉴 규모엔 과하지만 패턴 선확립).
