# OVERVIEW.md — 전체 설계 누적 지도

> **마지막 갱신: 2026-06-12**
> (최신: **B2B 멀티테넌트 아크(S1~S6) 코드 완성(2026-06-12·ADR 0058~0063) — 데모 시각 검증 사용자 대기** — 요청별 실해석(RequestTenantContext)·is_super/is_admin+활성 전환(우회 0·격리 단일 경로)·위임 경계(가진 것만)·계정/역할/권한 HTTP(super·admin 영역)·세션 키 정정·web super 콘솔+활성 도메인 선택기·web 도메인 관리 화면. **S6**: 도메인 관리 데모 화면(계정/역할/권한 CRUD·역할 부여/회수·권한 부여 위임 선택지)·is_admin 시드(dadmin). backend test:it 178 파리티 불변(+S1~S4b 17=195)·demo:check·web .mjs 46. 직전: **B2B 멀티테넌트 S5 구현 완료(2026-06-12·ADR 0062) — web super 콘솔 + 활성 도메인 선택기** — `tenant-admin-client`(L1·apiFetch)·`TenantSwitcher`(상단바·super 만·전환=POST+새로고침)·`AuthPrincipal` web +isSuper/isAdmin·super 콘솔 데모 라우트(도메인 목록/생성·운영자 지정)·데모 시드 super+도메인 2개·`MANAGE_DOMAINS_USE_CASE` 공개. demo:check(web+service tsc)·web .mjs 46·backend 게이트 불변. 직전: **B2B 멀티테넌트 S4 구현 완료(2026-06-12·ADR 0061) — 계정/역할/권한 HTTP(super·admin 영역)** — super 영역(`/super/domains·active-domain·domain-admin`)+admin 영역(`AdminController` @RequireAdmin·`/admin/accounts·roles·permissions`+역할/권한 부여[위임]·회수·계정 해시 비노출 AccountView)·ManageDomainAccounts 가 admin 단일 in-port·저장소 +목록/회수/프로필 메서드. ★세션 키 테넌트 비의존 정정(0052 §1). test:it **195(★178 파리티+S1~S4b 17)**. 직전: **B2B 멀티테넌트 S4a 구현 완료 — super 영역 HTTP + 세션 키 정정** — `ManageDomains`(platform·DomainRegistry out-port·cross-domain)·SuperController `/super/domains`(목록/생성)·`/super/active-domain`(전환 존재검증)·`/super/domain-admin`(활성 도메인 운영자 지정·is_admin+admin 역할). ★**세션 키를 테넌트 비의존 `auth:sess:{sid}` 로 정정**(요청-해석 테넌트 도입 후 read/write 키 갈림 버그·super 전환 영속 안 되던 것 해결·0052 §1 정정). test:it **191(★178 파리티+S1~S4a 13)**. 직전: **B2B 멀티테넌트 S3 구현 완료(2026-06-12·ADR 0060) — 위임 경계(admin 은 가진 권한만 위임)** — 순수 `permissionsBeyondGrants`·`ManageDomainAccountsService`(ManageAuthAccounts 재사용+경계 검사: 권한 부여 ⊆ 부여자 권한·역할 부여 시 역할 권한 전부 ⊆ 부여자·타 도메인 역할 404·super 면제)·저장소 +findRoleById/permissionKeysOfRole. test:it **188(★178 파리티+S1~S3 스파이크 10)**. 직전: **B2B 멀티테넌트 S2 구현 완료(2026-06-12·ADR 0059) — is_super/is_admin + 활성 도메인 전환(scope 안전·우회 아님)** — users +is_super/is_admin·AuthPrincipal +두 플래그·세션 activeDomainId(로그인 기본=홈)·미들웨어 활성 분기(super 만 전환·★데이터는 활성 테넌트 한 곳으로만 스코프=격리 단일 경로·우회 0)·`@RequireSuper`/`@RequireAdmin` 게이트(메타 주도 분기 0)·`SuperController` POST/GET /super/active-domain. test:it **183(★178 파리티+S1 2+S2 3: super 전환 격리 HTTP 실측)**. AuthPrincipal +2필드는 미발송 인증 묶음 합류=라이브 파괴 0. 직전: **B2B 멀티테넌트 S1 구현 완료(2026-06-12·ADR 0058) — 요청별 테넌트 실해석** — `RequestTenantContext`(shared·`AsyncLocalStorage<number>` 요청 바인딩·`domainId()=store??fallback`·CurrentPrincipalContext 동형)·**PlatformModule 이 RequestTenantContext(Static 폴백)를 TENANT_CONTEXT 로 제공**(★"AuthModule override"는 NestJS 모듈 스코프상 platform 리포지토리에 역전파 0 이라 기각·미바인딩=정적 폴백=파리티)·principal-binding 미들웨어 2단 바인딩(홈 테넌트로 snapshot 로드→활성 테넌트로 요청 실행·일반 홈=활성·super 분기 S2). test 241·test:it **180(★178 파리티 불변+스파이크 2: run(A)/run(B) 격리)**·depcruise/dist green. L2 통보 불필요(순수 내부 진화). 직전: **범용 파일 업로드 s1+s2 구현 완료(2026-06-12·ADR 0055~0057) — 데모 시각 검증 대기** — 백엔드 FileModule(StoragePort+LocalDiskStorage baseline·StoragePortRegistry 1-슬롯 교체로 L2 어댑터 재정의·키 코드 생성 `{domainId}/{fileId}`)·files 메타(temp/committed)·HTTP /files 3종(POST multipart 413/415/400·busboy latin1→utf8 파일명 복원·GET StreamableFile inline/attachment·RFC5987·타도메인404·DELETE)·참조 커밋(CommitReferences in-포트+collectReferencedFileIds 순수→동적 bulk 트랜잭션 raw UPDATE 합류·롤백 시 temp 유지)·고아 GC(export·트리거 호스트·committed 불가침)·ColType/시드 +file·FILE_CONFIG+.env.example 4키·platform-express **peer 선언**(런타임 의존 추가 0). web file 필드타입(셀=JSON envelope·CellValue=string·이미지 썸네일[image 마크업 헬퍼 공유·image def 불변]/비이미지 링크/깨진 값 폴백·즉시 업로드 위젯 picker:true 2단계 불변·실패 3요소)·file-envelope 순수 모듈. test **236**(+14)·test:it **178**(+19·★死메타0 전 체인 it)·web .mjs **46**(+8)·depcruise/dist green. multipart 413/415 Node 내장 fetch+FormData 실측(supertest 의존 0). **L2 통보 ADR 0055~0057 묶음 준비 완료**(도메인 중립·전부 순수 추가·발송은 사용자 지시 후). 데모 시각 검증 §5.2 사용자 대기. 직전: **인증 web 구현 완료(2026-06-12·s6·인증 아크 마지막) — baseline H 완성** — `/login` 공개 화면(폼·로딩·실패 3요소 §7.6 단일출처)·미인증=RSC fetch 401 일원화 리다이렉트(`serverFetch` 쿠키 전달·`next` 복귀·Next 미들웨어 기각·STUB 제거)·CSRF 쓰기 단일 지점(`apiFetch`/auth-client·admin-api 28건 일원화·csrfHeaders 순수)·계정 메뉴(getMe principal+로그아웃)·데모 AuthModule 활성+seedAuthAdmin(admin/admin1234). 버튼 숨김=서버 필터로 해소(web 작업 0). test 222·test:it 159·web .mjs 38(+auth-logic 5)·미도입 파리티 불변. **L2 통보 ADR 0052~0054 묶음 준비 완료**(발송은 사용자 지시 후). 남은 것 s7 관리 화면(후순위). 직전: **버튼 auth 서버측 필터 소생(2026-06-11·s5 누락분)** — menu_buttons.auth·menu_detail_buttons.auth 를 화면 메타 응답에서 grants 로 거르는 auth 인터셉터 신설(requiredPermission 액션 강제와 별개 계층·ADR 0053 §5 정정)·web 계약 auth? 순수 추가·test:it 159. 직전: **범용 파일 업로드 설계 완료(2026-06-11·코드 0 — ADR 0055~0057·스펙 file-upload)** — StoragePort(로컬 디스크 baseline·L2 어댑터 교체)+files 메타(temp/committed·고아 GC)+HTTP /files 3종+web file 필드타입(셀=JSON envelope·즉시 업로드·2단계 불변)+ColType/시드 +file. 전부 순수 추가·신규 런타임 의존성 0(multer=platform-express 번들 실측·peer 선언만). 구현 = /next s1 백엔드·s2 web. 직전: **인증/권한 백엔드 구현 완료(2026-06-11·s1~s5 합본)** — opt-in AuthModule(세션 인증 express-session+자체 RedisSessionStore·argon2id·CSRF synchronizer·잠금)+RBAC 4계층 it 실차단(메뉴 필터·화면/데이터 403·행 scope 'own'/In()·액션 requiredPermission)+creator/updater 기록+seedAuthAdmin(시드 6종째)+TenantContext shared 승격. test 222·test:it 156(기존 140 파리티 불변). 남은 것 s6 web·s7 관리 화면(설계 0052~0054). 직전 구현: **객체 한 건 upsert(0051·구현 완료)** — queryFor `upsert(obj)` PK 값 분기형(있으면 부분 update[담긴 칼럼만]·없으면 insert·ON CONFLICT 기각[PK-자동+부분 불가]·scope 격리·`primaryKeyField` 0050 재사용). test 200·test:it 140·파리티 197/134 불변. 직전: 객체 기반 CRUD 오버로드(0050) — `insert(row)` 단건·`update(obj,(c)=>[c.col])`·`delete(obj)` 객체 PK형. **L2 통보 완료(2026-06-10)**(0041~0051 본 통보 + web 소비·시드 +array 추가 통보·전부 순수 추가). 후속: 집계/join HTTP+화면)
> 이 파일은 "무엇이 있고 어떤 상태인지"의 지도다. 갱신은 바뀐 줄만(전체 재작성 금지).
> 현황·이슈는 [STATUS.md](STATUS.md), 작업 이력은 [PROGRESS.md](PROGRESS.md), 규칙은 [CLAUDE.md](../CLAUDE.md)·[ARCHITECTURE.md](ARCHITECTURE.md).

---

## 1. 모듈/엔진 지도 × 상태표

### @metaframe/backend (`packages/backend` — dist 소비, 루트 진입점만 공개)

| 모듈 | 책임 | 상태 | 비고 |
|------|------|------|------|
| **platform** | 메뉴·화면·컬럼·버튼·공통코드·용어 메타 레지스트리. Postgres 단일 원천 + Redis read-through 캐시 | 완료 | 컨트롤러 4종(menus·common-codes·terminologies·platform/cache). master-detail 메타 3테이블 포함 |
| **platform/dynamic-entity** | 엔티티 self-hosting 엔진 — 메타 정의→DDL 게이트→제네릭 REST `/data/:entity`→화면 sync | 완료 | EntitySchema 핫 등록(전용 DataSource). 타입 변경 = 값 보존 ALTER 재작성(ADR 0037 개정 3) |
| **credential** | 외부 API 키 보관소 — `CredentialStore` 포트 + TypeORM 어댑터(api_credential) | 완료 | HTTP 없음·읽기 전용. 유스케이스 없이 포트 주입만 |
| **file** | 범용 파일 업로드 — `StoragePort`(로컬 디스크 baseline·StoragePortRegistry L2 교체)+files 원장(temp/committed)+HTTP /files 3종+참조 커밋(동적 bulk 트랜잭션 합류)+고아 GC | 구현 완료(2026-06-12·데모 검증 대기) | 헥사고날. DynamicEntityModule→FileModule 단방향(커밋 in-포트). web file 필드타입(즉시 업로드 위젯)·ADR 0055~0057 |
| **auth** | 세션 인증(express-session+RedisSessionStore·argon2id·CSRF)+RBAC 4계층(메뉴·화면·행·액션) — **opt-in**(import 한 호스트만 전 라우트 Guard) | baseline 완성(s7만 후속) | /auth/login·logout·me·전역 가드 3종+@Public·grants Redis 캐시·AuthStrategy/RowScopeContributor 레지스트리(L2 확장점)·화면 메타 버튼 가시성 필터(buttons.auth). **web(s6·2026-06-12)**: 로그인 화면·fetch 401 일원화(serverFetch)·CSRF 쓰기 단일 지점(apiFetch)·계정 메뉴(getMe)·데모 활성+시드. 관리 화면(s7)만 후속 |
| **shared** | BaseOrmEntity(감사 타임스탬프)·선언적 쿼리(operators 16종 레지스트리·WhereNode AND/OR 트리·QuerySpec·QueryBuilder 통일 실행기·정적 전용 타입드 빌더 queryFor·join 다중/단일·grid-to-spec 매퍼, 0041~0046)·grid-query(계산 읽기모델용 인메모리 applyGridQuery 잔존)·ActionRegistry(서버 액션 핸들러 확장점·0048·requiredPermission)·TenantContext 포트(0052 승격)+**RequestTenantContext(요청별 ALS 실해석·0058·PlatformModule 제공·Static 폴백)**·CurrentPrincipal(AsyncLocalStorage·기본 익명)·AuthStrategy/RowScopeContributor 레지스트리·DataSource 빌더(`_test` DB 강제)·PG 오류 한국어 안내(5 SQLSTATE)·bigint 변환기 | 완료 | RequestTenantContext 는 internal(미노출)·나머지 루트 export |
| **시드 헬퍼 6종** | seedCommonCodes·seedScreen·seedSettingsScreens·seedDynamicEntities·cleanupRetiredScreens·seedAuthAdmin — 전부 멱등(수렴 upsert·기존 계정 비번 불변) | 완료 | **공개 API 계약**(CLAUDE.md §8.3) |

### @metaframe/web (`packages/web` — TS 소스 배포, react·next peer)

| 엔진 | 책임 | 상태 | 비고 |
|------|------|------|------|
| **데이터 그리드** (`components/data-grid/`) | 엑셀식 2단계 편집·범위선택·복사/붙여넣기(TSV)·잘라내기·undo(깊이 50)·미저장 이탈 경고 | 완료 | 단일 Grid(source: server/draft — ADR 0030) |
| **그리드 크롬** | 검색폼(메타 주도)·정렬·페이저·sticky 헤더·틀고정·헤더 리사이즈/드래그 재정렬·CSV 내보내기·3상태 | 완료 | |
| **화면 엔진** (`components/grid/`) | grid 템플릿(메타만으로 렌더)·master-detail 합성(행 선택→자식 바인딩·레이아웃 데이터주도)·커스텀 화면(pageMap 파일경로 라우팅) | 완료 | |
| **앱 셸** (`components/layout/`) | 사이드바(접기)·탑바·⌘K 팔레트·브레드크럼·모바일 드로어. 브랜딩 props 주입 | 완료 | 계정 메뉴는 데모(인증 H deferred) |
| **빌더** (`components/settings/`) | 메뉴 트리+폼, 컬럼셋업(master/조회/그리드 탭)·버튼셋업(4분면)·상세 탭(자식 4탭 동형) | 완료 | 선택지 전부 DB 공통코드 열거 |
| **필드타입 레지스트리** (`lib/grid/field-types/`) | 표시·편집·검색·붙여넣기·검증 일원화. 내장 ~20종(편집 11[+file 즉시 업로드 위젯·array 칩·text 편집]·검색 전용 3·표시 전용 5·key) | 완료 | 확장 = 구현체 추가(**공개 API 계약**). file=셀 envelope·썸네일/링크 |
| **단일 출처** | 디자인 토큰(`styles/tokens.css`)·메시지(`lib/messages.ts` 500여 줄)·HTTP 계약 타입(`lib/api.ts`) | 완료 | |
| 폼/입력 엔진 | formEditor·formValidator·refUrl 소비 | 계획 | 메타 필드만 예약(死 메타 — STATUS I-43) |
| 버튼 커스텀 로직 | menu_detail_buttons.logic 핸들러 확장 지점 | 계획 | 키 정의·빌더 칸만(STATUS I-42) |
| 인증/계정/권한 (baseline H) | authority·creator/updater 강제 | baseline 완성(s7만 후속) | 백엔드 s1~s5 + web s6 구현 완료(~2026-06-12) — 로그인 화면·fetch 401 일원화·CSRF 배선·계정 메뉴·데모 활성(ADR 0054). 관리 화면(s7)만 후순위·데모 시각 검증 §5.2 |

### 데모 호스트 앱 (`apps/demo` — 화면 검증 하니스, 계약 표면 아님 = ADR 0038)

| 패키지 | 책임 | 상태 | 비고 |
|------|------|------|------|
| **metaframe-demo-service** | NestJS 호스트(기본 :4000·metaframe_demo) — 컴포지션 루트만(모듈 3종 전부 import·비즈니스 코드 0) + 중립 시드(헬퍼 5종 조립) | 완료 | 스모크 통과(2026-06-07). 루트 demo:service·demo:seed |
| **metaframe-demo-web** | Next 호스트(기본 :4001) — 캐치올 화면 엔진·pageMap·셸 브랜딩 props·404/에러/로딩 — 소비 배선의 살아있는 레퍼런스 | 완료 | 스모크 통과(2026-06-07). depcruise 데모 규칙(공개 표면만 소비) 상시 게이트. 루트 demo:web·demo:check |

## 2. 스키마 상태 (ORM 엔티티 19종 — 멱등 시드가 소유, 마이그레이션 보류 = ADR 0034)

> 표준화 완료(ADR 0039 — 2026-06-07 구현): 12종 = StandardOrmEntity 상속(5종은 creator/updater nullable 추가됨), api_credential = surrogate id PK(DB default) + (provider,name) unique. domains·BaseOrmEntity 불변. 표준 정합은 단위 테스트가 고정.

| 테이블 | 역할 |
|--------|------|
| menus / menu_columns / menu_buttons | 메뉴(트리)·마스터 그리드 컬럼·버튼 메타 |
| menu_details / menu_detail_columns / menu_detail_buttons | master-detail 상세 섹션·자식 컬럼·자식 버튼(마스터 동형) |
| common_codes / common_code_details | 공통코드 그룹(마스터)·코드값(디테일) |
| terminologies | 용어 레지스트리(라벨) — dynamic-entity 로 adopt 됨 |
| domains | 테넌트(골격 — Static TenantContext, ADR 0033) |
| entity_defs / entity_columns / entity_children | 동적 엔티티 정의·컬럼·자식(entity_children 은 예약) |
| api_credential | 외부 API 키(값 접근 금지 — CLAUDE.md §3.3) |
| users / roles / permissions / role_permissions / user_roles | 인증 계정·RBAC 메타(2026-06-11 신설 — 전부 StandardOrmEntity·FK 없는 ID 참조·permissions.row_scope 가 행 수준 키). users +is_super/is_admin(boolean·0059·플랫폼/도메인 운영자 플래그) |
| files | 업로드 파일 원장(구현 완료 2026-06-12 — ADR 0056·StandardOrmEntity): original_name·mime·size_bytes(bigint)·storage_key·status(temp\|committed — 고아 GC). file 모듈 소유(타 모듈은 in-포트로만) |

## 3. ADR 인덱스 (docs/decisions/ — 번호순)

> 0007·0012 는 추출 전 모노레포 시절 번호를 승계(본문 속 0001~0016 링크는 구 repo 문서라 여기 없음).

| ADR | 제목 | 요지 |
|-----|------|------|
| 0007 | 크레덴셜 스토어 | API 키를 DB(api_credential)로 — CredentialStore 포트 |
| 0012 | 공유 인프라 레이어 | `src/shared` 신설 + 1호 BaseOrmEntity |
| 0017 | 프론트엔드 도입 | 디자인 토큰·폴더 구조·dev↔API 연동 |
| 0018 | 어드민 파운데이션 채택 | Next+shadcn 스타터를 우리 코드로 흡수 |
| 0019 | 서버사이드 그리드 쿼리 | 검색·정렬·페이징을 백엔드로 |
| 0020 | platform 메뉴 레지스트리 | Postgres+Redis 메뉴 메타 + 관리 화면 |
| 0021 | 메타 주도 어드민 플랫폼 | menus/menu_columns 메타 + 단일 제네릭 화면 엔진. ①제네릭 백엔드 기각은 0037이 supersede |
| 0022 | 메타 주도 플랫폼 고도화 | 커스텀 화면 규약·컬럼별 검색·query 필터·빌더. 개정 3회(버튼 4분면 메타화·선택지 공통코드화·lucide 피커) |
| 0023 | 용어 레지스트리 | 라벨 전면 terminology 키. 개정: menu_columns 는 term 명시 키(0035) |
| 0024 | 커스텀 화면 파일경로 라우팅 | screens 상대경로 + codegen pageMap |
| 0025 | 빌더 편집 그리드 전환 | 폼→인라인 그리드+5탭+rank-0. 항상-input 셀은 0027이 대체 |
| 0026 | 그리드 범위선택+클립보드 | 엑셀형 셀 범위·복사/붙여넣기. ③은 0027이 대체 |
| 0027 | 그리드 셀 편집 모델 | 표시 셀 + 엑셀식 진입 편집(항상-input 폐기) |
| 0028 | 필드 타입 레지스트리 | 표시·편집·검색 일원화 — 분기 대신 구현체 추가 |
| 0029 | 그리드 baseline(v1) | 위젯 shadcn 전환 + 단축키·정합 3슬라이스 |
| 0030 | 그리드 단일화 | 조회 전용 그리드 폐지 — 단일 Grid(source×writeContract) |
| 0031 | 메타 그리드 편집 모델 | 편집 기본화 + 저장 버튼 게이트 + 컨텍스트별 편집기 타입 |
| 0032 | 공통코드 레지스트리 | 마스터+디테일 DB 관리 + code-combo 양방향 + 옵션 bake-in (Phase A 완료) |
| 0033 | 멀티테넌트 골격 | domain_id(bigint) 전면 + TenantContext 포트 + 감사 컬럼 — 골격만 구현(Static) |
| 0034 | 스키마 참조 정합 + 마이그레이션 | 마이그레이션 체계 전환 채택 후 **보류**(§3.19 — 멱등 시드+synchronize 유지) |
| 0035 | near solution 참조 정합 | menu_columns·menus 재정합 + domain_id bigint + term 명시 키 (구현 완료) |
| 0036 | master-detail 엔진 | menu_details 3테이블 + 좌우/상하 데이터주도 + DB-insert 화면 (B1~C1 완료) |
| 0037 | 엔티티 self-hosting 엔진 | 화면 정의→테이블+REST+화면 자동(코드 0). 개정 3: 타입 변경=값 보존 ALTER 재작성 |
| 0038 | 화면 검증 하니스 = 자체 데모 앱 | apps/demo 호스트 앱(4000/4001) 채택 — ⓑStorybook(전체 루프 검증 불가)·ⓒL2 빌려쓰기(단독 검증 불가·도메인 역류) 기각. 번호는 metaframe 로컬 시퀀스 |
| 0039 | ORM 표준 엔티티 베이스 | StandardOrmEntity 신설(공개 표면 추가·비파괴) + 정적 12개 상속 전환 + api_credential surrogate id — BaseOrmEntity·domains 불변 |
| 0040 | 死 메타 소생 1차 | ignore_on_save·search_init_val 구현해서 살림 — I-40=클라 toWireValues 제외(서버 적용 기각: 화면 컨텍스트 부재)·I-41=URL 권위>initValue·리셋=화면 기본 복귀. 비파괴(행동 활성화 L2 통보) |
| 0041 | 선언적 쿼리 계층 코어 | 명명 연산자 9종 단일 레지스트리(토큰→FindOperator)+QuerySpec 코드 API(복합 정렬·CRUD)+SQL 푸시다운 실행기(정적/동적 동일 경로). 인메모리 load-all 3소비자 SQL 전환. 와이어 불변·순수 추가(비파괴·L2 통보). 조인/집계 제외 |
| 0042 | 쿼리 계층 완성 | 연산자 16종(+7: gt·lt·notLike·notIlike·notIn·notBetween·isNotNull)+AND/OR 중첩 조건 트리(WhereNode — Condition[] 암묵 AND 비파괴)+타입드 플루언트 빌더(queryFor·Proxy ColumnRef·and/or·CRUD 위임, 정적 전용). 실행기 QueryBuilder 한 경로 통일(FindOperator 재사용). 순수 추가·와이어 0 변경·파리티 it 하드 게이트·L2 통보. **구현 완료(a22ea24·d24e7b0 — 파리티 72 불변·死메타0 매트릭스 실측)** |
| 0043 | 엔티티 참조/조인 | 컬럼 참조 표시명 해석·검색·정렬 — entity_columns +3컬럼(ref_entity·ref_value_field·ref_display_field)·메타 주도 SQL leftJoin(FK 0·SAFE_IDENTIFIER)·단일=join+getRawAndEntities·배열(col_type='array')=상관 서브쿼리(string_agg·EXISTS·::jsonb 가드)·`/data` items 에 `col__display` 인라인. 순수 추가·파리티 85 보존. **슬라이스1(메타+sync)·2(단일)·3(배열 — ColType+'array'·REF_KIND 갈래 레지스트리·가드) 구현 완료(2026-06-09·test:it 95). 빌더/web 표시·편집 노출은 별도 web 슬라이스 보류** |
| 0044 | group-by/집계 | 별도 AggregateSpec(groupBy·count/sum/avg/min/max·having)+queryAggregate 실행기+타입드 빌더 staged 집계 체인(.groupBy 후 집계행 전이·타입레벨). having=operators 레지스트리 엔트리에 havingSql 렌더 추가(비교 의미 단일 출처). HTTP 미노출(엔드포인트+화면은 별도 사이클). 순수 추가·파리티 85 보존. **슬라이스4(집계 코어 — AggregateSpec·queryAggregate·operators havingSql/havingParams 단일출처·집계값 타입 실측 고정) + 슬라이스5(queryFor 타입드 빌더 staged 집계 체인 — .groupBy→AggregateBuilder 전이·.agg/.having(havingAnd·havingOr 트리)/.orderBy/.rows·queryAggregate 위임·타입레벨 @ts-expect-error+빌더 e2e it) 구현 완료(2026-06-09·test:it 110·파리티 85 불변)** |
| 0045 | queryFor 타입드 join | 단일 join(A↔B 하나)을 칼럼 변수로 — `queryFor(repoA).join(repoB,(a,b)=>on(a.fk,b.key),{type})`·ON 등식(복합=and(on,on))·inner/left(기본 left)·where/orderBy 양쪽 alias·select 별칭 인라인(0043 getRawAndEntities 동형)·결과=A+별칭 타입드. 실행기 단일 경로 확장(queryPage/queryAggregate 무변경)·순수 추가·파리티 110 게이트. raw 문자열·테이블명·비교기호 dev 0. 다중 join·동적 join·join HTTP 범위 밖(후속). **s1(JoinSpec IR+queryJoinPage 실행기·JOIN_METHOD/renderJoinOn/applyJoinWhere[operators toHavingSql]/B별칭정렬·it 8) + s2(queryFor.join 빌더·on()·and/or 오버로드[JoinWhereNode·JoinOn disjoint]·AliasColumnRef 값타입강제·select→InlineOf 결과진화·타입레벨+빌더 e2e it) 구현 완료(2026-06-09·test:it 121·파리티 110 불변). 쿼리 5종(0041~0045) 완료 — L2 통보 완료(2026-06-10)** |
| 0046 | 다중 join 체인 + 동적 엔티티 join | 단일 join(0045) 위에 순수 추가 — (A)다중 join: `queryFor(repoA).join(repoB,..).join(repoC,..)` 누적 체인·where/orderBy/select/on 콜백이 누적 alias 전부 받음·**가변 제네릭 TS 타입 스파이크로 성립 확인(GO)**(AliasColsTuple/AnyAliasRefOf)·JoinOn leaf +leftAlias?/rightAlias?(미지정=기존=파리티)·queryJoinPage JoinSpec[] 확장(단일=길이1)·빌더 TypedJoinQuery 가변 튜플 `<E>`. (B)동적 join: `DynamicEntityStore.findPageJoined(entityName, DynamicJoinSpec, spec)`·entity→table 해석 후 queryJoinPage 위임·HTTP 미노출. 순수 추가(TypedJoinQuery arity 변경은 L2 통보 미발송=라이브 계약 아님·추론 경유 불변)·shared→platform 역의존 0·파리티 110 게이트. s1(IR alias+실행기 배열) s2(빌더 가변 튜플) s3(동적 findPageJoined). **구현 완료(2026-06-09·test:it 125·파리티 110+단일 join 11 불변·死메타0 타입레벨6+it4)** |
| 0047 | 검색 동적 옵션 소스(optionSource) | 검색 select 옵션 서버 원격 로드 — 공통코드는 기존 `/common-codes/codes` 재사용(추가 0·§3.5), 엔티티 컬럼 distinct 는 신규 `GET /data/:entity/options/:column`(store distinctValues=queryAggregate groupBy 재사용·새 엔진 0). web OptionSource 등록·렌더는 화면 검증 필요라 설계만(보류). 순수 추가·계약 비파괴·파리티 불변. **백엔드 구현 완료(2026-06-09·test:it 126·distinct it) + web 소비 구현 완료(2026-06-10 — 어댑터 2종[공통코드 재사용·엔티티 distinct]·registerOptionSource 등록형·검색 select 원격 3상태[로딩·빈·에러+재시도]·빌더 드롭다운 등록 소스 열거·데모 등록 1건·새 refType 미도입[메타 계약 0]·web .mjs 33·데모 시각 스모크는 사용자 확인 §5.2)** |
| 0048 | 액션 프레임워크(I-42 골격) + 예약 메타 판정(I-43) | I-42 `logic` 소생 — 서버측 `ActionRegistry`(register/dispatch·키→핸들러 맵·분기 0·L2 확장점)+`ActionHandler`/`ActionContext{logic,input}`/`ActionResult`. 백엔드 골격+단위 it 까지(web 버튼→dispatch 와이어·HTTP 엔드포인트 보류=화면 검증 필요). I-43 예약 메타(form_editor·form_validator·ref_url·virtual_field·ext_entity·entity_children)=전부 소생 보류(로드맵 합류·제거 0) 판정만. 순수 추가·계약 비파괴. **골격 구현 완료(2026-06-10·test 192·단위 it 5) + 보류분(HTTP·web 와이어) 구현 완료(2026-06-10)** — `POST /actions/:key` 컨트롤러(미등록 404 안내)·ActionRegistry DI 제공/exports·web custom 액션(logic→디스패치·로딩·토스트)·데모 에코 핸들러·test 203·I-42 해결(잔여=menu_details 예약 4종)·데모 시각 스모크는 사용자 확인(§5.2) |
| 0049 | web 표시 슬라이스: 참조/조인 표시 + 배열 col_type | 백엔드가 만든 표시 자산(`col__display`·array)을 그리드가 표시 — 표시명 우선·원본 폴백(런타임 `${col}__display` 감지·메타 0)·원본 툴팁·배열 표시 필드타입(칩·기존 토큰)·빌더 col_type 'array' 노출(ENTITY_FIELD_TYPE 시드 +1=계약·L2 통보는 0041~0051 묶음 포함). **구현 완료(2026-06-10·display-ref.ts 순수 모듈+draft-grid 적용+array 필드타입+시드 +1·test 200/test:it 140 불변·web .mjs 29·데모 시각 스모크는 사용자 확인 대기 §5.2)** |
| 0051 | 객체 한 건 upsert(PK 값 분기) | `queryFor` 빌더에 `upsert(obj: Partial<T>): Promise<T>` 객체 단건 오버로드 순수 추가 — `obj[pk]` 있으면 부분 update(담긴 칼럼만 SET·WHERE pk AND scope), 없으면 insert(새 행·PK 자동·scope 각인). **★ON CONFLICT 기각**(PK-자동 ON CONFLICT 은 NOT NULL/arbiter 한계로 불가 — 앱 코드 PK 값 분기가 유일 단순 경로)·PK 메타 자동(0050 `primaryKeyField` 재사용·복합/부재 throw)·`Array.isArray` 분기·실행기(insertRows/updateRows) 위임(중복 0). 기각: B 전체행+conflict(객체만 위배)·C 미추가(요구 미충족)·repo.save(scope 격리 깨짐). 기존 배열형 upsert·객체형 CRUD 불변(인자 형태 비중첩)·순수 추가·계약 비파괴. **구현 완료(2026-06-10·test 200·test:it 140[+객체 upsert 6]·파리티 197/134 불변·死메타0 단위3+타입레벨+it6[scope 격리·widgetId·배열형 파리티])** |
| 0052 | 인증 baseline: 세션·계정·AuthStrategy | express-session 1.19+자체 RedisSessionStore(ioredis 재사용·connect-redis 기각=v9 node-redis 전용 실측)·argon2id 0.44(기본 파라미터)·CSRF=SameSite Lax+synchronizer token(라이브러리 0·csrf-csrf 기각)·rolling 세션 3600s·regenerate 고정 방지·users(StandardOrmEntity·잠금 5회/15분)·AuthStrategy 레지스트리(L2 SSO 확장점·L1 수정 0)·TenantContext 포트 shared 승격(0033 트리거)·**AuthModule opt-in**(미도입=영향 0)·`/auth/login·logout·me`·seedAuthAdmin(시드 6종째). 의존 +2(argon2·express-session). **백엔드 구현 완료(2026-06-11)** — L2 통보는 web(s6) 후 발송 |
| 0053 | RBAC 4계층 권한 | roles·permissions(row_scope)·role_permissions·user_roles 4테이블(StandardOrmEntity·ID 참조)+AuthorizationPort 단일 체크(Guard·쿼리·액션·web 공유·분기 0)+grants Redis 캐시. ①메뉴=authority 역할 필터(트리 캐시 무필터 유지) ②화면=Guard 403 ③행=scope 합성(tenant∧rowScope·'own'+RowScopeContributor 레지스트리 — **it 스파이크 4/4 실측: FindOperator 값 scope·인젝션 0·파리티 불변·실행기 변경 0**) ④버튼/액션=auth 메타+requiredPermission(web 숨김·서버 최종). creator/updater 소생=CurrentPrincipal 포트(기본 익명). 死메타0 매트릭스 5종. **백엔드 구현 완료(2026-06-11 — it 실차단 증명·menu_detail_buttons.auth 신규 추가 정정·web 숨김 s6 후속)** |
| 0054 | web 로그인·가드 | `/login` 공개 화면(§7.6)·미인증=fetch 401 일원화 리다이렉트(**Next 미들웨어 기각** — 세션 검증 불가·왕복 중복)·RSC 쿠키 전달(`serverFetch` headers().cookie)+`/api/*` 프록시 유지·CSRF 헤더 단일 지점(`apiFetch`)·버튼 숨김=서버 필터(web 0)·계정 메뉴(이름+로그아웃). **web 구현 완료(2026-06-12·s6)** — 버튼 숨김 ⑤는 서버 필터로 해소돼 web 작업 0(ADR 본문 ⑤ 정정). web 공개 표면 순수 추가·데모 시각 검증 §5.2 사용자 대기 |
| 0055 | 파일 스토리지 포트·로컬 어댑터 | **구현 완료(2026-06-12)**. `StoragePort`(put/get/delete·Symbol 토큰·credential 동형·도메인 순수)+키 코드 생성(`{domainId}/{fileId}`·사용자 입력 경로 0·형식 가드+루트 이탈 차단)+LocalDiskStorage baseline+L2 재정의=`StoragePortRegistry` 1-슬롯 교체 위임체(AuthStrategy 관용구·STORAGE_PORT useExisting·L1 수정 0). 기각: S3 baseline(의존 전파)·DB bytea·키에 파일명·DynamicModule 주입. 순수 추가 |
| 0056 | files 메타·HTTP /files·접근제어·고아 GC | **구현 완료(2026-06-12)**. files 테이블(StandardOrmEntity)+HTTP 3종(POST multipart 메모리·413[NestJS PayloadTooLarge 매핑+필터 한도 안내]·415·400·busboy latin1→utf8 파일명 복원·GET StreamableFile inline/attachment·RFC5987·DELETE·타도메인404 비노출)+**multipart Node 내장 fetch+FormData 실측(supertest 의존 0)·multer=platform-express 번들→신규 런타임 의존 0(peer 선언)**+커밋=CommitReferences in-포트(동적 bulk 트랜잭션 raw UPDATE 합류·멱등·롤백 시 temp 유지)+GC=cleanupOrphanFiles export(트리거 호스트·committed 불가침·부분 실패 격리). env 4키. 순수 추가 |
| 0066 | 권한 매트릭스 UI(역할 × 화면 CRUD·버튼) | **설계(코드 0·구현 s2)**. admin 화면 좌(역할)/우(화면×CRUD 격자 + 버튼 격자) 그리드·토글=role_permission 부여/회수(위임 경계 0060 내·못 줄 권한 비활성·서버 최종)·역할 권한 조회 `GET /admin/roles/:id/permissions`(0065)·3상태·계정 직접 권한 UI 없음(역할 경유 YAGNI). 기각: 계정 직접 권한·가드 없는 매트릭스(死메타)·평면 격자·신규 HTTP 남발. 0063 화면 확장·비파괴 |
| 0065 | 권한 키(`자원:동작`) + CRUD 가드 | **설계(코드 0·구현 s1)**. 엔티티당 read/create/update/delete 4 permission(명명 단일출처 `crudPermissionKey/Keys`)·자동 시드(`CrudPermissionProvisioner` 확장 포트·dynamic-entity→auth 역전·멱등)·`CrudPermissionGuard`(/data 라우트→동작 매핑·bulk op별·가시성과 별개 계층)·★**opt-in 게이팅**(권한 정의된 엔티티만 강제·미정의=무가드 파리티)·`definedPermissionKeys()` 캐시·isSuper/admin 단락(0064). ★실측 스파이크: test:it 200 파리티 불변+4(opt-in·403·부분권한·단락)→폐기. 순수 추가·비파괴 |
| 0064 | 계정 플래그 전 권한 단락 + @super/@admin 메뉴 토큰 | **구현 완료(2026-06-12·접근 계층)**. `grants.ts` 단일출처 `PrincipalFlags` 단락(isSuper\|\|isAdmin=hasRole/hasPermission 통과·옵셔널 flags·미전달 파리티)+`@super`/`@admin` authority 토큰(authorityItemAllows 룩업·분기 0)·4지점(메뉴/화면·데이터 가드/버튼/액션) principal 전달·★데이터 격리 불변(접근 권한만 단락·tenant scope 불변·it 증명). ★위임 경계(0060)는 그대로 — admin 위임 면제는 195 파리티/0060/escalation 3중 멈춤조건이라 미적용(열린 결정·§3). test 250·test:it 195 파리티+5=200. 포트 +옵셔널 3인자(비파괴) |
| 0063 | web: 도메인 관리 화면(admin) | **구현 완료(2026-06-12·S6·코드 게이트·시각 검증 대기)**. 데모 직접 라우트 `(dashboard)/domain-admin`(계정 목록[역할 동반]·생성·역할 부여/회수·역할 목록/생성·권한 부여·권한 목록/생성·내 보유 표시)·`tenant-admin-client` admin 함수·`run()` 헬퍼(busy/토스트/재로딩)·위임 경계 UI(권한 부여 선택지=myPermissionKeys 필터·서버 0060 최종 강제)·메뉴 시드(path=/domain-admin)·is_admin 시드 dadmin. demo:check·web .mjs 46·backend 게이트 불변. 데모 시각 검증 §5.2 사용자 대기 |
| 0062 | web: super 콘솔 + 활성 도메인 선택기 | **구현 완료(2026-06-12·S5·코드 게이트·시각 검증 대기)**. L1 lib `tenant-admin-client`(apiFetch super/admin 함수)·`TenantSwitcher`(상단바·super 만·드롭다운 3상태·전환=POST /super/active-domain+전체 새로고침)·`AppTopbar` +isSuper·`AuthPrincipal`(web) +isSuper/isAdmin·super 콘솔 데모 직접 라우트(도메인 목록/생성·운영자 지정·403 전용 안내)·메뉴 시드(path=/super-console)·데모 시드 super+도메인 2개·`MANAGE_DOMAINS_USE_CASE` 공개. 메타 메뉴 가시성은 role 기반이라 페이지가 자체 403-게이트. demo:check·web .mjs 46·backend 게이트 불변. 데모 시각 검증 §5.2 사용자 대기 |
| 0061 | 계정/역할/권한 HTTP(admin·super 영역) + 세션 키 정정 | **구현 완료(2026-06-12·S4a super·S4b admin)**. super: `ManageDomainsUseCase`+`DomainRegistry` out-port+`TypeOrmDomainRepository`(domains=테넌트 레지스트리·cross-domain·헥사고날)·SuperController `/super/domains`(목록/생성·중복400)·`/super/active-domain`(전환 존재검증)·`/super/domain-admin`(활성 도메인 운영자 지정·admin 역할 전 권한+is_admin·ManageAuthAccounts 재사용·super 위임 면제 부트스트랩). ★**세션 키 정정**: `auth:{domainId}:sess:{sid}`→`auth:sess:{sid}`(테넌트 비의존) — 세션 mw 가 바인딩 전에 돌아 read(폴백)/write(활성) 키가 갈려 super 전환이 영속 안 되던 버그(격리 누수 아님·fail-safe)·0052 §1 정정. admin 영역(S4b): AdminController @RequireAdmin·계정/역할/권한 CRUD·위임은 ManageDomainAccounts 경유. 死메타0 HTTP it·파리티 178 불변(+S1~S4a 13) |
| 0060 | 위임 경계: admin 은 가진 권한만 위임 | **구현 완료(2026-06-12·S3)**. 순수 `permissionsBeyondGrants(grants,keys)`(초과분 가려냄·hasPermission 재사용)·`ManageDomainAccountsService`(admin 영역 in-port — 현재 principal grants 기준 위임 경계 검사 후 ManageAuthAccounts 멱등 쓰기 위임·중복 0): grantPermissionToRole(권한 ∈ 부여자)·assignRole(역할 권한 전부 ⊆ 부여자). 타 도메인 역할=404(테넌트 스코프 비노출·권한 상승 우회 차단)·super 면제(도메인 셋업·활성 스코프 그대로). 저장소 +findRoleById/permissionKeysOfRole. auth 내부(HTTP 노출 S4)·死메타0 위임 it. 파리티 178 불변(+S1~S3 10) |
| 0059 | is_super/is_admin + 활성 도메인 전환(scope 안전·우회 아님) | **구현 완료(2026-06-12·S2)**. users +is_super/is_admin(boolean)·UserAccount/AuthPrincipal +두 플래그(principal 조립 2지점이 user 행에서 채움·grants 캐시로 변경 즉시 반영)·세션 activeDomainId(로그인 기본=홈)·미들웨어 활성 분기(`isSuper && activeDomainId ? active : home`·일반 전환 불가). ★is_super 효과=도메인 전환+super 영역 접근뿐·**데이터는 활성 테넌트로만 스코프(RBAC/scope 우회 0·격리 단일 경로)**. `@RequireSuper`/`@RequireAdmin`(@Public 동형 메타 주도·AuthorizationGuard Reflector 검사 403)·`SuperController` /super/active-domain(POST 입력위생·GET 현재 활성·존재검증 S4). 死메타0 HTTP 스파이크(전환 격리·게이트 403). **계약**: AuthPrincipal +2필드(L2 AuthStrategy 영향)는 미발송 인증 묶음(0052~0054) 합류=라이브 파괴 0·users +2컬럼 synchronize·RequireSuper/RequireAdmin/SuperController 순수 추가. 파리티 178 불변(+S1 2+S2 3) |
| 0058 | 요청별 멀티테넌트 실해석(RequestTenantContext) | **구현 완료(2026-06-12·S1)**. `TenantContext` 요청 인지 구현(`AsyncLocalStorage<number>`·`domainId()=store??fallback`·`run`)·**PlatformModule 이 RequestTenantContext(StaticTenantContext 폴백)를 TENANT_CONTEXT 로 제공**(★"AuthModule override" 기각=NestJS 모듈 스코프상 imported 모듈 내부 리포지토리에 역전파 0)·principal-binding 미들웨어 2단 바인딩(홈 테넌트로 snapshot 로드[계정·grants 가 홈 스코프]→활성 테넌트로 요청 실행). 미바인딩=폴백 정적 기본 도메인=파리티. `session.domainId!==tenant` 거부 제거(테넌트가 세션 파생). 멀티-realm 직접 로그인은 어댑터 교체 미래과제(격리 누수 0). 순수 내부 진화·L2 통보 불필요·파리티 178 불변(+스파이크 2) |
| 0057 | web file 필드타입·즉시 업로드 | **구현 완료(2026-06-12)**. 셀 값=JSON envelope 문자열(`CellValue=string` 유지·array 선례 동형)+registerFieldType 'file'(image 불변 — 썸네일 마크업 헬퍼만 공유)+picker:true 즉시 업로드 위젯(FileUploadCell·2단계 불변 §7.5·3상태·실패 3요소 §7.6·재시도)+file-envelope 순수 모듈(.mjs 8)+고아는 GC 일원화. 기각: 행저장 일괄 업로드·fileId 만·객체 셀 값·image 확장·첫클릭 다이얼로그. 데모 시각 검증 대기(§5.2) |
| 0050 | 객체 기반 CRUD 오버로드 | `queryFor` 타입드 빌더에 객체 한 건 CRUD 오버로드 순수 추가 — `insert(row)` 단건·`update(obj, (c)=>[c.col])` 객체 PK형(선택 칼럼만 SET·WHERE pk)·`delete(obj)` 객체 PK형. PK 자동 인식(`repo.metadata.primaryColumns[0].propertyName`·실측 고정·단일 PK 전제·복합/부재 throw)·scope AND 병합. 인자 수·Array.isArray 분기·기존 실행기 위임(중복 0). 기존 where형/배열형 불변(인자 형태 비중첩). 기각: 문자열 칼럼명(→칼럼변수)·이름 분리(→오버로드)·id 하드코딩(→메타). 순수 추가·계약 비파괴. **구현 완료(2026-06-10·test 197·test:it 134[+객체 CRUD 8]·파리티 126 불변·PK 메타 실측 widgetId 증명·死메타0 타입레벨6+it8)** |

## 4. 스펙 인덱스 (docs/specs/)

| 스펙 | 내용 |
|------|------|
| 2026-06-03 admin-capabilities-backlog | 어드민 역량 마스터 백로그(스타터 전 기능+요구 통합) |
| 2026-06-03 admin-foundation | 파운데이션 흡수 + 사이트 필수 요건(baseline A~I) |
| 2026-06-03 custom-screen-file-path-routing | 커스텀 화면 파일경로 라우팅(pageMap) |
| 2026-06-03 metadata-driven-admin-platform | 메타 주도 플랫폼(menus/menu_columns+화면 엔진) |
| 2026-06-03 metadata-driven-platform-enhancement | 고도화(커스텀 화면·컬럼별 검색·필터 계약·빌더) |
| 2026-06-03 platform-menu-registry | 메뉴 메타 레지스트리(Postgres+Redis) |
| 2026-06-03 server-side-grid | 서버사이드 쿼리 그리드 + 폴리시 보강 |
| 2026-06-03 shared-infra-layer | 공유 인프라 레이어 — BaseOrmEntity |
| 2026-06-03 terminology-registry | 용어 레지스트리 전면 전환 |
| 2026-06-04 builder-edit-grid-redesign | 빌더 5탭 인라인 편집 그리드 전환 |
| 2026-06-04 grid-baseline-and-shadcn-widgets | 그리드 표준능력 baseline(v1)+shadcn 위젯 |
| 2026-06-04 grid-cell-edit-model | 표시 셀 + 엑셀식 진입 편집 |
| 2026-06-04 grid-field-type-registry | 필드 타입 레지스트리(전 위젯 실구현) |
| 2026-06-04 grid-range-selection-clipboard | 셀 범위 선택 + 클립보드 |
| 2026-06-05 meta-grid-and-common-code | 메타 그리드 편집 모델 + 공통코드 통합 스펙 |
| 2026-06-06 button-meta-quadrants-and-detail-chrome | 버튼 전면 메타화 + 4분면 + detail 동형 크롬 |
| 2026-06-06 common-code-and-master-detail | 공통코드 풀범위 + master-detail 엔진 |
| 2026-06-06 entity-self-hosting-engine | 엔티티 self-hosting 엔진(코드 0) |
| 2026-06-06 hardcode-sweep-and-cache-clear | 하드코딩 일소(공통코드화) + 캐시 초기화 |
| 2026-06-06 near-solution-reference-adoption | near solution 참조 정합(S2-ⓒ) |
| 2026-06-07 demo-host-app-harness | 화면 검증 하니스 — apps/demo 호스트 앱(시드 5종 중립 실행·스모크 시나리오·死 메타 실증·depcruise 데모 규칙) |
| 2026-06-07 standard-orm-entity-base | ORM 표준 엔티티 베이스 — 엔티티별 델타 표(불변 7·+2컬럼 5)·api_credential 전환 절차·멱등·계약 분석·L2 상속 가이드 |
| 2026-06-07 dead-meta-ignore-on-save-search-init | 死 메타 소생 1차(I-40·I-41) — 저장 경로·검색 상태 실측, toWireValues 제외 설계, initValue 합성 규칙(URL 권위·명시 빈·리셋=기본 복귀)·테스트 목록 |
| 2026-06-08 declarative-query-core | 선언적 쿼리 계층 코어 — 연산자 레지스트리(9종)·QuerySpec 코드 API(복합 정렬·CRUD)·SQL 푸시다운 실행기(정적/동적 양립)·HTTP 그리드 매퍼(와이어 보존)·3소비자 마이그레이션·연산자×테스트 매트릭스(死 메타 0) |
| 2026-06-09 query-builder-and-full-operators | 쿼리 계층 완성 — 연산자 16종(7종 추가)·AND/OR 중첩 조건 트리 IR(WhereNode, 하위호환)·실행기 QueryBuilder 통일(FindOperator 재사용)·타입드 플루언트 빌더(queryFor·Proxy ColumnRef·and/or·값타입 강제·CRUD 위임, 정적 전용)·연산자/그룹×테스트 매트릭스·파리티 it 하드 게이트 |
| 2026-06-09 reference-join-and-aggregate | 쿼리 계층 마무리 — (A)참조/조인: entity_columns 참조 3컬럼·RefSpec 주입·메타 주도 leftJoin/상관 서브쿼리·단일/배열 표시·검색·정렬·`col__display` 인라인·sync 전파 (B)집계: AggregateSpec·queryAggregate·having 레지스트리 단일출처·빌더 staged 타입·HTTP 미노출. 실측 고정 3종(스파이크 폐기)·기능×테스트 매트릭스·파리티 85 게이트·구현 슬라이스 |
| 2026-06-09 queryfor-typed-join | queryFor 타입드 단일 join — `on(a.fk,b.key)` 칼럼변수 ON(복합=and)·inner/left·where/orderBy 양쪽 alias·select 별칭 인라인(getRawAndEntities 0043 동형)·결과 A+별칭 타입드·실행기 단일 경로 확장(queryPage/queryAggregate 무변경)·기능×테스트 매트릭스·파리티 110 게이트·슬라이스 s1(IR+실행기)·s2(빌더) |
| 2026-06-09 multi-join-and-dynamic-join | 다중 join 체인 + 동적 엔티티 join — (A)queryFor 누적 체인(가변 제네릭 튜플·스파이크 GO)·JoinOn alias 옵션·queryJoinPage JoinSpec[] 확장·TypedJoinQuery 가변 `<E>` (B)동적 store findPageJoined(entity→table 해석·queryJoinPage 위임·HTTP 미노출). 순수 추가·파리티 110 게이트·슬라이스 s1(IR+실행기)·s2(빌더)·s3(동적) |
| 2026-06-09 search-option-source | 검색 동적 옵션 소스 — 공통코드 기존 재사용·엔티티 컬럼 distinct 신규 `GET /data/:entity/options/:column`(queryAggregate groupBy 재사용)·OptionItem·use case 검증·it. **web 소비 구현 완료(2026-06-10)** — 어댑터 2종·원격 3상태 렌더·순수 추가·계약 비파괴 |
| 2026-06-10 action-framework-and-reserved-meta | 액션 프레임워크(I-42 골격) + 예약 메타 판정(I-43) — 서버측 ActionRegistry/ActionHandler(키→핸들러 맵·logic 소비·L2 확장점) 백엔드 골격+단위 it. **보류분(HTTP POST /actions/:key·web custom 액션 와이어) 구현 완료(2026-06-10·I-42 해결)**. I-43 예약 메타 전부 소생 보류 판정(제거 0). 순수 추가 |
| 2026-06-10 web-display-reference-and-array | web 표시 슬라이스(설계만·구현 보류) — 참조/조인 `col__display` 표시명 우선·원본 폴백(런타임 감지)·툴팁·배열 col_type 표시 필드타입(칩)·빌더 드롭다운 노출(시드 +array=계약). **구현 완료(2026-06-10)** — 데모 시각 스모크는 사용자 확인(§5.2)·백엔드 변경은 시드 1줄 |
| 2026-06-10 object-upsert | 객체 한 건 upsert(PK 값 분기) — `queryFor` 빌더 `upsert(obj)` 오버로드. PK 값 있으면 부분 update(담긴 칼럼만·WHERE pk AND scope)·없으면 insert(새 행·PK 자동). ON CONFLICT 기각(PK-자동+부분 불가 실측 근거)·`primaryKeyField`(0050) 재사용·`Array.isArray` 분기·실행기 위임(중복 0). 기존 배열형/객체형 CRUD 불변·순수 추가·死메타0 it 매트릭스·파리티 게이트 |
| 2026-06-11 auth-rbac | 인증/계정/권한 baseline H — 세션 인증(Redis·argon2id·CSRF)·AuthStrategy/RowScopeContributor 확장점·RBAC 4계층(메뉴·화면·행·액션)·AuthorizationPort 단일 체크·creator/updater 소생·web 로그인/가드·기능×테스트 매트릭스·구현 슬라이스 s1~s7. **백엔드 s1~s5 + web s6 구현 완료(~2026-06-12) — baseline H 완성·s7 관리 화면만 후속** |
| 2026-06-12 screen-crud-permissions | 화면·버튼 CRUD 권한 매트릭스(**설계·코드 0**) — 권한 키 `자원:동작`(엔티티당 read/create/update/delete·명명 단일출처·자동 시드 확장 포트)·CRUD 가드(/data 라우트→동작·★opt-in 비파괴 게이팅·isSuper/admin 단락·가시성과 별개 계층)·좌/우 그리드 매트릭스 UI(역할×화면 CRUD + 버튼·위임 경계 내)·★실측 스파이크(test:it 200 파리티+4→폐기)·기능×테스트 매트릭스·슬라이스 s1(백엔드)·s2(web). ADR 0065·0066 |
| 2026-06-12 b2b-multitenant | B2B 멀티테넌트(**S1 구현 완료 2026-06-12**) — 요청별 실해석(RequestTenantContext)·is_super/is_admin+scope 안전(우회 0)·위임 경계(부여⊆자기 권한)·계정/권한 HTTP(admin/super 영역)·super 콘솔·domain admin 화면·슬라이스 S1~S6. 멀티-realm 직접 로그인은 어댑터 교체 미래과제(경계 명시). ADR 0058~0063 |
| 2026-06-11 file-upload | 범용 파일 업로드(**s1+s2 구현 완료 2026-06-12**) — StoragePort+로컬 어댑터(StoragePortRegistry L2 교체)·files 메타(temp/committed·고아 GC)·HTTP /files 3종(multipart Node fetch 실측·의존 추가 0)·참조 커밋(동적 bulk 트랜잭션 합류)·web file 필드타입(셀=JSON envelope·즉시 업로드 picker·2단계 불변·image 비파괴)·ColType/시드 +file·env 4키·★死메타0 전 체인 it. test 236·test:it 178·web .mjs 46. ADR 0055~0057 |
| 2026-06-10 object-based-crud | 객체 기반 CRUD 오버로드 — `queryFor` 빌더 `insert(row)` 단건·`update(obj,(c)=>[c.col])` 객체 PK형(선택 칼럼만 SET·WHERE pk)·`delete(obj)` 객체 PK형. PK 자동 인식(metadata.primaryColumns propertyName·단일 PK 전제·복합 throw)·scope 병합·인자수/Array.isArray 분기·실행기 위임(중복 0). 기존 where형/배열형 불변(인자 비중첩)·순수 추가·死메타0 it 매트릭스·파리티 게이트 |
