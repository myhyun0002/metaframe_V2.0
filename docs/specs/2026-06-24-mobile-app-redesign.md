# 모바일 앱 전면 재설계 — 시안 SSOT × 메타 엔진 (표면 분리 v2 + 하단 탭바 + 비주얼)

> **구현 완료(2026-06-24·s1~s5·코드 게이트 green·라이브 死메타0 실측·시안 픽셀 시각 대조=사용자 §5.2).**
> **시각 유일 출처(SSOT) = `design_handoff_mobile_shell/`** — `README.md`(작업 지침) +
> `App Redesign.dc.html`(7화면 픽셀 마크업·인라인스타일). 시안이 항상 우선 — 재해석·변형·"개선" 금지(fidelity 최우선).
> 관련 결정: [ADR 0115](../decisions/0115-surface-separation-model-v2.md)(표면 분리 모델 v2),
> [ADR 0116](../decisions/0116-mobile-app-visual-redesign-and-tab-nav.md)(앱 비주얼 재설계 + 하단 탭바 내비).
> 선행: [ADR 0113](../decisions/0113-mobile-app-framework-ionic-react.md)·[ADR 0114](../decisions/0114-menu-meta-surface-dimension-via-category.md)·
> 스펙 [2026-06-23-mobile-app-framework](2026-06-23-mobile-app-framework.md).

## 1. 목적

모바일 앱 셸(`@metaframe/app`)은 엔진(라우팅·메타 구동·표면 필터·glob 레지스트리)은 작동하나, 그 위 **표면 분리·
내비·비주얼·콘텐츠**가 "진짜 모바일 앱" 수준이 아니다. **디자인 핸드오프 시안이 도착**해, 이 시안을 픽셀 SSOT 로
재구현한다 — 엔진은 그대로 두고 그 위 셸·콘텐츠를 "토스 정돈 + 인스타 생동" 수준으로.

실측된 현 문제(고친다):
1. **표면 분리가 실제로 안 됨** — 웹 어드민 메뉴(대시보드·계정/역할/메뉴/공통코드/엔티티/잡 관리)가 다 뜬다.
   원인: ADR 0114 필터가 `category IS NULL OR category = surface` 라, 표면 미지정 웹 메뉴(category=null)가 **모든**
   모바일 표면에 새어든다(menu-tree.ts:27 `menu.category !== null` 통과). → ADR 0115 가 해결. 시안 §4-05 "표면 배지"가
   이 계약의 시각 확인.
2. **화면이 개발자 설명문뿐** — 진짜 앱 콘텐츠(요약·리스트·카드) 0. → 시안 02·03·04 데모 화면 재구현.
3. **셸이 Ionic 기본 + 색만** — 헤더·탭바·카드·여백·타이포·모션이 토스/인스타 수준 아님. → 시안 비주얼 전면 재현.
4. **로그인 밋밋**(브랜드 임팩트 0)·CORS 로 로그인 막힘. → 시안 §4-01 로그인 재현·실행 안정화.

## 2. L1 적격성 (§0)

통과. 메타 주도 모바일 셸·표면 분리·탭바 내비·모바일 컴포넌트 세트는 어떤 도메인에도 매이지 않는다. **규율 불변**:
표면 코드·탭 구성·콘텐츠는 데이터(메뉴 메타·공통코드)이며 L2 가 시드한다. L1 은 *메커니즘*만 안다 — 디바이스 어휘·
도메인 색을 코드·이름·문서에 박지 않는다(§3.15·§8.1). 시안 샘플 콘텐츠(운영 리포트·피드·스토리)는 **도메인 중립 데모
데이터**로 이해한다(시안 README §0). 데모 화면은 쇼케이스.

## 3. 범위 (포함 / 제외)

### 포함
- **표면 분리 모델 v2**(ADR 0115): `null`=기본 표면(웹/데스크톱·device 쿼리 제외)·예약 토큰 `*`=전 표면·코드=전용.
  `buildMenuTree` 표면 필터 한 줄 수정 + `it` 스파이크로 3-버킷 실측.
- **하단 탭바 = 고정 5-슬롯 프레임 + 메타 구동**(ADR 0116): 시안 §6 의 `[내비][내비][중앙 FAB][내비][더보기]` 프레임을
  그대로. 내비 슬롯(≤`maxNavTabs`=3) = 표면 트리 최상위 SCREEN 메뉴. 더보기 = 라우팅 `MoreScreen`. 중앙 FAB =
  `config.primaryAction`(셸 액션·미설정 시 미렌더). `IonTabs` 전환(IonMenu 드로어 제거).
- **앱 셸 비주얼 전면(시안 픽셀 충실)**: 블러 헤더·하단 탭바·요약/피드 카드·스토리·리스트·상세 시트·빈 상태·스켈레톤·
  바텀시트·토스트. 색·radius·폰트=테마 엔진 불변(시안 hex/radius/폰트 → tokens.css `var(--…)` 매핑·모바일 팔레트는
  additive 토큰). 한글 카피 → messages.ts 키.
- **모바일 컴포넌트 세트**(L1 export·additive): 시안에서 추출한 도메인 중립 프리미티브(SummaryCard·StoryRow·FeedCard·
  ListSection/ListRow·FilterChips·EmptyState·SkeletonList·PullToRefresh·BottomSheet·Toast·Avatar). 데모/L2 가 조립.
  실사용분만(YAGNI·死메타0).
- **로그인 재설계**(시안 §4-01): 그라데이션 배경·블러 로고 타일·헤드라인·CTA 2개·진입 모션. 웹 로그인 톤 일관.
- **데모 화면 재설계**(시안 02·03·04·05·06·07): 홈(요약+피드)·탐색(리스트)·상세·더보기·빈 상태·상태 데모. 도메인 중립.
- **CORS·실행 안정화**: 포트 4002 확정(이미 적용)·CORS 다중 오리진(`APP_ORIGIN` 콤마·이미 적용)·실기기 LAN IP
  안내·README 실행 절차 갱신.

### 제외 (YAGNI §7.4)
- built-in 모바일 메타 템플릿(resourceUrl→코드 0 모바일 grid/list/form) — 여전히 다음 트랙(ADR 0113 §3 그대로).
- 푸시 알림·오프라인 캐시·바코드/카메라 등 네이티브 — L2 영역.
- 탭 구성을 별도 메타 컬럼/설정으로 빼는 것 — v2 는 컨벤션(최상위 SCREEN)으로 충분. 실수요(한 메뉴를 탭 비-탭으로
  명시 제어) 모이면 별도 `/design`.
- 시안에 없는 화면·장식 추가(시안 README §0 — fidelity). E2E 자동화(§5.2 보류 유지).
- 22MB `App Redesign (standalone).html`(이미지 base64) — gitignore(열지 않는다·`.dc.html` 이 마크업 출처).

## 4. 유지 (건드리지 않는다 — 실측 확인됨)

MetaApp 라우팅·ShellProvider 상태·표면 필터 골격·ScreenRegistry glob·동적 라우팅(메뉴 메타→화면). 특히 **MetaApp 의
falsy 라우팅 버그 픽스 보존**(커밋 8126e64): `IonRouterOutlet`(및 `IonTabs` 내부 outlet) 직접 자식에 boolean false 가
섞이면 내부 스택 매니저가 라우팅을 통째로 죽인다 → 정적 `Route` + `(principal ? routes : []).map()` 패턴 유지(미인증
때 falsy 자식을 만들지 않는다). 탭바 도입 후에도 이 함정을 피한다(§9 스파이크 게이트).

## 5. 표면 분리 모델 v2 (ADR 0115 — 핵심·공개 계약)

`menus.category` 1컬럼에 3-버킷 의미 부여(스키마 변경 0):

| category 값 | 의미 | no-device 쿼리(웹) | device=X 쿼리(모바일) |
|------------|------|-------------------|----------------------|
| `null` | 기본 표면(웹/데스크톱). 표면 미지정 메뉴의 자연스러운 집 | 포함(현행·불변) | **제외** |
| `*` (예약 토큰) | 전 표면 공용(홈·프로필·설정 등) | 포함 | 포함 |
| `<surface-code>` | 그 표면 전용 | 포함 | category=X 일 때만 포함 |

필터 변경(menu-tree.ts:27 — 한 줄): `surface === undefined`(웹) → 필터 없음(웹 **완전 비파괴**). `surface = X`(모바일)
→ `category === ALL_SURFACES || category === X` 만 통과(`null`·타 표면 제외 → 웹 메뉴 누수 0). `ALL_SURFACES = '*'` =
L1 상수(도메인색 0·예약 와일드카드·실제 표면 코드는 절대 `*` 불가). seedScreen MenuSpec `category: '*'` 로 공용 지정.

**ADR 0114 의 device 필터 의미를 supersede**(null=전 표면 → null=기본 표면[웹]·`*`=전 표면). 웹 경로 불변이므로
전체로는 additive·비파괴지만, device= 의미가 바뀌므로 ADR + L2 통보(§8). device= 는 0114 에서 막 도입(L2 미소비)이라
영향 최소. 시안 §4-05 표면 배지 = 이 필터가 실동작해야 참이 되는 시각 계약(死메타0).

## 6. 하단 탭바 내비 모델 (ADR 0116 — 시안 §6 고정 프레임 × 메타)

시안 §6 탭바 = **고정 5-슬롯 프레임**(높이 84·blur 배경·홈 인디케이터·중앙 FAB): `[내비][내비][중앙 FAB][내비][더보기]`.
프레임·비주얼은 시안 그대로, 슬롯 내용만 메타로 분배:

- **내비 슬롯(최대 `maxNavTabs`=3·설정) = 표면 트리 최상위 SCREEN 메뉴**(menuType=SCREEN·parentId=null), rank 순.
  라벨·아이콘·경로 = `menus.label`·`menus.icon`·`menus.path`(기존 메타 재사용·새 컬럼 0). 데모 = 홈·탐색·알림 3개.
- **더보기 슬롯(마지막·고정) = 라우팅 `MoreScreen`**(셸 화면·드로어 아님). 4번째 이후 최상위 SCREEN·모든 그룹(MENU)·
  하위가 이 화면 리스트로(시안 §4-05 메뉴 섹션). + 프로필·표면 배지·로그아웃·표면 전환 시연 도구.
- **중앙 FAB('추가') = 셸 액션**(`config.primaryAction`). 있으면 렌더 + 탭 시 바텀시트/핸들러. 미설정 시 미렌더(死메타
  회피). 데모가 주입해 시안 5-슬롯 프레임을 띄운다. 탭바는 내비 전용(HIG)·액션은 FAB 로 분리.
- 내비 자격 0 → 내비 슬롯 없이 더보기(+FAB)만(빈 탭바 금지·전체 트리는 MoreScreen).

순수 변환 `toAppTabs(tree, maxNavTabs)` → `{ navTabs: AppRoute[(≤3)], overflow: AppNavEntry[], moreRoute }`. 분배 규약
(메뉴 0~N개 → 내비/더보기)은 단위 테스트 + s1 it 스파이크로 고정(추측 금지). 왜 새 컬럼/설정이 아니라 컨벤션인가:
§3.2 데이터 주도·§3.19 스키마 회피·ADR 0114 선례. "최상위=주요 내비"는 직관적이고 그룹/하위는 자연히 더보기로 떨어진다.

## 7. 화면별 Ionic 매핑 (시안 → Ionic 프리미티브 · context7 실측)

| 시안 화면 | 핵심 컴포넌트 | Ionic 프리미티브(`/ionic-team/ionic-docs` 실측) |
|----------|-------------|----------------------------------------------|
| 01 로그인 | 그라데이션 배경·블러 로고·CTA·fadeUp | `IonPage`(탭바 CSS 숨김)·div 그라데이션·`IonButton`·`@keyframes fadeUp` |
| 02 홈 | 블러 헤더·요약 카드·퀵액션·스토리·피드 | `IonHeader translucent` + `IonContent fullscreen`·`IonCard`·가로 스크롤 div |
| 03 탐색 | 검색바·필터칩·풀투리프레시·섹션 리스트 | `IonRefresher slot="fixed"` + `IonRefresherContent`(`onIonRefresh`/`complete()`)·`IonList`/`IonItem` |
| 04 상세 | 히어로·시트 콘텐츠·하단 액션바 | `IonPage`·히어로 div·시트 div(radius top)·고정 하단 바 |
| 05 더보기 | 프로필·표면 배지·메뉴 섹션·로그아웃 | 라우팅 `MoreScreen`(탭바 보임)·`IonList`/`IonItem` |
| 06 빈 상태 | 원형 아이콘·제목·설명·CTA | `EmptyState`(div + 토큰) — 3상태의 비어있음(§7.5) |
| 07 스켈레톤 | 시머 플레이스홀더 | `IonSkeletonText animated`(+`--skeleton-text-background`) |
| 07 바텀시트 | 핸들·옵션 행·파괴 액션 | `IonModal initialBreakpoint` `breakpoints={[0,…]}`·sheetUp 500ms |
| 07 토스트 | 상단·체크·실행취소 | `IonToast`(또는 시안 결 div)·메시지 단일 출처 |

블러: `IonHeader translucent` 는 iOS 모드에서 `backdrop-filter` 로 시안의 `saturate(180%) blur(20px)` 를 재현(context7
실측 — content `fullscreen` 필요). 탭바·오버레이 버튼 블러도 동형 CSS.

## 8. 토큰 매핑 (시안 §7 → tokens.css · 색/radius/폰트 불변·모바일 팔레트 additive)

시안 hex/radius/폰트는 **기본값일 뿐**, 컴포넌트는 `var(--…)` 만 참조(테마 엔진 런타임 소유·§7.1). 기존 토큰 재사용 +
시안에 있으나 tokens.css 에 없는 모바일 팔레트는 **additive 신규 토큰**(웹 비파괴·HSL 채널 기본값):

**재사용(기존 토큰):**

| 시안 값 | tokens.css 토큰 |
|--------|----------------|
| accent #2F6BFF(포인트) | `--primary` |
| ink #17171C | `--foreground` · ink-3 #8B8D98 / ink-4 #A7AAB2 → `--muted-foreground` |
| surface #FFFFFF | `--card` / `--background` · sunken #F2F4F6 → `--muted` / `--background-deep` |
| line #ECEEF1 | `--border` |
| danger #FF3B30(삭제) | `--destructive` |
| shadow card/float/sheet | `--shadow-sm`/`--shadow-md`/`--shadow-lg`/`--shadow-xl` |
| radius card24/panel20/button14~16 | `--radius-*` 파생(`--mf-radius` 모바일 한 단계 넉넉) |
| 폰트 Pretendard | `--font-sans` |

**additive(신규 모바일 팔레트 토큰 · 기본값):**

| 시안 값 | 신규 토큰 | 기본값(HSL 채널) | 용도 |
|--------|----------|-----------------|------|
| up/positive #00A857 · weak #E7FAF0 | `--success` · `--success-weak` | `152 100% 33%` · `150 60% 94%` | ▲배지·진행중 pill·체크 |
| alert/coral #FF6B57 · weak #FFF0ED | `--alert` · `--alert-weak` | `9 100% 67%` · `9 100% 96%` | 알림 닷·로그아웃·마감 |
| violet #7B2DF5 · weak #F3EEFF | `--violet` · `--violet-weak` | `265 91% 57%` · `258 100% 96%` | 온보딩 타일·그라데이션 |
| accent-weak #EAF1FF · line #D6E4FF | `--primary-weak` · `--primary-line` | `218 100% 96%` · `218 100% 92%` | 타일 채움·칩·스파클라인 |
| brand-grad / story-ring / hero / avatar | `--gradient-brand`·`--gradient-story`·`--gradient-hero`·`--gradient-avatar` | 시안 linear-gradient | 로그인·스토리·히어로·아바타 |
| 표준 이징 cubic-bezier(.32,.72,0,1) | `--ease-ios` | 시안 값 | 로그인 fadeUp·sheetUp·앱 모션 |

신규 토큰은 tokens.css `:root`(+ `.dark` 필요분)에 한 곳 정의(§3.5·§7.1). 모션 토큰은 색/radius/폰트가 아니라 테마
엔진 불변 대상 밖(additive 자유). 기존 `--ease-soft`/`--shadow-*`/`--duration-*`(ADR 0111·0112)는 그대로 재사용.

## 9. 메타 / 계약 (공개 API §8.3 — 변경 요약)

| 표면 | 변경 | 호환 |
|------|------|------|
| `menus.category` 의미 / `buildMenuTree` 필터 / `GET /menus?device=` | null=기본(웹)·`*`=전 표면·코드=전용. device 필터가 null 제외·`*` 포함 | 웹(no device) **불변**. device= 의미 재정의(0114 supersede). ADR 0115 + L2 통보 |
| `seedScreen` MenuSpec `category` | `'*'`(전 표면 공용) 값 사용 가능(이미 string 필드) | additive(미지정=null=웹) |
| `@metaframe/app` exports | `AppTabBar`·`MoreScreen`·모바일 컴포넌트 세트·`toAppTabs` | additive(신규 export) |
| `ShellConfig` | `maxNavTabs?`(기본 3)·`primaryAction?`(라벨·아이콘·핸들러) | additive(기본값·옵션) |
| tokens.css | 모바일 팔레트 토큰(`--success`·`--alert`·`--violet`·`--primary-weak`·`--gradient-*`·`--ease-ios`) | additive(신규 토큰·웹 미참조) |

**호환 불가 변경 절차(§8.3)** — device 필터 의미 재정의 1건:
1. **왜**: 웹 어드민 메뉴(null)가 모든 모바일 표면에 새어든다(표면 분리 실패). 3-버킷으로 분리해야 진짜 모바일 앱.
2. **영향 범위**: `GET /menus?device=X` 응답에서 null 메뉴 제외·`*` 포함. 웹(no device)은 완전 불변. device= 는
   0114 에서 막 추가된 신규 표면이라 L2 미소비 상태.
3. **L2 이전 방법(마이그레이션 가이드)**: 웹 전용 메뉴(현행 null)는 **조치 불요**(모바일에 자동 미노출=원하던 동작).
   모바일에 띄울 공용 메뉴는 `category='*'`, 표면 전용은 표면 코드로 시드. 즉 "모바일에 보일 것만 명시 태깅".
4. **통보 계획**: L2 작업 채널 1회 통보(인증·디자인·모바일 묶음과 합류 가능) — 발송은 사용자 지시 후.

나머지는 전부 additive(기본값 유지 + 옵션·§8.4).

## 10. 모듈/구조 (헥사고날·경계 정합)

프론트 패키지지만 셸 내부도 경계로 가른다(ADR 0113 §5 그대로):
- **순수 변환(nav/)**: 메뉴 트리 → `toAppRoutes`(라우트)·`toAppNav`(트리)·`toAppTabs(tree, maxNavTabs)`(내비/오버플로
  분배). 분기 대신 데이터 규칙·단위 테스트.
- **셸 컴포넌트(shell/)**: `MetaApp`(IonTabs>[IonRouterOutlet + IonTabBar])·`AppTabBar`(슬롯 동적 배열 + 중앙 FAB +
  더보기)·`MoreScreen`(프로필·표면 배지·오버플로 메뉴·로그아웃·표면 도구 — 기존 `AppMenu` 용도 전환)·`LoginScreen`·
  `ScreenHost`. IonMenu 드로어 제거.
- **컴포넌트 세트(components/)**: 신규 폴더. 도메인 중립 프리미티브(L1 export·§4 표). 화면이 토큰만 참조(§7.1).
- **백엔드**: 표면 필터 변경은 platform 도메인 순수 함수(`buildMenuTree`) 한 곳. 헥사고날 불변.

포트(SurfaceResolver·ScreenLoader·MetaClient·AuthClient)·기본 어댑터·재정의 지점(§8.2·§8.4) 그대로. 탭 구성·FAB 도
L2 가 `maxNavTabs`·`primaryAction` 설정·메뉴 메타로 재정의(분기 0).

## 11. 실측 / 스파이크 (추측 금지 — design-verify-spike)

정적으로 실측 완료(이 설계에 고정):
- **표면 누수 지점**: `menu-tree.ts:27` `menu.category !== null` 이 null 웹 메뉴를 전 표면 통과(코드 직독 확정).
- **IonTabs 구조**(context7 `/ionic-team/ionic-docs`): `IonTabs`=`IonRouterOutlet`(정적 `Route` 자식) +
  `IonTabBar slot="bottom"`(동적 `IonTabButton tab/href` 배열). react-router v5 가 Ionic React 공식 라우팅(앱 이미 사용).
  → falsy 트랩 동일 적용(정적 Route + `(principal?routes:[])`). **IonMenu 미사용**(더보기=라우팅 MoreScreen)이라
  0114-세션의 IonTabs+IonMenu 공존 리스크는 소거됨.
- **블러/시트/리프레시/스켈레톤 프리미티브**(context7 실측·§7 표): `IonHeader translucent`+`IonContent fullscreen`·
  `IonModal initialBreakpoint`+`breakpoints`·`IonRefresher`+`onIonRefresh`+`complete()`·`IonSkeletonText animated`.
- **탭 수 3–5·내비 전용**(HIG·Material 실측): 최대 5·액션 금지. 시안 5-슬롯(내비 3 + FAB + 더보기)이 범위 내.
- **포트·CORS**: demo-app 포트 4002(vite.config)·백엔드 CORS `APP_ORIGIN` 콤마 다중 오리진·credentials(이미 적용).

런타임 전용 사실 = **s1 게이트 스파이크(앱 preview :4002 실측·app-shell-runtime-verify)**:
- IonTabs 전환이 라우팅을 안 죽이나(falsy 트랩 회피 확인)·탭 하이라이트가 동적 href 로 맞나·더보기(MoreScreen)
  라우팅·로그인 탭바 숨김이 실동작하나. build green ≠ runtime 이므로 preview 필수(web-gate-blindspot·app-shell-runtime-verify).
- 메뉴 0~N개 → 내비/더보기 분배 규약(`maxNavTabs` cap·overflow)을 it/단위 + preview 로 실측 후 고정.
- 표면 분리는 백엔드 `it`(s1)로 고정: device=X → `*`+X 만, null·타 표면 제외; no-device → 전체(웹 파리티).

## 12. 데이터 (데모)

- 백엔드: 신규 테이블/컬럼 0(표면 필터 로직만 변경·synchronize 무관).
- 데모 시드 재구성(중립): 모바일 표면 전용 화면 = 홈/탐색/알림(표면 코드·내비 탭 실증) + 공용 = `category='*'`. 웹
  어드민 메뉴는 null 유지(이제 모바일 미노출). 데모 화면 = 시안 02~07 재현(요약·피드·리스트·상세·빈/스켈레톤/시트/토스트).
  `primaryAction` 주입으로 중앙 FAB 렌더.

## 13. 성공 기준 (테스트 · 死메타 0)

- 백엔드 `it`: `GET /menus?device=X` 가 `*`+X 만(null·타 표면 제외)·no-device 전체(웹 파리티 회귀 0).
- 셸 단위(vitest): `toAppTabs` 가 최상위 SCREEN 을 `maxNavTabs` cap·overflow 를 더보기로·빈 자격 시 내비 0 으로 올바로 가른다.
- **死메타 0**: 표면 분리가 *실제로* 웹 메뉴를 거르고(탭/더보기에 웹 어드민 0)·내비 탭이 *실제* 최상위 화면으로 뜨고·
  더보기가 *실제* MoreScreen 으로 라우팅되고·중앙 FAB 가 *실제* 액션을 열고·로그인 그라데이션/컴포넌트가 *실제*
  화면에 보인다(설정 칸만·적용 0 금지). 시안에 있는 상태(빈/스켈레톤/시트/토스트)가 실제 동작.
- 시각 검증(§5.2·사용자): 데모 앱 preview(:4002)에서 시안 7화면과 대조 — 탭바·더보기(웹 메뉴 0)·카드·로그인·표면
  배지·바텀시트·토스트가 시안 픽셀과 일치하나(fidelity).
- 게이트: app typecheck·demo `vite build`·백엔드 build/test/test:it/depcruise/dist/demo:check green.

## 14. 슬라이스 분할 (시안 README §9 차용 · 가시 임팩트 먼저 · slice-coarse-grained)

- **s1 — 셸 비주얼 + 하단 탭바 + 로그인**(가시 임팩트 먼저): IonTabs 전환(`AppTabBar` 5-슬롯·더보기=MoreScreen 라우팅·
  중앙 FAB=primaryAction·로그인 탭바 숨김·falsy 트랩 회피)·블러 헤더/탭바 골격·로그인 그라데이션(시안 §4-01)·모바일
  팔레트 토큰 additive(§8)·**앱 preview 런타임 스파이크**(탭/MoreScreen/라우팅). 끝: 시안 결의 탭바·블러 헤더·로그인이 뜬다.
- **s2 — 표면 분리 v2**: `buildMenuTree` 필터 v2(null 제외·`*` 포함)+백엔드 `it`·`ALL_SURFACES` 상수·`toAppTabs` 순수
  변환+단위·데모 시드 표면 재구성(웹 메뉴 모바일 미노출·내비 3·더보기 오버플로). 끝: 웹 어드민이 모바일에서 사라지고
  시안 §4-05 표면 배지가 참이 된다(모바일 메뉴만).
- **s3 — 데모 화면(홈/탐색/상세)**: 시안 02 홈(요약 카드+퀵액션+스토리+피드)·03 탐색(검색바+필터칩+섹션 리스트)·04
  상세(히어로+시트+하단 액션바). 도메인 중립 데모 데이터.
- **s4 — 컴포넌트 세트**: 시안에서 추출한 L1 프리미티브(SummaryCard·StoryRow·FeedCard·ListSection/ListRow·FilterChips·
  EmptyState·SkeletonList·PullToRefresh·BottomSheet·Toast·Avatar·§4 표)·빈 상태(§4-06)·스켈레톤/풀투리프레시/바텀시트/
  토스트(§4-07)를 Ionic 프리미티브로 재현(§7 표). 데모가 조립.
- **s5 — CORS·실행 안정화**: 포트 4002 확정·CORS 다중 오리진·실기기 LAN IP·README 실행 절차 갱신·시각 검증(사용자).

각 슬라이스는 완료 게이트(build·test·test:it·depcruise·dist·demo:check + 앱 typecheck/vite build)로 판정. 시안에 닿는
슬라이스는 데모 preview(:4002)에서 시안과 픽셀 대조(§5.2·사용자).

## 15. 리스크 · 미결정

- **IonTabs 런타임(falsy 트랩)**: 정적은 통과(context7). 런타임에서 라우팅이 죽거나 탭 하이라이트가 어긋날 수 있음 →
  s1 preview 스파이크로 고정(추측 0). IonMenu 제거로 이전의 공존 리스크는 소거됨.
- **메뉴→탭 분배 규약**: 최상위 SCREEN 수가 0·1·>3 일 때 5-슬롯 프레임이 어떻게 채워지나(빈 슬롯·overflow) — 단위 +
  it + preview 로 실측 후 고정(시안은 정확히 3 내비 케이스).
- **중앙 FAB 액션 의미**: L1 은 `primaryAction` 메커니즘만(미설정=미렌더로 死메타 회피). 데모가 중립 바텀시트로 시연.
  도메인 "추가" 의미는 L2 가 주입.
- **세션 쿠키 cross-origin 실기기**: ADR 0113 그대로(환경 없음·토큰 AuthStrategy 폴백 가용). 이 트랙 범위 밖.
- **화면 검증 한계(§5.2)**: 비주얼·실기기는 데모 앱에서 사용자 확인. L1 repo 에 실기기 없음.

## 16. 다음 단계

합의(또는 자율 진행)된 설계대로 `/next` s1 부터(가시 임팩트). 표면 필터 의미 재정의(ADR 0115)는 공개 계약 변경이라
구현 시 L2 통보 메모 초안을 남긴다(발송은 사용자 지시 후·기존 인증·디자인 묶음과 합류). 시안에 닿는 모든 구현은
`design_handoff_mobile_shell/` 시안과 픽셀 대조 — 재해석·장식 추가 금지(fidelity 최우선).
