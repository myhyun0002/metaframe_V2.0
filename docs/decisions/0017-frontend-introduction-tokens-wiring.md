# ADR 0017 — 프론트엔드 도입: 디자인 토큰 · 폴더 구조 · dev↔API 연동

- 상태: 채택됨
- 날짜: 2026-06-03
- 관련: [랭킹 화면 v1 스펙](../specs/2026-06-03-frontend-ranking-v1.md), [0015 recommendation 브랜드 랭킹](0015-recommendation-brand-ranking.md), [0016 브랜드 품질 denylist](0016-brand-quality-denylist.md), [CLAUDE.md §7 UI/UX 절대 원칙](../../CLAUDE.md), [ARCHITECTURE §4·§5](../../ARCHITECTURE.md)

## 맥락

백엔드 파이프라인(sourcing→catalog→recommendation)이 검색량 순 브랜드 랭킹을 `GET /recommendations/brands` 로 노출하고, 백필 90행으로 실데이터까지 검증됐다(ADR 0015). 하지만 셀러가 볼 **화면**이 없다 — 리포에 프론트 앱 자체가 없다. CLAUDE.md §7 이 UI/UX 절대 원칙(스택·단일 출처·토큰 정체성)을 이미 못박았으나, **실제 디렉터리 위치·파일 경로·구체 토큰 값·dev 연동 방식**은 미정이다.

이 ADR 은 그 다섯 가지(①~⑤)를 확정해, 첫 화면(읽기 전용 랭킹 테이블, [v1 스펙](../specs/2026-06-03-frontend-ranking-v1.md))과 이후 모든 프론트 작업의 토대를 굳힌다. **구체 토큰 값의 단일 출처는 토큰 파일**(`web/app/globals.css`)이고, 이 ADR 은 그 **결정 근거**만 기록한다(값 중복 = drift, CLAUDE.md §7.1).

## 결정

### ① 프론트 디렉터리 위치 = 리포 루트 `web/` (백엔드 `src/` 와 형제)

- Next.js(App Router) 앱을 **`web/`** 에 둔다. 자체 `package.json`·`tsconfig.json`·`node_modules`·빌드 파이프라인을 갖는 **독립 앱**. 백엔드(`src/`, NestJS)와 의존성·빌드 완전 분리.
- dev 포트: Nest `:3000`(기존), Next `:3001`(`next dev -p 3001`) — 충돌 회피.
- **경계(§7.2)는 "분리 + 격리"로 성립한다**: `web/` 는 별도 package·tsconfig 라 백엔드 의존성 그래프 밖이고, `depcruise src` 는 `web/` 를 **스캔하지 않는다**(격리). 이는 헥사고날 빌드 게이트가 "구조적으로 import 을 막는다"는 뜻이 **아니다** — 물리적으로는 상대경로로 `../src` 를 import 할 여지가 남는다.
  - **하드 가드는 백로그**: `web/.eslintrc` 에 `no-restricted-imports` 로 `../src`·`../../src` 패턴을 빌드 에러로 막는 규칙을 추가하면 §7.2(프론트는 공개 HTTP API 만 소비)를 빌드 단계에서 강제할 수 있다. v1 에선 도입하지 않고(YAGNI, 첫 화면은 RSC 서버 fetch 만), 프론트가 커지면 추가한다.
- **기각 — `src/web/` 또는 NestJS 모듈 내부**: 백엔드 모듈 경계(depcruise)와 프론트 빌드가 한 그래프에 섞여 도구·tsconfig 가 충돌한다. 물리 분리가 정답.
- **기각 — 별도 리포(멀티레포)**: 1인 개발·단일 배포 단계라 오버헤드만 큼. 한 리포 두 앱(`src/`·`web/`)로 충분.

### ② 단일 출처 폴더·파일 경로 (전부 `web/` 안)

CLAUDE.md §7.1 의 "흩어짐 금지" 자산별 단일 출처를 실제 경로로 확정한다.

| 자산 | 경로 | 역할 |
|------|------|------|
| **디자인 토큰** | `web/app/globals.css` | Tailwind v4 **CSS-first `@theme` + CSS 변수**. 색·간격·radius·타이포 한 곳. |
| **shadcn 설정** | `web/components.json` | shadcn CLI 설정(스타일·별칭·토큰 매핑). |
| **공통 컴포넌트** | `web/components/ui/` | shadcn 프리미티브(table·skeleton·button …). |
| **조합 컴포넌트** | `web/components/` | 화면 단위 조합(`brand-ranking-table.tsx` 등). |
| **메시지·문구** | `web/lib/messages.ts` | 모든 사용자 문구·에러 메시지(§7.6) 단일 출처. |
| **API 클라이언트** | `web/lib/api.ts` | 응답 타입 + `getBrandRanking()`. 프론트의 유일한 백엔드 접점. |
| **유틸** | `web/lib/utils.ts` | shadcn `cn()` 등. |
| **레이아웃 셸** | `web/app/layout.tsx` | Pretendard 로드·`<html lang="ko">`·공통 셸. 모든 화면 재사용. |

- **타이포·폰트도 토큰 단일 출처**: 폰트 패밀리(Pretendard)·크기·굵기·줄간격은 `globals.css` 토큰에만 정의. 컴포넌트 `font-size`·`font-family` 하드코딩 금지(§7.1).
- **아이콘 = lucide 한 세트**(shadcn 기본). v1 은 아이콘 거의 없음(재시도 정도).

### ③ 구체 토큰 값 (단일 출처 = 토큰 파일, 여기엔 결정만)

- **포인트 컬러(primary)** = **`#2563eb`**(Tailwind blue-600), hover **`#1d4ed8`**(blue-700). 인디고보다 채도 높고 활기찬 표준 블루. §7.1 의 "포인트 컬러=인디고/블루 계열" 중 블루로 확정.
- **기본 radius** = **`0.625rem`**(shadcn 기본 `--radius`). 버튼·카드·인풋 모두 이 토큰 참조(직각 금지, §7.3).
- **타이포** = Tailwind/shadcn **기본 스케일 그대로** + 패밀리 **Pretendard**.
- **중립 그레이·간격·그림자** = shadcn/Tailwind **기본값 그대로**(프로젝트 고유 값은 포인트 컬러·radius·폰트 셋뿐 — §7.1).
- **이 값들의 실제 정의처는 `web/app/globals.css`**(+ shadcn 토큰 변수). ADR 은 값을 베끼지 않고 결정·근거만 둔다 — 토큰 파일이 바뀌면 그것이 진실, drift 방지.

### ④ dev↔API 연동 = Next rewrites 프록시 (CORS 없음, 백엔드 불변)

- `web/next.config.ts` 의 **`rewrites()`** 로 `/api/:path*` → `${API_BASE_URL}/:path*` 프록시. 브라우저는 **same-origin** `/api/...` 만 보므로 **CORS 자체가 없다**.
- **단일 env `API_BASE_URL`**(기본 `http://localhost:3000`)이 **RSC 서버 fetch 와 rewrites 타깃 둘 다의 출처**(설정 단일 출처, §3.6).
- v1 화면은 **RSC**(§7.1 기본)라 데이터 fetch 가 **Next 서버에서 백엔드로 직접**(server-to-server) 일어난다 → 브라우저가 백엔드를 직접 안 침 → **`src/main.ts` 변경 0**(§3.9 기존 동작 불변). rewrites 프록시는 **향후 클라이언트 컴포넌트 호출용 경계**로도 선언해 둔다.
- **기각 — 브라우저 CORS 직접 호출**: `src/main.ts` 에 `app.enableCors()` 추가(백엔드 동작 변경) + CORS 설정 노출. dev 에서 프록시 대비 이점 없음. 기각.

### ⑤ v1 화면 범위 = 읽기 전용 검색량 순 브랜드 랭킹 (전체 표시)

- 인덱스 라우트 `web/app/page.tsx`(=대시보드), **RSC**. 컬럼: **순위 · 브랜드 · 검색량 · 출처수**(`RankedBrand` 그대로). 정렬·검색·페이지네이션 없음(§7.4 YAGNI).
- **표시 범위 = 랭킹 전체**: 페이지네이션이 없으므로 `GET /recommendations/brands`(limit 미지정)로 **전체(현재 90행)를 한 화면에 렌더**한다. top-N 잘라내기 안 함 — 셀러가 전체 수요 분포를 본다. (수천 행으로 커지면 그때 페이지네이션/가상스크롤 별도 결정.)
- **3상태 필수(§7.5)** + **명시적 실패 안내(§7.6)**: 상세는 v1 스펙 참조. 문구는 `lib/messages.ts` 단일 출처.

## 결과

- 리포에 두 앱 공존: `src/`(NestJS, 기존 그대로) + `web/`(Next.js, 신규). 백엔드 코드·테스트·depcruise·빌드 **변경 0**.
- 첫 화면([v1 스펙](../specs/2026-06-03-frontend-ranking-v1.md))과 이후 모든 프론트 작업이 위 폴더·토큰·연동 규약을 따른다.
- Pretendard 는 v1 에서 **CDN 로드 허용**(빠른 도입). **추후 `next/font`(로컬 서브셋, self-host)로 전환**해 외부 의존·FOUT 을 줄인다 — 백로그.
- depcruise 는 `src/` 만 강제(불변). 프론트 경계(§7.2)는 v1 에선 "분리+격리"로 성립, 하드 가드(eslint `no-restricted-imports`)는 백로그.

## 미래 옵션 (지금 안 함)

- **실시간 푸시(SSE)**: 크롤이 새 브랜드를 발견할 때 랭킹을 자동 갱신하는 게 진짜 필요해지면 그때 SSE 검토(§7.2). v1 은 요청 시 fetch 로 충분 — WebSocket·폴링 도입 금지.
- **denylist 관리 UI**: ADR 0016 은 pgAdmin 전용. 화면으로 관리할 필요가 측정되면 별도 결정.
- **상태관리·다크모드·국제화·애니메이션 라이브러리**: 필요해지기 전 도입 금지(§7.1 YAGNI).

## 대안 / 기각 (요약)

- **디렉터리**: `src/web/`(도구 충돌)·멀티레포(오버헤드) 기각 → 한 리포 `web/`.
- **dev 연동**: 브라우저 CORS 직접(백엔드 변경·CORS 노출) 기각 → Next rewrites 프록시.
- **포인트 컬러**: 인디고-600(#4f46e5) 후보였으나 블루-600(#2563eb) 채택(활기·표준).
- **Tailwind 버전**: v3(토큰이 config+css 두 곳) 기각 → v4(globals.css `@theme` 단일 출처, shadcn 현재 기본).
- **프론트 경계 하드 가드 즉시 도입**: v1 RSC 만이라 YAGNI → 백로그.
