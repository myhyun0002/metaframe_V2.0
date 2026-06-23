# metaframe 데모 모바일 앱 (apps/demo-app)

`@metaframe/app`(Ionic React + Capacitor + Vite) 모바일 셸의 **화면 검증 하니스**다(§5.2 모바일판).
메타(메뉴·표면·화면) 한 벌로 하단 탭바·라우팅·화면이 동적으로 뜨는 걸 실제로 띄워 본다.

소비 앱(L2)이 하는 일의 시연: `MetaApp` 셸에 **설정**과 **화면 glob**(`import.meta.glob('./screens/*.tsx')`)
만 넘기면 된다(`src/main.tsx`). 메뉴 메타의 `template` 이 화면 파일 베이스명(`screens/home.tsx`·`explore.tsx`)을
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
> 표면 분리 v2(ADR 0115) 도입으로 기존 DB 의 옛 메뉴 category 가 남아 있으면 모바일 노출이 어긋난다 — **fresh seed 권장**.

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

### CORS·실기기(LAN IP)

데모 service 가 `APP_ORIGIN` 오리진에 credentials 허용을 켜 둔다(`apps/demo/service/src/main.ts`·기본
`http://localhost:4002`). 여러 오리진은 **콤마로** 나열한다. 실기기(폰)에서 PC 의 service 를 치려면 PC 의 LAN IP
오리진을 추가하고, 앱이 그 IP 로 백엔드를 치게 `VITE_API_BASE_URL` 도 같은 IP 로 준다.

```bash
# 예: PC LAN IP 가 192.168.0.10 일 때 — service 와 앱 양쪽에 IP 를 알린다
# (apps/demo/service/.env)  APP_ORIGIN=http://localhost:4002,http://192.168.0.10:4002
# (apps/demo-app/.env)      VITE_API_BASE_URL=http://192.168.0.10:4000
npm run app:dev -- --host    # vite 를 0.0.0.0 으로 열어 같은 와이파이의 폰이 4002 에 접속
```

> 실기기 http cross-site 세션 쿠키 제약은 아래 "알려진 제약" 참고.

## 로그인

세션 인증이다(데모 service 의 AuthModule). 데모 시드가 만드는 계정:

| 아이디 | 비밀번호 | 비고 |
|--------|----------|------|
| `admin` | `admin1234` | 전 권한 운영자(데모 기본) |
| `super` | `super1234` | 플랫폼 운영자(super) |
| `dadmin` | `dadmin1234` | 기본 도메인 운영자 |
| `viewer` | `viewer1234` | 권한 실험용 일반 사용자 |

로그인 화면(그라데이션 브랜드 진입·시안 §4-01)은 미인증 시 자동으로 뜨고, 이때 하단 탭바는 숨겨진다.
로그인하면 홈으로 이동하며 탭바가 나타난다.

## 하단 탭바 내비 (드로어 폐기)

내비는 **하단 탭바**다(IonTabs·시안 §6 고정 5-슬롯 프레임). IonMenu 드로어는 쓰지 않는다.

- **내비 슬롯(최대 3)** = 현재 표면 트리의 최상위 화면(rank 순) = 데모 기준 **홈·탐색·알림**.
- **중앙 FAB('+')** = 셸 액션(`config.primaryAction`) — 데모는 "새 항목" 바텀시트를 연다(미설정이면 미렌더).
- **더보기** = `MoreScreen`(라우팅 화면) — 4번째 이후 화면·그룹이 리스트로 떨어진다(주문/활동·상세·즐겨찾기 등) +
  프로필·표면 배지·로그아웃.

## 표면(surface) 분리 — 모바일 전용 메뉴만 (표면 분리 v2·ADR 0115)

이 앱의 핵심 시연은 **웹 어드민 메뉴는 숨고 모바일 메뉴만 뜨는 것**이다. 백엔드 `GET /menus?device=<표면코드>`
가 `category = '*'`(전 표면 공용) + `category = 표면코드`(전용) 메뉴만 돌려준다(`null`=기본 표면[웹]·타 표면 제외).

데모 시드가 깐 표면별 앱 메뉴(그룹 "모바일 앱" 아래):

| 메뉴 | 화면(template) | 표면(category) | 노출 |
|------|----------------|----------------|------|
| 홈·탐색·알림·상세·즐겨찾기 | `home`·`explore`·`notifications`·`detail`·`favorites` | `*`(전 표면 공용) | 모든 모바일 표면 |
| 주문 | `explore` | `sample-a` 전용 | sample-a 일 때만 |
| 활동 | `explore` | `sample-b` 전용 | sample-b 일 때만 |
| (웹 어드민: 대시보드·계정/역할·설정·잡 등) | — | `null`(기본 표면=웹) | **모바일 미노출** |

→ `device=sample-a` 면 탭바 **홈·탐색·알림** + 더보기 **주문·상세·즐겨찾기**, `device=sample-b` 면 더보기의 주문이
**활동** 으로 갈린다. 웹 어드민 메뉴는 어느 표면에서도 안 뜬다(더보기 "모바일 전용 메뉴만 표시" 배지가 그 시각 확인).

전환 방법 두 가지:

1. **앱 안에서**: 홈 화면 하단의 "표면 전환 (데모)" 칩(표면 A / 표면 B)을 누르면 셸이 그 표면으로 메뉴를 다시
   받아 탭바·더보기가 달라진다(주문↔활동).
2. **부팅 기본 표면**: `.env`(`apps/demo-app/.env`)의 `VITE_APP_SURFACE` 로 시작 표면을 정한다(미지정 시 기본 `sample-a`).

```bash
# 예: 표면 A 로 부팅
printf "VITE_API_BASE_URL=http://localhost:4000\nVITE_APP_SURFACE=sample-a\n" > apps/demo-app/.env
npm run app:dev
```

> 표면을 비워도(미지정) 데모 기본은 `sample-a` 라 표면 분리가 늘 켜진다(웹 메뉴 누수 0). `.env.example` 참고.

## 모바일 UX (시안 재현)

- **홈(시안 02)**: 블러 헤더 인사 + 요약 카드(스파클라인) + 퀵액션 + 스토리 링 + 피드 카드.
- **탐색(시안 03)**: 검색바 + 필터 칩 + 당겨서 새로고침 + 로딩 스켈레톤 → 섹션 리스트(상태 pill). 행 탭 → 상세.
- **상세(시안 04)**: 히어로 + 시트 콘텐츠 + 하단 액션바. 탐색 행에서 진입(뒤로 가기로 복귀).
- **더보기(시안 05)**: 프로필 + 표면 배지 + 메뉴 섹션(주문/활동·상세·즐겨찾기) + 로그아웃.
- **상태(시안 06·07)**: 즐겨찾기=빈 상태, 탐색=스켈레톤·바텀시트·토스트.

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
