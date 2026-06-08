# 화면 검증 하니스 — 자체 데모 호스트 앱 (apps/demo)

> 날짜: 2026-06-07 · 상태: 설계 완료(구현 전) · 관련: [ADR 0038](../decisions/0038-screen-verification-harness-demo-app.md)(채택 근거)·CLAUDE.md §5.2(화면 검증 한계)·STATUS I-40/I-41/I-42(死 메타)
> 코드 0 — 이 문서는 설계만 담는다. 구현은 `/next`로.

## 1. 목적

metaframe은 라이브러리라 단독으로 화면을 띄울 수 없다(CLAUDE.md §5.2) — 그리드·빌더·앱 셸·self-hosting 엔진의 "화면" 동작은 전부 "코드 게이트 통과 + 화면 미확인"으로 보고돼 왔다. **이 repo 안에 최소 호스트 앱(데모)을 두어, metaframe 단독으로 메타→DDL→`/data/:entity`→화면의 전체 루프를 브라우저에서 검증 가능하게 한다.**

데모는 동시에 **README 소비법의 살아있는 레퍼런스**다 — L2가 submodule + `file:` 의존으로 소비하는 패턴을 workspace 로컬 의존으로 그대로 복제하므로, "소비 앱을 어떻게 배선하나"의 실행 가능한 예제가 된다.

## 2. 범위

**포함**: apps/demo 2패키지(service·web)·중립 시드·스모크 시나리오(死 메타 실증 포함)·depcruise 데모 규칙·루트 스크립트·.env.example 2개.
**제외**: E2E 자동화(Playwright 등 — 별도 결정, YAGNI)·Storybook·데모용 신규 L1 기능·CLAUDE.md §5.2 개정(**구현 완료 후** — §9 참조)·인증(H deferred 그대로).

## 3. 구조 (워크스페이스)

```
apps/demo/
├── service/   metaframe-demo-service — NestJS 호스트 (기본 :4000)
│   ├── src/main.ts · app.module.ts          # 컴포지션 루트만 — 비즈니스 코드 0
│   ├── scripts/seed-demo.ts                 # 시드 헬퍼 5종 조립 호출
│   └── .env.example                         # PORT(4000) · DB_*(metaframe_demo) · REDIS_URL
└── web/       metaframe-demo-web — Next.js 호스트 (기본 :4001)
    ├── app/(dashboard)/[[...slug]]/page.tsx # 캐치올 → 화면 엔진 (L2 web 동형)
    ├── screens/home.tsx                     # 데모 홈 커스텀 화면 (pageMap 검증 대상)
    ├── scripts/gen-screen-map.mjs           # pageMap codegen (predev/prebuild 훅)
    ├── next.config.ts                       # transpilePackages + /api→API_BASE_URL rewrites
    └── .env.example                         # PORT(4001) · API_BASE_URL(http://localhost:4000)
```

- 루트 `package.json` workspaces에 `"apps/demo/*"` 추가. 데모 의존: `@metaframe/backend`=`file:../../../packages/backend`, `@metaframe/web`=`file:../../../packages/web`(+ next·react·react-dom 실의존 — web의 peer 충족).
- 루트 스크립트: `demo:service`(start:dev) · `demo:web`(dev) · `demo:seed` · `demo:check`(service·web 양쪽 `tsc --noEmit`).
- L2 소비측 영향 0: L2 workspaces는 `metaframe/packages/*`만 포함 — `apps/`는 소비측 설치에서 보이지 않는다. 데모는 npm 패키지가 아니고 `exports` 맵 밖이다(계약 표면 아님).

## 4. 포트·환경변수 (§3.6 외부화)

| 키 | 위치 | 기본값 | 의미 |
|---|---|---|---|
| `PORT` | service/.env | `4000` | 데모 백엔드 HTTP 포트 |
| `DB_HOST`/`DB_PORT`/`DB_NAME`/`DB_USER`/`DB_PASSWORD` | service/.env | `metaframe_demo` 등 | 데모 전용 Postgres (`buildDataSourceOptions` 소비) |
| `REDIS_URL` | service/.env | `redis://localhost:6379` | PlatformModule 캐시(필수) |
| `PORT` | web/.env | `4001` | 데모 Next dev 포트 |
| `API_BASE_URL` | web/.env | `http://localhost:4000` | `/api/*` rewrites 목적지 (web→backend) |

포트 4000/4001 채택 근거: L2 dev(3000/3001)와 동시 구동 시 충돌 0 (ADR 0038).

## 5. 배선 (코드 최소 — 컴포지션 루트뿐)

- **service**: `ConfigModule.forRoot` + `TypeOrmModule.forRootAsync(buildDataSourceOptions() + autoLoadEntities: true)` + **PlatformModule·DynamicEntityModule·CredentialModule 3종 전부** import — 공개 모듈 표면 전체가 데모에서 한 번 돈다. L2(apps/service)와 달리 자체 도메인 모듈 0.
- **web**: `[[...slug]]` 캐치올 → 내장 템플릿/커스텀 화면(pageMap) 분기, `(dashboard)/layout.tsx`에서 `DesktopSidebar`/`AppTopbar` 브랜딩 props(`"metaframe demo"`) 주입, `globals.css`에 토큰 import + `@source` — 전부 ecommerce_copilot web과 동형(README 소비법 그대로).
- 로컬 전제: Postgres + Redis 실행 중.

## 6. 시드 — 헬퍼 5종(공개 계약 §8.3) 전부 실행, 중립 메타만

`scripts/seed-demo.ts`가 5종을 조립 호출한다(전부 멱등 — 재실행 안전):

| 헬퍼 | 데모에서 무엇을 |
|---|---|
| `seedCommonCodes` | 중립 코드 그룹(예: `sample_status` — 활성/중지/보류) |
| `seedScreen` | 데모 홈 **커스텀 화면**(/dashboard, template=`home` — 안내 + 스모크 시나리오 링크) |
| `seedSettingsScreens` | 빌더·용어·공통코드·엔티티 관리 화면 |
| `seedDynamicEntities` | self-hosting 관리 화면 메타 |
| `cleanupRetiredScreens` | 빈 목록 호출(폐기 경로가 생기면 등록) |

**샘플 데이터 화면은 시드하지 않는다(핵심 결정).** `샘플 항목`·`거래처` 같은 데이터 그리드는 §7 스모크 시나리오에서 **self-hosting UI로 직접 생성**한다 — "엔티티 정의→DDL→REST→화면 자동"이 바로 검증 대상이므로 시드로 미리 깔면 핵심 엔진 검증을 건너뛰게 된다. entity_defs 직접 insert는 공개 계약 밖이라 하지 않는다. (반복 리셋이 번거로워지면 "샘플 엔티티 시드 헬퍼" 추가를 별도 결정으로 검토 — 계약 추가라 §8.3 절차.)

**L1 적격성(협상 불가)**: 데모의 모든 이름·데이터·예시에 L2 도메인 어휘(상품·도매·크롤·마켓·셀러·소싱 등) 0. 중립 어휘(샘플 항목·거래처·연락처·상태 류)만 쓴다 — 도메인 색이 새면 §8.1 위반.

## 7. 스모크 시나리오 (수동 — §9 격상 조건)

1. **셸·내비**: 사이드바·접기·⌘K·브레드크럼·404·로딩/빈/에러 3상태.
2. **self-hosting 1바퀴**: 엔티티 `sample_item` 정의(text·number·date·boolean·code-combo(`sample_status` → bake-in 검증) 컬럼 포함) → 테이블+`/data/sample_item`+화면 자동 생성 확인 → 그리드 CRUD·엑셀식 2단계 편집·범위선택·복붙·undo → 컬럼 타입 변경(값 보존 ALTER) → 엔티티 삭제·복구 안내.
3. **빌더**: 컬럼셋업(마스터/조회/그리드 탭)·버튼셋업(4분면)·master-detail 상세 탭 편집 → 화면 반영·캐시 초기화 동작.
4. **메타 동작 검증 (I-40·I-41 소생 완료 / I-42 死 잔존)** — 死 메타 정리 1차(ADR 0040)로 I-40·I-41 은 정상 동작으로 뒤집혔다(시나리오는 그대로, 기대 결과만 갱신):
   - **I-40 `ignore_on_save`**: 빌더에서 컬럼에 설정 → 그 셀 수정·저장 → 네트워크 탭에서 저장 payload에 그 컬럼이 **부재**(=저장 제외 적용). 행 식별 필드는 면제.
   - **I-41 `search_init_val`**: 컬럼에 초기값 설정 → 화면 재진입 → 검색폼·결과에 초기값 **적용** + URL 파라미터가 있으면 URL 우선 + 칸 비우기 가능(`?key=`) + 리셋=초기값 복귀.
   - **I-42 `menu_detail_buttons.logic`**: 버튼에 logic 키 설정 → 클릭 → **무동작** 실증(아직 死 — 액션 프레임워크 미도입).
5. **에러 UX(§7.6)**: 백엔드 내린 상태로 진입 → "무슨 일·왜·이제 뭘" 3요소 안내 확인. 빈 결과 ≠ 에러 시각 구분 확인.

## 8. 경계·계약·게이트

### 8.1 공개 계약 영향 — 없음
데모는 `exports` 맵 밖·배포(소비) 제외·계약 표면 아님. 시드 헬퍼 5종은 **소비만** 한다(시그니처 불변). **L2 통보 불필요.**

### 8.2 depcruise 확장 (경계는 항상 강제)
데모용 규칙을 추가하고 루트 `npm run depcruise`가 backend+demo를 함께 돌게 한다 — **완료 게이트 ④에 데모 경계가 항상 포함된다**:
1. **데모→backend**: `@metaframe/backend` 루트 진입점만 — 딥 경로(`@metaframe/backend/dist/...`)·상대경로(`../../packages/backend/src/...`) import 금지.
2. **데모→web**: `@metaframe/web`·`@metaframe/web/*`만(README가 문서화한 TS 소스 소비 표면) — 상대경로로 `packages/` 내부 뚫기 금지.
3. **packages/* → apps/ 역참조 금지**(기존 `framework-knows-no-service` 정신 그대로 — L1은 데모도 모른다).

### 8.3 게이트 규칙 (데모를 건드린 작업의 게이트)
- 표준 완료 게이트(build·test·test:it)는 **불변** — 데모는 계약 표면이 아니라서 넣지 않는다. 단 **depcruise만은 항상 데모를 포함**한다(8.2).
- **데모를 건드린 작업은 `demo:check`(service·web 양쪽 `tsc --noEmit`)가 그 작업의 게이트다** — 데모 변경을 "완료"라 하기 전 demo:check green + 해당 스모크 항목 확인을 거친다.
- 이 규칙의 CLAUDE.md §2 승격 여부는 운용해 보고 판단한다(ADR 0038에 근거 기록).

### 8.4 데모가 깨지는 것의 의미 (오판 방지 — 명문)
**공개 표면 변경으로 데모가 깨지는 것은 데모의 버그가 아니라 "계약 파괴 조기 감지"다.** 데모는 L2와 같은 표면을 소비하므로, 데모가 깨졌다면 repo 밖의 L2도 같은 지점에서 깨진다 — 그 순간 §8.3 계약 절차(ADR·L2 통보) 필요성이 드러난 것이다. **"데모가 자꾸 깨지니 depcruise/점검에서 빼자"는 결론은 금지** — 그건 감지기를 끄는 것이다.

## 9. CLAUDE.md §5.2 처리 (개정은 구현 후)

이 스펙에서는 §5.2를 **개정하지 않는다.** 데모 구현 완료 + §7 스모크 전체 통과 시점(/next)에 §5.2를 개정한다 — "화면 미확인" 일괄 꼬리표를 폐지하고, **"화면 검증은 데모 하니스로 수동 가능 — 화면이 걸린 변경 보고에 '데모에서 확인함/안 함'을 명시"** 체제로 전환한다. E2E 자동화 도입은 그때도 별도 결정으로 남긴다.

## 10. 성공 기준

- `npm install` 후 `demo:seed` → `demo:service` + `demo:web` 만으로 :4001에서 데모 홈·설정 화면이 뜬다(추가 수작업 0, Postgres·Redis 전제).
- §7 스모크 1~5 전 항목 통과(I-40·I-41 은 정상 동작 검증, I-42 는 死 잔존 실증이 통과 기준).
- `npm run depcruise` green(데모 규칙 포함)·`demo:check` green.
- 데모 코드 어디에도 L2 도메인 어휘 0.

## 11. 리스크

- **데모 유지비**: 공개 표면이 바뀌면 데모도 갱신해야 한다 — 의도된 비용(8.4: 조기 감지기). 완화: 데모 코드는 컴포지션 루트+홈 화면뿐으로 최소.
- **lockfile 비대**: next·react 등 데모 실의존이 루트 lockfile에 추가된다. L2 설치에는 영향 0(workspaces 격리).
- **수동 스모크의 휘발성**: 자동화가 아니라서 회귀를 사람이 돌려야 본다. E2E는 별도 결정(YAGNI) — 시나리오를 이 스펙에 절차로 고정해 휘발을 줄인다.
- **데모 DB·Redis 전제**: 로컬 인프라 없으면 못 띄운다 — `_test` DB 자동 생성과 달리 데모 DB는 `DB_NAME=metaframe_demo`로 분리만 한다(시드가 멱등이라 재생성 부담 없음).

## 12. 다음 단계

`/next`로 구현: ① workspaces·2패키지 스캐폴드 ② service 배선+시드 ③ web 배선(캐치올·셸·pageMap) ④ depcruise 데모 규칙+루트 스크립트 ⑤ 스모크 1바퀴 → §5.2 개정 + STATUS/OVERVIEW/PROGRESS 갱신.
