# metaframe V2.0

**범용 메타 어드민 프레임워크** — 메뉴·화면·그리드·검색·버튼·공통코드·용어(라벨)·동적 엔티티까지를
**DB 메타데이터**로 구동하는 사이트 기반(L1). 화면 하나를 추가하는 일이 "코드 작성"이 아니라
"메타 행 insert"가 되도록 설계됐다. 특정 비즈니스 도메인 개념을 포함하지 않는다.

> **2.0 라인.** 이 저장소는 원본 [metaframe](https://github.com/myhyun0002/metaframe.git)에서 갈라져 나온
> 독립 진화 라인이다. 원본의 코드 기반을 출발점으로 삼되, 이후 작업은 원본과 별개로 이 repo
> (`metaframe_V2.0`)에 쌓인다 — 원본을 자동으로 따라가지 않는다.

## 무엇이 들어 있나

| 패키지 | 내용 | 소비 방식 |
|---|---|---|
| `@metaframe/backend` (`packages/backend`) | NestJS 모듈 5종 — **platform**(메뉴·화면·컬럼·버튼·공통코드·용어 레지스트리 + Redis 캐시), **dynamic-entity**(화면에서 엔티티 정의→DDL 게이트→제네릭 REST `/data/:entity`→화면 동기화), **credential**(외부 API 키 보관소 포트), **auth**(세션 인증+RBAC 4계층·opt-in), **file**(범용 파일 업로드 — StoragePort+로컬 디스크 baseline·HTTP `/files`·고아 GC·opt-in) + 공유 인프라(BaseOrmEntity·grid-query 서버 쿼리 엔진·DataSource 빌더·PG 오류 사용자 안내) + 멱등 시드 헬퍼 | tsc 빌드 산출물(dist) — 루트 진입점만 공개(`exports` 맵) |
| `@metaframe/web` (`packages/web`) | Next.js(App Router) 컴포넌트/라이브러리 — 데이터 그리드(엑셀식 2단계 편집·범위선택·복붙·undo)·화면 엔진(grid/master-detail 템플릿)·앱 셸(사이드바·탑바·⌘K)·메뉴 빌더·필드타입 레지스트리·디자인 토큰(`styles/tokens.css`) | TS 소스 배포 — 소비 앱이 `transpilePackages` 로 컴파일. react·next 는 peer |

스택: TypeScript·NestJS·Next.js·PostgreSQL(TypeORM)·Redis. 크롤링·큐 같은 서비스 특화 기술은 없다.

## 새 프로젝트에서 가져오기

```bash
# 1) submodule 로 포함 (또는 폴더 복붙 — file: 은 경로만 본다)
git submodule add https://github.com/myhyun0002/metaframe_V2.0.git metaframe

# 2) 소비 앱 package.json 에 file: 의존
#    "@metaframe/backend": "file:./metaframe/packages/backend"
#    "@metaframe/web":     "file:./metaframe/packages/web"
#    (npm workspaces 루트라면 workspaces 에 "metaframe/packages/*" 추가)

# 3) clone 시 submodule 까지
git clone --recurse-submodules <your-repo>   # 또는 git submodule update --init
```

- 백엔드: 컴포지션 루트에서 `PlatformModule`·`DynamicEntityModule`·`CredentialModule` import(인증은 `AuthModule`,
  파일 업로드는 `FileModule` 을 올린 호스트만 활성 — opt-in), TypeORM 루트 연결에 `autoLoadEntities: true`. 파일 저장소는
  기본 로컬 디스크이고 L2 는 `StoragePortRegistry` 에 자기 어댑터(S3 등)를 등록해 교체한다. 시드는 `seedCommonCodes`·
  `seedScreen`·`seedSettingsScreens`·`seedDynamicEntities`·`cleanupRetiredScreens` 를 서비스 시드 스크립트에서 조립
  호출(전부 멱등).
- 프론트: `next.config` 에 `transpilePackages: ['@metaframe/web']`, tsconfig `paths` 에
  `"@metaframe/web/*": ["./metaframe/packages/web/src/*"]`, `globals.css` 에서
  `@import '@metaframe/web/styles/tokens.css'` + `@source '<패키지 src 실경로>'`(Tailwind v4 스캔).
  셸 브랜딩(상호명·태그라인)은 `DesktopSidebar`/`AppTopbar` props 로 주입한다.

## 개발

```bash
npm install
npm run build      # @metaframe/backend tsc → dist
npm test           # 단위(순수 도메인·ms 단위)
npm run test:it    # 통합(로컬 Postgres 필요 — '<DB>_test' 전용 DB 자동 생성)
npm run depcruise  # 헥사고날 모듈 경계 게이트
```

## 문서

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 절대 아키텍처 규칙(헥사고날·Modular Monolith·경계 강제)
- [docs/decisions/](docs/decisions/) — ADR 누적(번호순). 프레임워크의 모든 설계 결정과 근거
- [docs/specs/](docs/specs/) — 기능 설계서(그리드·메타 플랫폼·master-detail·엔티티 self-hosting 등)

문서 운영은 "한 일을 또 하지 않고 결정·설계를 누적"하는 ADR/스펙 체계를 따른다 — 새 결정은
`docs/decisions/NNNN-제목.md` 로 추가하고, 코드 변경과 같은 커밋(또는 인접 커밋)으로 둔다.
