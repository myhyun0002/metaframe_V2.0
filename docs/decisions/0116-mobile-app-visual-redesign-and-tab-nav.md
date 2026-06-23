# 0116 — 모바일 앱 비주얼 재설계 + 하단 탭바 내비 ("토스 정돈 + 인스타 생동")

상태: **구현 완료(2026-06-24·스펙 s1·s3·s4·s5·코드 게이트 green·시안 픽셀 시각 대조=사용자 §5.2)** · 시각 SSOT = `design_handoff_mobile_shell/`(핸드오프 시안·7화면) · 계약 전부 additive
관련: 스펙 [2026-06-24-mobile-app-redesign](../specs/2026-06-24-mobile-app-redesign.md) · [ADR 0115](0115-surface-separation-model-v2.md)(표면 분리) ·
[ADR 0113](0113-mobile-app-framework-ionic-react.md)(셸 라이브러리) · [ADR 0112](0112-soft-visual-tone-and-refined-motion.md)(모션·그림자 토큰)
공개 계약(§8.3): `@metaframe/app` exports(모바일 컴포넌트 세트·`AppTabBar`·`MoreScreen`·`toAppTabs`)·`ShellConfig`(`maxNavTabs?`·`primaryAction?`)·tokens.css 모바일 팔레트 토큰 — **전부 additive**

## 맥락

모바일 셸 엔진(라우팅·메타 구동·표면 필터·glob 레지스트리)은 작동하나, 그 위 내비·비주얼·콘텐츠가 Ionic 기본 +
색만 입힌 수준이다. 드로어 단일 내비(ADR 0113 §3 가 IonTabs 를 v1 제외로 미룸)·개발자 설명문 화면·밋밋한 로그인.
**디자인 핸드오프 시안(`design_handoff_mobile_shell/`)이 도착해, 이 ADR 은 그 시안을 유일 시각 출처(SSOT)로 한다** —
시안의 레이아웃·간격·radius·타이포·모션·컴포넌트 구조를 픽셀 그대로 재현하되, 하드코딩 색/radius/폰트만 tokens.css
`var(--…)` 로 매핑하고 한글 카피는 messages.ts 키로 치환한다. 엔진은 그대로, 그 위 셸·콘텐츠만 "진짜 모바일 앱"으로.

## 결정

### 1. 하단 탭바 = 고정 5-슬롯 프레임 + 메타 구동 내비 (zero-schema·데이터 주도)

시안 §6 의 탭바는 **고정 5-슬롯 프레임**이다: `[내비][내비][중앙 FAB][내비][더보기]`. 이 프레임(높이 84·blur
배경·홈 인디케이터)은 시안 그대로 두고, **내비 슬롯만 표면 메뉴 메타로 구동**한다(메타 정체성):

- **내비 슬롯(최대 3) = 현재 표면 트리의 최상위 SCREEN 메뉴**(menuType=SCREEN·parentId=null), rank 순, **최대
  `maxNavTabs`**(설정·기본 3 — 중앙 FAB 와 더보기 슬롯을 뺀 나머지). 라벨·아이콘·경로 = `menus.label`·`menus.icon`·
  `menus.path`(기존 메타 재사용·새 컬럼 0). 시안 데모 기준 = 홈·탐색·알림 3개.
- **더보기 슬롯(마지막·고정) = 라우팅된 셸 화면(`MoreScreen`)**. 드로어가 아니다(§2). 4번째 이후 최상위 SCREEN·모든
  그룹(MENU)·하위 메뉴가 이 화면 안에 리스트로 떨어진다(시안 §4-05 의 "메뉴 섹션들").
- **중앙 FAB('추가') 슬롯 = 셸 액션**(내비 아님). `config.primaryAction`(라벨·아이콘·핸들러) 이 있으면 렌더하고
  탭 시 바텀시트/핸들러를 연다. 미설정이면 **렌더하지 않는다**(死메타 회피 — 동작 없는 버튼 금지). 데모가
  `primaryAction` 을 주입해 시안의 5-슬롯 프레임을 띄운다. 탭바는 **내비 전용**(HIG — 탭은 액션이 아니다)이라 액션은
  탭이 아닌 FAB 로 분리된다.
- 내비 자격 화면이 0 이면 내비 슬롯 없이 더보기(+FAB)만 — 전체 트리는 MoreScreen 이 담는다(빈 탭바 금지·死메타 회피).

**근거(실측)**: iOS HIG·Material 모두 하단 탭 **3–5개**·내비 전용 권고
([HIG Tab bars](https://developer.apple.com/design/human-interface-guidelines/components/navigation-and-search/tab-bars/) ·
[Material Bottom navigation](https://m2.material.io/components/bottom-navigation)). 시안의 5-슬롯(내비 3 + FAB + 더보기)이
이 범위에 정확히 든다.

**왜 컨벤션인가**(새 컬럼/설정 아님): §3.2 데이터 주도·§3.19 스키마 회피·ADR 0114 선례(기존 메타 재사용). "최상위
SCREEN=주요 내비"는 직관적이고 그룹/하위는 자연히 더보기로 떨어진다. 순수 변환 `toAppTabs(tree, maxNavTabs)` 로
분리해 분기 대신 데이터 규칙으로 푼다(단위 테스트 가능). 실수요(탭 비-탭 명시 제어)가 모이면 별도 메타로 일반화.

### 2. 셸 구조 = IonTabs 전환 + 더보기는 라우팅 화면 (IonMenu 드로어 제거)

시안 §4-05 의 "더보기" 화면은 **하단 탭바가 보이고 더보기 탭이 활성**인 **풀 라우팅 화면**이다(슬라이드 드로어가
아니다 — 드로어라면 탭바 위로 덮인다). 따라서 더보기 = `MoreScreen`(라우팅된 셸 화면)으로 둔다. 이 결정은 두 가지를
동시에 해결한다: (1) 시안 충실(fidelity) (2) **IonTabs + IonMenu 공존 런타임 리스크 제거**(이전 설계의 1순위 리스크).

구조: `IonTabs > [ IonRouterOutlet(정적 Route) + IonTabBar slot="bottom"(동적 IonTabButton 배열) ]`. IonMenu 드로어는
쓰지 않는다(기존 `AppMenu` 는 `MoreScreen` 으로 용도 전환). **falsy 트랩 동일 적용**(ADR 0113·커밋 8126e64): outlet
직접 자식에 boolean false 금지 → 정적 `Route` + `(principal ? routes : []).map()`. 로그인/미인증은 단일 IonTabs 유지 +
탭바 CSS 숨김(outlet 리마운트 0). 런타임 동작(탭 전환·하이라이트·MoreScreen 라우팅이 안 죽는지)은 s1 preview
스파이크로 고정(app-shell-runtime-verify).

**근거(context7 `/ionic-team/ionic-docs` 실측)**: 라우터 모드 IonTabs = `IonRouterOutlet`(정적 `Route` 자식) +
`IonTabBar slot="bottom"`(IonTabButton `tab`/`href`). react-router v5(`^5.2.0`)가 Ionic React 공식 라우팅(앱 이미 사용).

### 3. 비주얼 전면 — 시안 픽셀 충실 + 토큰 매핑(색·radius·폰트 불변)

테마 엔진이 색·radius·폰트를 런타임 소유하므로 **불변**. 시안의 하드코딩 hex/radius/폰트 리터럴은 tokens.css
`var(--…)` 로 매핑하고(시각은 동일), 시안에 있으나 tokens.css 에 없는 모바일 팔레트(success·alert·violet·gradient
등)는 **additive 신규 토큰**으로 추가한다(웹 비파괴). 매핑 표·화면별 픽셀 스펙은 스펙 문서가 단일 출처.

- **블러 헤더**(시안 §4-02): 반투명 배경 + `backdrop-filter: saturate(180%) blur(20px)`. Ionic `IonHeader translucent` +
  `IonContent fullscreen`(context7 실측 — iOS 네이티브 블러). 하단 hairline 1px.
- **하단 탭바**(시안 §6): blur 배경·활성 탭 = 채운 아이콘 + 포인트 컬러(또렷한 대비·§7.3)·비활성 = 아웃라인 +
  중립 그레이·아이콘 press 모션(<300ms·인스타식 bounce/snap). 솔리드 진파랑 큰 채움 금지(§7.3).
- **카드**(시안 §4-02 요약/피드, §4-03 리스트): 풀폭·넉넉한 radius·층진 그림자(`--shadow-*`)·press 스케일(§7.5).
- **여백·타이포·모션**: 시안 간격 스케일(화면 패딩 20·카드 22·행 14~16) 그대로·타이포 위계(display 38/h1 34/title 22…)·
  모션 토큰(시안 표준 이징 `cubic-bezier(.32,.72,0,1)` = additive `--ease-ios`·fadeUp 700ms·sheetUp 500ms).

**모션 근거(실측)**: 모바일 마이크로 인터랙션 <300ms·물리감 이징·인스타 = tap bounce·fluid slide·gentle snap.
과한 모션 금지(§7.5 — `prefers-reduced-motion` 존중·기존 app.css 패턴 유지).

### 4. 모바일 컴포넌트 세트 (L1 export·additive·실사용분만)

도메인 중립 프리미티브를 `@metaframe/app` 가 export 하고 데모/L2 가 조립(L1 제공·L2 조립·정체성). **실제 재설계 데모
화면이 쓰는 것만**(YAGNI·死메타0). 시안 7화면에서 추출:

| 컴포넌트 | 시안 출처 | Ionic 프리미티브 |
|---------|----------|-----------------|
| `SummaryCard`(요약+스파클라인) | §4-02 요약 카드 | div + 토큰 |
| `StoryRow`(스토리 링) | §4-02 스토리 행 | 가로 스크롤 div |
| `FeedCard`(아바타+미디어+액션바+캡션) | §4-02 피드 카드 | `IonCard` |
| `ListSection`+`ListRow`(아이콘 타일·상태 pill·트레일링) | §4-03·§4-05 리스트 | `IonList`/`IonItem` |
| `FilterChips` | §4-03 칩 | `IonChip`/세그먼트 |
| `EmptyState`(원형 아이콘·제목·설명·CTA) | §4-06 | div + 토큰 |
| `SkeletonList`(시머) | §4-07 | `IonSkeletonText animated` |
| `PullToRefresh`(래퍼) | §4-03 | `IonRefresher`/`IonRefresherContent` |
| `BottomSheet`(래퍼·핸들·옵션 행) | §4-07 | `IonModal` breakpoints·`initialBreakpoint` |
| `Toast`(상단·체크·실행취소) | §4-07 | `IonToast` 또는 시안 결 |
| `Avatar`(그라데이션) | 다수 | div + `--gradient-avatar` |

전부 토큰만 참조(§7.1 단일 출처)·props 계약 additive(신규 export).

### 5. 로그인 재설계 (시안 §4-01 — 브랜드 임팩트·웹 톤 일관)

풀스크린 그라데이션 배경(`--gradient-brand`·radial glow 2)·블러 로고 타일(68×68·radius 22·내부 흰 다이아 45°)·
헤드라인(34/800)·Primary/Secondary CTA(56h·radius 16)·약관. 진입 모션 fadeUp 700ms `--ease-ios`(CTA 120ms 지연).
색은 테마 소유·웹 `login-form` brand 슬롯(ADR 0111) 톤과 일관. 실패 3요소(§7.6)·메시지 단일 출처 유지.

### 6. 데모 화면 재설계 (시안 02·03·04·05·06·07 — 쇼케이스·도메인 중립)

개발자 설명문 폐기 → 진짜 앱(시안 충실): **홈**(요약 카드 + 퀵액션 + 스토리 + 피드)·**탐색**(검색바 + 필터칩 +
풀투리프레시 + 섹션 리스트)·**상세**(히어로 + 시트 콘텐츠 + 하단 액션바)·**더보기**(프로필 + 표면 배지 + 메뉴 섹션 +
표면 전환 시연 도구). 빈 상태·스켈레톤·바텀시트·토스트는 상태 데모. 전부 도메인 중립 샘플(운영 리포트·피드 등 =
중립 데모 데이터). apps/demo-app 시드로 공급.

### 7. CORS·실행 안정화

포트 4002 확정(vite.config 이미 적용)·백엔드 CORS `APP_ORIGIN` 콤마 다중 오리진·credentials(이미 적용)·실기기 LAN
IP 안내·README 실행 절차 갱신. 신규 코드 최소(확인·문서).

## 대안 (기각)

- **더보기 = IonMenu 슬라이드 드로어**(이전 설계): 시안 §4-05 가 탭바 보이는 풀 화면이라 시안 위반. 또 IonTabs +
  IonMenu 공존이 런타임 라우팅을 죽일 리스크. 라우팅 `MoreScreen` 으로 둘 다 해소. **채택(드로어 기각)**.
- **드로어 단일 유지**(ADR 0113 v1): 한 손 조작·주요 화면 즉시 접근 약함. 모바일 1급 내비 = 하단 탭바(HIG/Material). 기각.
- **탭 구성 신규 메타 컬럼/설정**: 死메타 위험·스키마 변경. 컨벤션(최상위 SCREEN)으로 충분(§3.2). 기각.
- **색·radius 모바일 별도 토큰**: 테마 엔진 단일 출처 위반(§7.1)·drift. 기각 — 결(그림자·모션·여백)만 손대고 모바일
  팔레트는 tokens.css 에 additive.
- **중앙 FAB 를 항상 렌더**: 미설정 시 동작 없는 버튼 = 死메타. `primaryAction` 있을 때만 렌더로 회피. 기각.

## 결과

스키마 변경 0·새 메타 컬럼 0·색/radius/폰트 불변(모바일 팔레트는 additive 토큰). 계약 전부 additive(신규 export·
`maxNavTabs`/`primaryAction` 기본값·신규 토큰). 死메타0(탭바·MoreScreen·FAB·컴포넌트·로그인·표면 분리가 실제 런타임
적용). 시안 충실(fidelity) 최우선 — 재해석·장식 추가 금지. 구현 = 스펙 s1~s5. 시각 검증은 데모 앱 preview(:4002·
사용자·§5.2).
