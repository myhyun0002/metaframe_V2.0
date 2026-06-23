# Handoff: 모바일 앱 셸 비주얼·UX 재설계 ("토스 정돈 + 인스타 생동")

> 대상 코드베이스: `apps/demo-app` (@metaframe/app, Ionic + React)
> 작업 성격: **설계/시안 핸드오프** — 코드는 0. 아래 시안을 기존 환경에 재구현.

---

## 0. Claude Code에게 (가장 먼저 읽을 것)

이 폴더의 HTML 파일은 **프로덕션 코드가 아니라 디자인 레퍼런스**입니다. 의도한 룩앤필·동작·간격·타이포를 보여주는 프로토타입이며, **그대로 복사해 넣는 코드가 아닙니다.** 작업은 이 HTML 시안을 `apps/demo-app`의 **기존 Ionic + React 환경·패턴**으로 **재구현**하는 것입니다 (IonPage / IonTabs / IonHeader / IonModal 등).

### 절대 건드리지 말 것 (유지)
- `MetaApp` 라우팅 · `ShellProvider` 상태 · 표면 필터 · `ScreenRegistry` glob · 동적 라우팅(메뉴메타→화면). **잘 작동함, 구조 유지.**
- ⚠️ **`MetaApp.tsx`의 falsy 라우팅 버그 픽스 보존**: `IonRouterOutlet` 직접 자식에 boolean `false`가 섞이면(`{principal && routes.map()}`가 미인증 시 `false` 산출) 내부 스택매니저가 라우팅을 통째로 죽여 본문이 영구 빈 화면이 됨. 반드시 `{(principal ? routes : []).map()}` 형태 유지. 재설계에서도 이 함정 회피 → **정적 `Route` + 컴포넌트 내부 조건** 패턴.

### 불변 제약 (테마 엔진 소유)
- **색 · radius · 폰트 = `tokens.css` 런타임 소유 → 하드코딩 금지.** 아래 §7 "Design Tokens"의 값은 시안의 기본값일 뿐, 실제로는 전부 `var(--token)` 으로 참조해야 함. 새 토큰이 필요하면 `tokens.css` 단일 출처에 additive로 추가.
- 카피/문구는 `messages.ts` 단일 출처. 시안의 한글 텍스트는 메시지 키로 치환.
- `@metaframe/app` 은 도메인 중립 · 확장지점(§8.1·8.2). 시안의 샘플 콘텐츠(운영 리포트 등)는 **도메인 중립 데모 데이터**로 이해할 것 — 도메인 결합 금지.

### 계약 변경 절차
표면 분리 모델이 L1 계약 변경이면 → **ADR + additive(웹 비파괴) + L2 통보**. 死메타 0.

---

## 1. Overview

기존 모바일 앱이 (1) 드로어에 웹 어드민 메뉴가 다 노출되고 (2) 화면이 개발자 설명문뿐이고 (3) 셸이 Ionic 기본+색만 입힌 수준이고 (4) 로그인이 밋밋한 문제를 해결하는 **셸 비주얼 + 하단 탭바 내비 + 진짜 앱 콘텐츠** 재설계입니다.

핵심 방향:
- **하단 탭바 중심 내비** — 주요 5개(홈·탐색·추가·알림·더보기)는 탭바, 나머지는 더보기/드로어.
- **표면 분리** — 모바일 앱은 **모바일 전용 메뉴만**. 웹 어드민 메뉴는 숨김 (ADR 0114의 `category=null=전 표면` 한계 해결).
- **토스식 정돈** — 넉넉한 여백, 큰 숫자 요약 카드, 부드러운 이징.
- **인스타식 생동** — 스토리 링, 풀블리드 미디어 피드 카드.

## 2. Fidelity

**High-fidelity (hifi).** 최종 색·타이포·간격·radius·모션이 확정된 픽셀 단위 시안. 단, 색/radius/폰트 리터럴은 §0 제약대로 `tokens.css` 토큰으로 매핑해 재현할 것. 레이아웃·간격·컴포넌트 구조·인터랙션은 시안 그대로 픽셀 정합.

## 3. 디자인 파일

| 파일 | 용도 |
|---|---|
| `App Redesign (standalone).html` | **브라우저에서 바로 열어 보는 시안** (오프라인 단일 파일). 7개 화면 한 보드. |
| `App Redesign.dc.html` | 원본 소스 (Design Component). 마크업/인라인스타일 정밀 확인용. `support.js` 동일 폴더 필요. |
| `support.js` | 위 .dc.html 런타임. |

7개 화면이 가로 스크롤 보드에 라벨과 함께 배치됨: **01 로그인 · 02 홈 · 03 탐색(리스트) · 04 상세 · 05 더보기(드로어) · 06 빈 상태 · 07 스켈레톤·바텀시트·토스트.**

---

## 4. Screens / Views

### 01 · 로그인 (Login)
- **Purpose**: 브랜드 임팩트 진입. 시작/로그인.
- **Layout**: 풀스크린 그라데이션 배경. 세로 flex, 상단 1/2 = 로고+헤드라인(중앙 정렬, 수직 center), 하단 = CTA 2개 + 약관.
- **Components**:
  - 배경: `linear-gradient(165deg, #2F6BFF 0%, #4A52F0 50%, #7B2DF5 100%)` + radial glow 2개(우상단 흰빛, 좌하단 핑크 `rgba(255,45,155,.30)`).
  - 로고 타일: 68×68, radius 22, `rgba(255,255,255,.18)` + blur(8px) + 1px 흰 테두리, 내부 26×26 흰 다이아(45° 회전).
  - 헤드라인: 34px / 800 / line-height 1.18 / letter-spacing -0.03em, 흰색. ("하나의 화면에서 / 모든 흐름을 / 정돈하세요")
  - Primary CTA: 100%×56, radius 16, bg #fff, text #2F6BFF 16/700, shadow `0 8px 24px rgba(0,0,0,.16)`. ("시작하기")
  - Secondary CTA: 56h, radius 16, `rgba(255,255,255,.08)` + blur, 1px `rgba(255,255,255,.30)` 테두리, 흰 16/600. ("기존 계정으로 로그인")
  - 진입 모션: `fadeUp` (opacity 0→1, translateY 14→0), 700ms `cubic-bezier(.32,.72,0,1)`, CTA 그룹 120ms 지연.
- **CORS/실행 주의**: 로그인 CORS 차단 이슈 → 포트 **4002** 확정, CORS 다중 오리진(localhost + 실기기 LAN) 허용, README 실행절차 갱신.

### 02 · 홈 (Home — 요약 + 피드)  ★ 셸 쇼케이스
- **Purpose**: 요약 대시보드 + 활동 피드. 모바일 셸의 대표 화면.
- **Layout**: `IonHeader`(블러, 고정 104px) + 스크롤 콘텐츠 + `IonTabBar`(84px). 콘텐츠는 세로 스택, 좌우 패딩 20.
- **Components**:
  - **블러 헤더**: `rgba(242,244,246,.72)` + `backdrop-filter: saturate(180%) blur(20px)`, 하단 1px hairline. 좌: "안녕하세요"(13/500 #8B8D98) + "김현재 님"(22/800 -0.03em). 우: 검색·알림 아이콘 버튼(40 원형 흰 배경, shadow), 알림 8px 코랄 닷.
  - **요약 카드**(토스식): 흰 카드 radius 24, padding 22, shadow `0 10px 30px rgba(20,21,26,.05)`. 라벨 "이번 주 활동"(14/600 #6B6E76) + 배지 "▲ 12.4%"(#00A857 on #E7FAF0, pill). 큰 숫자 "1,284" 38/800 -0.04em + "건 처리"(15/600 #A7AAB2). 미니 바차트 7개(높이 44, gap 6, radius 5, 강조 바 #2F6BFF / 나머지 #EAF1FF).
  - **퀵액션 4개**: 52×52 radius 18 #EAF1FF 타일 + 아이콘 #2F6BFF + 라벨 12/600. (새 항목·전체보기·즐겨찾기·통계)
  - **스토리 행**: 62 원형, 3px 패딩, 링 `linear-gradient(135deg,#FF6B57,#FF2D9B,#7B2DF5)`, 내부 아바타 + 2px #F2F4F6 보더. 마지막은 #E4E6EA 링 + "더보기" 플러스.
  - **피드 카드**(인스타식): 흰 radius 24. 헤더(38 원형 그라데이션 아바타 + 이름 14/700 + 메타 12 #A7AAB2 + ⋯). 미디어 188h `linear-gradient(135deg,#DCE7FF,#C9D7FF)` + 좌상단 monospace 라벨 + 좌하단 글래스 캡션. 액션바(하트·말풍선·전송 24px, 우측 북마크). 캡션("좋아요 128" 13/700 + 본문 14/1.5).
- **탭바**(홈 active): §6 공통.

### 03 · 탐색 (Explore — 리스트 + 당겨서 새로고침)
- **Purpose**: 검색·필터·항목 리스트 탐색.
- **Layout**: 고정 헤더(타이틀+검색바+칩) + 리스트 스크롤 + 탭바.
- **Components**:
  - 타이틀 "탐색" 26/800. 검색바: 46h #fff radius 14, 돋보기 + placeholder 15 #A7AAB2.
  - 필터 칩: active = #17171C bg/흰 텍스트 13/700, 비active = #fff 13/600 #4B4D55, 모두 pill, gap 8.
  - **풀투리프레시 인디케이터**: 리스트 위 살짝 보이는 스피너(#2F6BFF, `spin` 1s linear) + "당겨서 새로고침" 11/600. → Ionic `IonRefresher`/`IonRefresherContent`로 구현.
  - **리스트**: 섹션 헤더("오늘"/"어제" 12/700 #A7AAB2 +0.04em). 흰 카드 radius 20, 행 = 44 radius13 컬러 아이콘 타일 + 타이틀 15/700 + 서브 13 #A7AAB2 + 트레일링(상태 pill / 숫자 / chevron). 행 구분선 1px #F2F4F6, left-inset 73px.
  - 상태 pill 색: 진행중 #00A857/#E7FAF0, 보관 #8B8D98/#F2F4F6.
- **탭바**(탐색 active).

### 04 · 상세 (Detail — 하단 액션바)
- **Purpose**: 항목/게시물 상세.
- **Layout**: 풀블리드 히어로(340h) + 위로 겹친 시트 콘텐츠(radius 28 top, top:300) + 고정 하단 액션바(88h).
- **Components**:
  - 히어로: `linear-gradient(160deg,#2F6BFF,#5B3DF5,#7B2DF5)` + 하단 흰색 페이드 스크림.
  - 상단 nav: back/⋯ 버튼 40 원형 `rgba(11,11,15,.32)` + blur, 흰 아이콘 (오버레이).
  - 시트: 카테고리 pill(#2F6BFF on #EAF1FF) + 제목 25/800 1.25 -0.03em + 작성자 행(36 아바타 + 이름 14/700 + 메타 + "팔로우" 아웃라인 버튼) + 본문 15/1.7 #3A3C42 + 태그 칩(#F2F4F6 radius 10).
  - **하단 액션바**: 블러 배경, 좋아요·북마크 48 radius14 #F2F4F6 아이콘 버튼 + Primary "참여하기"(flex:1, 48h, radius14, #2F6BFF 흰 16/700).

### 05 · 더보기 (More — 드로어/프로필, 표면 분리)
- **Purpose**: 프로필 + 모바일 전용 설정 메뉴. **웹 어드민 메뉴는 절대 노출 금지.**
- **Layout**: 프로필 카드 + 표면 배지 + 메뉴 섹션들 + 로그아웃 + 탭바.
- **Components**:
  - 프로필 카드: 58 그라데이션 아바타 + 이름 18/800 + "운영팀 · 매니저" 13 #A7AAB2 + chevron.
  - **표면 배지**(핵심): #EAF1FF radius 14, 폰 아이콘 + "모바일 전용 메뉴만 표시 · 웹 어드민은 숨김" 12.5/600 #2F6BFF. → 실제로는 **표면 필터가 모바일 표면 메뉴만 반환**하도록 구현되어야 함을 의미. 이 배지는 그 계약의 시각적 확인.
  - 메뉴 섹션("내 활동"/"설정"): 흰 카드 radius 20, 행 = 36 radius11 아이콘 타일 + 라벨 15/600 + chevron, 구분선 left-inset 65px.
  - 로그아웃: 중앙 14/600 #FF6B57.
- **탭바**(더보기 active).

### 06 · 빈 상태 (Empty State)
- **Purpose**: 데이터 없을 때.
- **Layout**: 미니 헤더(back + 타이틀) + 중앙 정렬 콘텐츠.
- **Components**: 120 원형 #F2F4F6 + 48px 아웃라인 별 아이콘 #C7CAD1 / 제목 20/800 / 설명 15/1.6 #8B8D98 2줄 / Primary 버튼 52h radius15 #2F6BFF "항목 둘러보기"(+ 아이콘).

### 07 · 스켈레톤 · 바텀시트 · 토스트 (States)
- **Skeleton**: 카드형 시머 플레이스홀더. `@keyframes shimmer{0%{background-position:100% 0}100%{background-position:-100% 0}}`, `linear-gradient(90deg,#EEF0F3 25%,#F8F9FA 50%,#EEF0F3 75%)` bg-size 200%, 1.5s infinite. → `IonSkeletonText` 또는 동일 시머.
- **Toast**: 상단 #17171C radius14, 22 원형 #00C566 체크 + 메시지 14/600 흰 + "실행취소" 13/700 #7DA2FF. shadow `0 8px 24px rgba(0,0,0,.24)`.
- **Bottom Sheet** (`IonModal` sheet / breakpoints): 흰 radius 26 top, 38×5 핸들 #E4E6EA, 제목 18/800 + 서브 13 #A7AAB2, 옵션 행(아이콘 22 + 라벨 16/600, padding 14). 파괴 액션 "삭제하기" #FF3B30. 진입 `sheetUp` translateY 110%→0, 500ms `cubic-bezier(.32,.72,0,1)`. 뒤 스크림 `rgba(11,11,15,.36)`.

---

## 5. Interactions & Behavior
- **탭 전환**: 하단 탭바(IonTabs). active 색 = accent, 비active = #A7AAB2. 라벨 10/600~700. 중앙 "추가" = accent 42×30 radius11 FAB형 버튼(흰 +).
- **네비게이션**: 리스트 행 탭 → 상세. 상세 back → 복귀(정적 Route 유지). ⋯ 또는 길게누름 → 바텀시트.
- **풀투리프레시**: 리스트 당김 → 스피너 → 데이터 리로드.
- **모션 토큰**: 표준 이징 `cubic-bezier(.32,.72,0,1)`. fadeUp 700ms, sheetUp 500ms, shimmer 1.5s, spin 1s.
- **상태 머신**: 화면별 `loading(skeleton) → loaded | empty | error`. 액션 성공 → toast(+실행취소).
- **블러 표면**: 헤더/탭바/오버레이 버튼 = `backdrop-filter: saturate(180%) blur(20px)` (+ `-webkit-` 프리픽스).

## 6. 공통 — 하단 탭바 스펙
- 높이 84, bg `rgba(255,255,255,.82)` + blur, top 1px #ECEEF1.
- 5칸: 홈 · 탐색 · (추가, 중앙 FAB) · 알림 · 더보기. 각 칸 56w, 아이콘 25px + 라벨 10px.
- active: 아이콘 채움 + 색 #2F6BFF / 라벨 700 #2F6BFF. inactive: 아이콘 아웃라인 #A7AAB2 / 라벨 600 #A7AAB2.
- 홈 인디케이터: 134×5 radius3 #17171C, bottom 9.
- 디바이스 프레임(390×844, 다이내믹 아일랜드, 상태바)은 **시안 표현용** — 실제 구현엔 불필요.

## 7. Design Tokens  *(시안 기본값 — 전부 `tokens.css` `var(--…)` 로 매핑)*
```
/* Color */
--accent:        #2F6BFF   accent-weak: #EAF1FF   accent-line: #D6E4FF
--up/positive:   #00C566 / #00A857   up-weak: #E7FAF0 / #EEFBF4
--alert/coral:   #FF6B57   alert-weak: #FFF0ED
--danger:        #FF3B30
--violet:        #7B2DF5   violet-weak: #F3EEFF
--ink:           #17171C   ink-2: #3A3C42 / #4B4D55   ink-3: #8B8D98   ink-4: #A7AAB2
--surface:       #FFFFFF   surface-sunken: #F2F4F6   line: #ECEEF1 / #F2F4F6
--story-ring:    linear-gradient(135deg,#FF6B57,#FF2D9B,#7B2DF5)
--brand-grad:    linear-gradient(165deg,#2F6BFF,#4A52F0,#7B2DF5)

/* Radius */  pill 999 · card 24 · panel 20 · tile 13~18 · button 14~16 · sheet 26 · chip 10

/* Type (Pretendard) */
display 38/800 -0.04em · h1 34/800 -0.03em · h2 25~26/800 -0.03em
title 22/800 · section 18/800 · row-title 15/700 · body 15/500 1.7
label 14/600 · caption 13/500 · micro 12/600 · tab 10/600~700
(monospace = 플레이스홀더 라벨 전용)

/* Shadow */
card:   0 1px 3px rgba(20,21,26,.04), 0 10px 30px rgba(20,21,26,.05)
float:  0 8px 24px rgba(0,0,0,.16~.24)
sheet:  0 -8px 40px rgba(0,0,0,.12)

/* Spacing */ 화면 패딩 20 · 카드 패딩 18~22 · 행 패딩 14~16 · gap 8/12/14

/* Motion */ ease 표준 cubic-bezier(.32,.72,0,1)
```

## 8. Assets
- **폰트**: Pretendard (오픈소스). 시안은 `cdn.jsdelivr.net/gh/orioncactus/pretendard` CDN 사용 — 실제 폰트는 테마 엔진 소유.
- **아이콘**: 시안은 인라인 라인 SVG(stroke 2, round). 코드베이스 기존 아이콘 세트(예: ionicons / lucide)로 대체. 종류: home, search, plus, bell, menu(더보기), heart, comment, send, bookmark, star, clock, check, grid, list, settings, share, edit, trash, chevron-right/left, more(⋯), phone.
- **이미지**: 미디어는 `linear-gradient` + monospace 플레이스홀더 = **실제 이미지 슬롯**. 도메인 이미지로 교체.

## 9. 슬라이스 제안 (첫 슬라이스 = 가시적 임팩트)
1. **셸 비주얼 + 하단 탭바 + 로그인** (이 핸드오프 1차 범위) — 블러 헤더/탭바/IonTabs 골격, 로그인 그라데이션, 토큰 매핑.
2. **표면 분리 모델** — 모바일/웹/공용 표면 또렷이. it 스파이크로 실측 후 ADR 고정(additive, 웹 비파괴).
3. **데모 화면** — 홈 요약 대시보드 + 피드 + 탐색 리스트(도메인 중립 샘플).
4. **컴포넌트 세트** — 카드/리스트/요약/빈상태/스켈레톤/풀투리프레시/바텀시트/토스트.
5. **CORS·실행 안정화** — 포트 4002 확정, 다중 오리진, 실행 절차 README.
