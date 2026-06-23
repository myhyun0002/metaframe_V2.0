# metaframe 데모 모바일 앱 (apps/demo-app)

`@metaframe/app`(Ionic React + Capacitor + Vite) 모바일 셸의 **화면 검증 하니스**다(§5.2 모바일판).
메타(메뉴·표면·화면) 한 벌로 모바일 드로어·라우팅·화면이 동적으로 뜨는 걸 실제로 띄워 본다.

소비 앱(L2)이 하는 일의 시연: `MetaApp` 셸에 **설정**과 **화면 glob**(`import.meta.glob('./screens/*.tsx')`)
만 넘기면 된다(`src/main.tsx`). 메뉴 메타의 `template` 이 화면 파일 베이스명(`screens/home.tsx`·`orders.tsx`)을
가리켜 `React.lazy` 로 렌더된다 — 화면 추가 = 메타 행 insert + 같은 키의 화면 파일 추가(코드 0 의 모바일판).

## 사전 준비

로컬 Postgres·Redis 가 떠 있어야 한다(데모 service 가 부팅 시 연결). 그리고 데모 백엔드에 메타가 시드돼
있어야 한다(아래 표면별 앱 메뉴 포함).

```bash
# 1) 데모 메타 시드 (없으면 DB 생성·멱등) — 표면 공통코드(app_surface)+표면별 앱 메뉴를 깐다
npm run demo:seed

# 2) 데모 백엔드 (포트 4000) — 앱·웹이 친다
npm run demo:service
```

> fresh seed 가 필요하면(메뉴 행은 create-only) DB 를 다시 만든다: `dropdb metaframe_demo && createdb metaframe_demo`
> + `psql -d metaframe_demo -c 'GRANT ALL ON SCHEMA public TO PUBLIC'` (PG15 권한) → `npm run demo:seed`.

## 앱 실행

```bash
# 모바일 데모 앱 (Vite dev — 포트 4002)
npm run app:dev
```

브라우저에서 **http://localhost:4002** — 모바일 폭으로 보려면 개발자도구의 디바이스 툴바(반응형)를 켠다.

| 포트 | 무엇 |
|------|------|
| 4000 | 데모 백엔드(service) — 앱이 메뉴 메타·화면 데이터·로그인을 직접 친다 |
| 4001 | 데모 웹(Next.js·`npm run demo:web`) — 데스크톱 어드민(별개 하니스) |
| 4002 | 데모 모바일 앱(이 앱·`npm run app:dev`) |

CORS: 데모 service 가 `APP_ORIGIN`(기본 `http://localhost:4002`) 오리진에 credentials 허용을 켜 둔다
(`apps/demo/service/src/main.ts`). 다른 포트/LAN IP 로 띄우면 그 service 의 `APP_ORIGIN` 에 추가한다.

## 로그인

세션 인증이다(데모 service 의 AuthModule). 데모 시드가 만드는 계정:

| 아이디 | 비밀번호 | 비고 |
|--------|----------|------|
| `admin` | `admin1234` | 전 권한 운영자(데모 기본) |
| `super` | `super1234` | 플랫폼 운영자(super) |
| `dadmin` | `dadmin1234` | 기본 도메인 운영자 |
| `viewer` | `viewer1234` | 권한 실험용 일반 사용자 |

로그인 화면은 미인증 시 자동으로 뜬다(셸 가드). 로그인하면 홈으로 이동한다.

## 표면(surface) 전환 — 표면별 메뉴 분기 시연

이 앱의 핵심 시연은 **표면(디바이스 클래스)별로 드로어가 갈리는 것**이다. 백엔드 `GET /menus?device=<표면코드>`
가 `category = null`(전 표면) + `category = 표면코드`(전용) 메뉴만 돌려준다(ADR 0114).

데모 시드가 깐 표면별 앱 메뉴(그룹 "모바일 앱" 아래):

| 메뉴 | 화면(template) | 표면(category) |
|------|----------------|----------------|
| 홈 | `home` | 전 표면(null·표면 전환 세그먼트가 있어 늘 닿음) |
| 주문 | `orders` | `sample-a` 전용 |
| 활동 | `orders` | `sample-b` 전용 |

→ `device=sample-a` 면 **홈+주문**, `device=sample-b` 면 **홈+활동** 으로 드로어가 갈린다.

전환 방법 두 가지:

1. **앱 안에서**: 홈 화면의 "표면 전환" 세그먼트(전체 / 표면 A / 표면 B)를 누르면 셸이 그 표면으로 메뉴를
   다시 받아 드로어(왼쪽 위 메뉴 버튼)가 달라진다.
2. **부팅 기본 표면**: `.env`(`apps/demo-app/.env`)에 `VITE_APP_SURFACE=sample-a` 를 주면 그 표면으로
   시작한다. 비우면 전 표면(전체 메뉴).

```bash
# 예: 표면 A 로 부팅
echo "VITE_API_BASE_URL=http://localhost:4000\nVITE_APP_SURFACE=sample-a" > apps/demo-app/.env
npm run app:dev
```

> `apps/demo-app/.env.example` 에 키 설명이 있다.

## 드로어·모바일 UX

- **드로어**: 왼쪽 위 메뉴 버튼(또는 넓은 화면에선 split-pane 고정) → 메뉴 그룹·화면 링크. 표면 메뉴는
  "모바일 앱" 그룹 아래에 모인다.
- **목록 화면(주문/활동·`orders` 템플릿)**: 로딩 스켈레톤 → 풀폭 카드 목록 → 카드 탭 시 바텀시트(아래에서
  올라오는 시트·끌어서 펼침/닫힘) → 당겨서 새로고침.
- **데스크톱 어드민 메뉴**: 전 표면(null) 메뉴엔 데모 웹의 어드민 화면도 섞여 들어온다(같은 백엔드를 웹·앱이
  공유하므로). 이 화면들은 모바일 템플릿이 없어 "화면 없음" 안내가 뜬다 — 셸의 친절한 폴백(빈 화면 금지) 시연이며,
  앱 전용 깔끔한 메뉴 세트는 소비측이 표면 코드로 분리한다.

## 빌드 / 네이티브

```bash
npm run app:build          # vite build → dist (Capacitor webDir)
npm run app:preview        # 빌드 산출물 미리보기
npm run cap:sync -w metaframe-demo-app   # 네이티브 프로젝트 동기화(Capacitor)
```

## 알려진 제약

- **실기기 세션 쿠키(cross-site)**: 실기기에서 앱(다른 호스트)이 PC 의 service 를 칠 때 세션 쿠키는
  cross-site 가 되어 `SameSite=None; Secure`(=https) 가 필요하다 — 로컬 http 동일 사이트(localhost 다른 포트)
  데모에선 동작하나 실기기 http 에선 안 붙을 수 있다. 이 경우 토큰 기반 `AuthStrategy` 어댑터로 교체한다(백엔드
  레지스트리에 가용). 환경 없어 실기기 검증은 보류.
- E2E 자동화(Appium/Playwright)는 도입 안 함(YAGNI) — 화면 시각 검증은 수동(§5.2).
