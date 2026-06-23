# 0116 — 모바일 앱 비주얼 재설계 + 하단 탭바 내비 ("토스 정돈 + 인스타 생동")

상태: 채택(설계)
관련: 스펙 [2026-06-24-mobile-app-redesign](../specs/2026-06-24-mobile-app-redesign.md) · [ADR 0115](0115-surface-separation-model-v2.md)(표면 분리) ·
[ADR 0113](0113-mobile-app-framework-ionic-react.md)(셸 라이브러리) · [ADR 0112](0112-soft-visual-tone-and-refined-motion.md)(모션·그림자 토큰)
공개 계약(§8.3): `@metaframe/app` exports(신규 컴포넌트·`AppTabBar`·`toAppTabs`)·`ShellConfig`(`maxTabs?`) — **전부 additive**

## 맥락

모바일 셸 엔진(라우팅·메타 구동·표면 필터·glob 레지스트리)은 작동하나, 그 위 내비·비주얼·콘텐츠가 Ionic 기본 +
색만 입힌 수준이다. 드로어 단일 내비(ADR 0113 §3 가 IonTabs 를 v1 제외로 미룸)·개발자 설명문 화면·밋밋한 로그인.
"진짜 모바일 앱"(인스타/토스 결)으로 끌어올린다 — 엔진은 그대로, 그 위만.

## 결정

### 1. 하단 탭바 내비 = 메타 컨벤션 (zero-schema·데이터 주도)

- **탭 = 현재 표면 트리의 최상위 SCREEN 메뉴**(menuType=SCREEN·parentId=null), rank 순, **최대 `maxTabs`**(설정·
  기본 5). 라벨·아이콘·경로 = `menus.label`·`menus.icon`·`menus.path`(기존 메타 재사용·새 컬럼 0).
- 최상위 SCREEN 이 maxTabs 초과거나 그룹(MENU)이 있으면 마지막에 **"더보기" 탭**(드로어 열기·전체 트리).
- 탭 자격 화면이 0 이면 탭바 숨김 + 드로어 단일(빈 탭바 금지·死메타 회피).
- 탭바는 **내비 전용**(HIG·Material 실측 — 탭은 액션이 아니다). 미인증/로그인은 탭바 CSS 숨김.

**근거(실측)**: iOS HIG·Material 모두 하단 탭 **3–5개**(최대 5·초과는 드로어/탭으로)·내비 전용 권고
([HIG Tab bars](https://developer.apple.com/design/human-interface-guidelines/components/navigation-and-search/tab-bars/) ·
[Material Bottom navigation](https://m2.material.io/components/bottom-navigation)).

**왜 컨벤션인가**(새 컬럼/설정 아님): §3.2 데이터 주도·§3.19 스키마 회피·ADR 0114 선례(기존 메타 재사용). "최상위
SCREEN=주요 내비"는 직관적이고 그룹/하위는 자연히 드로어로 떨어진다. 순수 변환 `toAppTabs(tree, maxTabs)` 로 분리해
분기 대신 데이터 규칙으로 푼다(단위 테스트 가능). 실수요(탭 비-탭 명시 제어)가 모이면 별도 메타로 일반화.

### 2. 셸 구조 = IonTabs 전환 (falsy 트랩 회피 유지)

`IonSplitPane > IonMenu(드로어) + IonTabs > [ IonRouterOutlet(정적 Route) + IonTabBar slot="bottom"(동적
IonTabButton 배열) ]`. IonMenu `contentId` = outlet id(공존·context7 실측). **falsy 트랩 동일 적용**: outlet 직접
자식에 boolean false 금지 → 정적 `Route` + `(principal ? routes : []).map()`(ADR 0113 의 버그 픽스 보존). 로그인/
미인증은 단일 IonTabs 유지 + 탭바 CSS 숨김(outlet 리마운트 0). "더보기" 탭 = `menuController.open()`(또는
IonMenuToggle)로 드로어 토글 — 런타임 동작은 s1 preview 스파이크로 고정(app-shell-runtime-verify).

### 3. 비주얼 전면 — 토큰 확장(색·radius·폰트 불변)

테마 엔진이 색·radius·폰트를 런타임 소유하므로 **불변**. app.css·ionic-theme.css 에서 손대는 것은 *결*뿐이고,
값은 web tokens.css 단일 출처(`--shadow-*`·`--ease-*`·`--duration-*`·ADR 0111·0112)를 재사용한다:
- **헤더**: backdrop blur(반투명·`--shadow-sm`)로 본문과 부드럽게 분리(테두리 남발 금지·§7.3).
- **하단 탭바**: blur 배경·활성 탭 인디케이터(포인트 컬러 토큰·또렷한 대비·§7.3)·아이콘 press 모션(<300ms·인스타식
  bounce/snap). 솔리드 진파랑 큰 채움 금지(§7.3 — 인디케이터·포인트로 또렷함).
- **카드**: 층진 그림자(`--shadow-md`)·press 스케일(눌린 피드백·§7.5)·풀폭·넉넉한 radius(`--mf-radius`).
- **여백·타이포·모션**: 여백 스케일 정돈(토스식 정돈)·타이포 위계(크기·굵기·대비)·모션 토큰(`--ease-soft` 등·<300ms·
  ease-in-out 물리감).

**모션 근거(실측·websearch)**: 모바일 마이크로 인터랙션 <300ms·물리감 이징·인스타 = tap bounce·fluid slide·gentle
snap. 과한 모션 금지(§7.5 — `prefers-reduced-motion` 존중·기존 app.css 패턴 유지).

### 4. 모바일 컴포넌트 세트 (L1 export·additive·실사용분만)

도메인 중립 프리미티브를 `@metaframe/app` 가 export 하고 데모/L2 가 조립(L1 제공·L2 조립·정체성). **실제 재설계 데모
화면이 쓰는 것만**(YAGNI·死메타0): ListCard·SummaryStat·SectionHeader·EmptyState·SkeletonList·PullToRefresh 래퍼·
BottomSheet 래퍼·Avatar. 전부 토큰만 참조(§7.1 단일 출처)·props 계약 additive(신규 export).

### 5. 로그인 재설계 (브랜드 임팩트·웹 톤 일관)

그라데이션 배경(포인트 컬러 토큰 기반·색은 테마 소유)·로고/이니셜 마크·부드러운 진입(기존 `mf-float-up` 결 확장)·
웹 `login-form` brand 슬롯(ADR 0111) 톤과 일관. 실패 3요소(§7.6)·메시지 단일 출처 유지.

### 6. 데모 화면 재설계 (쇼케이스·도메인 중립)

개발자 설명문 폐기 → 진짜 앱: **대시보드**(SummaryStat 그리드 + 최근 활동 피드 미리보기)·**피드**(카드 리스트·당겨서
새로고침·스켈레톤·바텀시트 상세·인스타 결)·**리스트**(요약 리스트·토스 결)·**더보기**(전체 메뉴 + 표면 전환 시연
도구). 표면 전환 세그먼트는 홈에서 더보기/설정으로 이동(홈은 깔끔한 대시보드). 전부 도메인 중립 샘플.

### 7. CORS·실행 안정화

포트 4002 확정(vite.config 이미 적용)·백엔드 CORS `APP_ORIGIN` 콤마 다중 오리진·credentials(이미 적용)·실기기 LAN
IP 안내·README 실행 절차 갱신. 신규 코드 최소(확인·문서).

## 대안 (기각)

- **드로어 단일 유지**(ADR 0113 v1): 한 손 조작·주요 화면 즉시 접근이 약함. 인스타/토스 결이 안 남. 모바일 1급
  내비 = 하단 탭바가 정답(HIG/Material). 채택.
- **탭 구성 신규 메타 컬럼/설정**: 死메타 위험·스키마 변경. 컨벤션(최상위 SCREEN)으로 충분(§3.2). 기각.
- **색·radius 모바일 별도 토큰**: 테마 엔진 단일 출처 위반(§7.1)·drift. 기각 — 결(그림자·모션·여백)만 손댐.

## 결과

스키마 변경 0·새 메타 컬럼 0·색/radius/폰트 불변. 계약 전부 additive(신규 export·`maxTabs` 기본값). 死메타0(탭바·
컴포넌트·로그인·표면 분리가 실제 런타임 적용). 구현 = 스펙 s1(표면+탭바)·s2(비주얼+로그인)·s3(컴포넌트+데모).
시각 검증은 데모 앱 preview(:4002·사용자·§5.2).
