# 모바일 앱 전면 재설계 — 표면 분리 v2 + 탭바 내비 + 비주얼 ("토스 정돈 + 인스타 생동")

> 설계(코드 0). 관련 결정: [ADR 0115](../decisions/0115-surface-separation-model-v2.md)(표면 분리 모델 v2),
> [ADR 0116](../decisions/0116-mobile-app-visual-redesign-and-tab-nav.md)(앱 비주얼 재설계 + 하단 탭바 내비).
> 선행: [ADR 0113](../decisions/0113-mobile-app-framework-ionic-react.md)·[ADR 0114](../decisions/0114-menu-meta-surface-dimension-via-category.md)·
> 스펙 [2026-06-23-mobile-app-framework](2026-06-23-mobile-app-framework.md).

## 1. 목적

모바일 앱 셸(`@metaframe/app`)은 엔진(라우팅·메타 구동·표면 필터·glob 레지스트리)은 작동하나, 그 위 **표면 분리·
내비·비주얼·콘텐츠**가 "진짜 모바일 앱" 수준이 아니다. 엔진은 그대로 두고 그 위를 인스타/토스 수준으로 끌어올린다.

실측된 현 문제(고친다):
1. **표면 분리가 실제로 안 됨** — 드로어에 웹 어드민 메뉴(대시보드·계정/역할/메뉴/공통코드/엔티티/잡 관리)가 다 뜬다.
   원인: ADR 0114 의 필터가 `category IS NULL OR category = surface` 라, 표면이 안 지정된 웹 메뉴(category=null)가
   **모든** 모바일 표면에 새어든다(menu-tree.ts:27 `menu.category !== null` 통과). → ADR 0115 가 해결.
2. **화면이 개발자 설명문뿐** — 진짜 앱 콘텐츠(요약·리스트·카드) 0. → 데모 화면 재설계.
3. **셸이 Ionic 기본 + 색만** — 헤더·하단 탭바·카드·여백·타이포·모션이 토스/인스타 수준 아님. → 비주얼 전면.
4. **로그인 밋밋**(브랜드 임팩트 0)·CORS 로 로그인 막힘. → 로그인 재설계·실행 안정화.

## 2. L1 적격성 (§0)

통과. 메타 주도 모바일 셸·표면 분리·탭바 내비·모바일 컴포넌트 세트는 어떤 도메인에도 매이지 않는다. **규율 불변**:
표면 코드·탭 구성·콘텐츠는 데이터(메뉴 메타·공통코드)이며 L2 가 시드한다. L1 은 *메커니즘*만 안다 — 디바이스 어휘·
도메인 색을 코드·이름·문서에 박지 않는다(§3.15·§8.1). 데모 화면은 도메인 중립 샘플(쇼케이스).

## 3. 범위 (포함 / 제외)

### 포함
- **표면 분리 모델 v2**(ADR 0115): `null`=기본 표면(웹/데스크톱·device 쿼리 제외)·예약 토큰 `*`=전 표면·코드=전용.
  `buildMenuTree` 표면 필터 한 줄 수정 + `it` 스파이크로 3-버킷 실측.
- **하단 탭바 내비**(ADR 0116): 표면 트리의 최상위 SCREEN 메뉴가 하단 탭(≤5·메타 컨벤션·zero-schema). 초과·그룹은
  "더보기" 탭 → 드로어. 탭바는 내비 전용(HIG·액션 금지). `IonTabs` 전환.
- **앱 셸 비주얼 전면**: 헤더(블러)·하단 탭바(블러·활성 인디케이터·아이콘 모션)·드로어(아바타·섹션 정돈)·카드(층
  그림자·press 스케일)·여백 스케일·타이포 위계·모션(<300ms·인스타식 bounce/snap). 색·radius·폰트=테마 엔진 불변.
- **모바일 컴포넌트 세트**(L1 export·additive): 도메인 중립 프리미티브(ListCard·SummaryStat·SectionHeader·EmptyState·
  SkeletonList·PullToRefresh 래퍼·BottomSheet 래퍼·Avatar). 데모/L2 가 조립. 실사용분만(YAGNI·死메타0).
- **로그인 재설계**: 브랜드 임팩트(그라데이션 배경·로고/이니셜 마크·부드러운 진입)·웹 로그인 톤 일관.
- **데모 화면 재설계**: 개발자 설명문 폐기 → 요약 대시보드·피드·리스트(도메인 중립). 모바일 셸의 쇼케이스. 표면
  전환 시연 도구는 "더보기/설정"으로 이동(홈은 깔끔한 대시보드).
- **CORS·실행 안정화**: 포트 4002 확정(이미 적용)·CORS 다중 오리진(`APP_ORIGIN` 콤마·이미 적용)·실기기 LAN IP
  안내·README 실행 절차 갱신.

### 제외 (YAGNI §7.4)
- built-in 모바일 메타 템플릿(resourceUrl→코드 0 모바일 grid/list/form) — 여전히 다음 트랙(ADR 0113 §3 그대로).
- 푸시 알림·오프라인 캐시·바코드/카메라 등 네이티브 — L2 영역.
- 탭 구성을 별도 메타 컬럼/설정으로 빼는 것 — v2 는 컨벤션(최상위 SCREEN)으로 충분. 실수요(한 메뉴를 탭 비-탭으로
  명시 제어) 모이면 별도 `/design`.
- E2E 자동화(§5.2 보류 유지).

## 4. 유지 (건드리지 않는다 — 실측 확인됨)

MetaApp 라우팅·ShellProvider 상태·표면 필터 골격·ScreenRegistry glob·동적 라우팅(메뉴 메타→화면). 특히 **MetaApp 의
falsy 라우팅 버그 픽스 보존**: `IonRouterOutlet`(및 `IonTabs` 내부 outlet) 직접 자식에 boolean false 가 섞이면 내부
스택 매니저가 라우팅을 통째로 죽인다 → 정적 `Route` + `(principal ? routes : []).map()` 패턴 유지(미인증 때 falsy
자식을 만들지 않는다). 탭바 도입 후에도 이 함정을 피한다(§9 스파이크 게이트).

## 5. 표면 분리 모델 v2 (ADR 0115 — 핵심·공개 계약)

`menus.category` 1컬럼에 3-버킷 의미 부여(스키마 변경 0):

| category 값 | 의미 | no-device 쿼리(웹) | device=X 쿼리(모바일) |
|------------|------|-------------------|----------------------|
| `null` | 기본 표면(웹/데스크톱). 표면 미지정 메뉴의 자연스러운 집 | 포함(현행·불변) | **제외** |
| `*` (예약 토큰) | 전 표면 공용(홈·프로필·설정 등) | 포함 | 포함 |
| `<surface-code>` | 그 표면 전용 | 포함 | category=X 일 때만 포함 |

필터 변경(menu-tree.ts:27 — 한 줄):
- `surface === undefined`(웹): 필터 없음 → 전체(웹 **완전 비파괴**).
- `surface = X`(모바일): `category === ALL_SURFACES || category === X` 만 통과. (`null`·타 표면 제외 → 웹 메뉴 누수 0.)

`ALL_SURFACES = '*'`: L1 상수(도메인색 0·neutral 와일드카드). 공통코드 표면 그룹 코드값과 별개(예약). 실제 표면
코드는 절대 `*` 가 될 수 없음(규약). seedScreen MenuSpec `category: '*'` 로 공용 메뉴 지정.

**ADR 0114 의 device 필터 의미를 supersede**(null=전 표면 → null=기본 표면[웹]·`*`=전 표면). 웹 경로 불변이므로
전체로는 additive·비파괴지만, device= 의미가 바뀌므로 ADR + L2 통보(§8). device= 는 0114 에서 막 도입된 신규
표면(L2 미소비)이라 영향 최소.

## 6. 하단 탭바 내비 모델 (ADR 0116)

**메타 컨벤션(zero-schema·데이터 주도·死메타0)**:
- **탭 = 현재 표면 트리의 최상위 SCREEN 메뉴**(menuType=SCREEN·parentId=null), rank 순, **최대 `maxTabs`**(설정·
  기본 5·HIG/Material 3–5 근거). 탭 라벨·아이콘·경로 = `menus.label`·`menus.icon`·`menus.path`(기존 메타 재사용).
- 최상위 SCREEN 이 maxTabs 초과거나 그룹(MENU)이 존재하면 마지막에 **"더보기" 탭**(드로어 열기·전체 트리 제공).
- 탭 자격 화면이 0 이면(전부 그룹 안) 탭바 숨김 + 드로어 단일(빈 탭바 금지·死메타 회피).
- 탭바는 **내비 전용**(HIG — 액션 버튼 금지). 미인증/로그인은 탭바 CSS 숨김(단일 IonTabs 유지·outlet 리마운트 0).

왜 새 컬럼/설정이 아니라 컨벤션인가: §3.2 데이터 주도·§3.19 스키마 회피·ADR 0114 선례(기존 메타 재사용). "최상위=
주요 내비"는 직관적이고, 그룹/하위는 자연히 드로어로 떨어진다.

## 7. 모듈/구조 (헥사고날·경계 정합)

프론트 패키지지만 셸 내부도 경계로 가른다(ADR 0113 §5 그대로):
- **순수 변환(nav/)**: 메뉴 트리 → `{ tabs: AppRoute[], routes: AppRoute[], nav: AppNavEntry[] }`. 탭 선별(최상위
  SCREEN·cap·더보기 플래그)은 순수 함수 `toAppTabs(tree, maxTabs)` 로 분리(단위 테스트). 분기 대신 데이터 규칙.
- **셸 컴포넌트(shell/)**: `MetaApp`(IonSplitPane>IonMenu + IonTabs>[IonRouterOutlet + IonTabBar])·`AppTabBar`(탭
  버튼 동적 배열·더보기=드로어 토글)·`AppMenu`(드로어 정돈·아바타·섹션)·`LoginScreen`(브랜드)·`ScreenHost`.
- **컴포넌트 세트(components/)**: 신규 폴더. 도메인 중립 프리미티브(L1 export). 화면 코드가 토큰만 참조(§7.1).
- **백엔드**: 표면 필터 변경은 platform 도메인 순수 함수(`buildMenuTree`) 한 곳. 헥사고날 불변.

포트(SurfaceResolver·ScreenLoader·MetaClient·AuthClient)·기본 어댑터·재정의 지점(§8.2·§8.4)은 그대로. 탭 구성도
L2 가 `maxTabs` 설정·메뉴 메타로 재정의(분기 0).

## 8. 메타 / 계약 (공개 API §8.3 — 변경 요약)

| 표면 | 변경 | 호환 |
|------|------|------|
| `menus.category` 의미 / `buildMenuTree` 필터 / `GET /menus?device=` | null=기본(웹)·`*`=전 표면·코드=전용. device 필터가 null 제외·`*` 포함 | 웹(no device) **불변**. device= 의미 재정의(0114 supersede). ADR 0115 + L2 통보 |
| `seedScreen` MenuSpec `category` | `'*'`(전 표면 공용) 값 사용 가능(이미 string 필드) | additive(미지정=null=웹) |
| `@metaframe/app` exports | `AppTabBar`·모바일 컴포넌트 세트·`toAppTabs`·`maxTabs` 설정 추가 | additive(신규 export·신규 설정 기본값) |
| `ShellConfig` | `maxTabs?`(기본 5) 추가 | additive |

**호환 불가 변경 절차(§8.3)** — device 필터 의미 재정의 1건:
1. **왜**: 웹 어드민 메뉴(null)가 모든 모바일 표면에 새어든다(표면 분리 실패). 3-버킷으로 분리해야 진짜 모바일 앱.
2. **영향 범위**: `GET /menus?device=X` 응답에서 null 메뉴 제외·`*` 포함. 웹(no device)은 완전 불변. device= 는
   0114 에서 막 추가된 신규 표면이라 L2 미소비 상태.
3. **L2 이전 방법(마이그레이션 가이드)**: 웹 전용 메뉴(현행 null)는 **조치 불요**(모바일에 자동 미노출=원하던 동작).
   모바일에 띄울 공용 메뉴는 `category='*'`, 표면 전용은 표면 코드로 시드. 즉 "모바일에 보일 것만 명시 태깅".
4. **통보 계획**: L2 작업 채널 1회 통보(인증·디자인·모바일 묶음과 합류 가능) — 발송은 사용자 지시 후.

나머지는 전부 additive(기본값 유지 + 옵션·§8.4).

## 9. 실측 / 스파이크 (추측 금지 — design-verify-spike)

정적으로 실측 완료(이 설계에 고정):
- **표면 누수 지점**: `menu-tree.ts:27` `menu.category !== null` 이 null 웹 메뉴를 전 표면 통과(코드 직독 확정).
- **IonTabs 구조**(context7 `/ionic-team/ionic-framework`): `IonTabs`=`IonRouterOutlet`(정적 `Route` 자식) +
  `IonTabBar slot="bottom"`(동적 `IonTabButton tab/href/icon/label` 배열). 탭바·사이드 메뉴 공존 가능(IonMenu
  contentId=outlet id). → falsy 트랩 동일 적용(정적 Route + `(principal?routes:[])`).
- **탭 수 3–5·내비 전용**(HIG·Material 실측): 최대 5·액션 금지·초과는 드로어. 모션 <300ms·ease-in-out/물리감,
  인스타=tap bounce·fluid slide·gentle snap(websearch 실측 — ADR 0116 근거).
- **포트·CORS**: demo-app 포트 4002(vite.config)·백엔드 CORS `APP_ORIGIN` 콤마 다중 오리진·credentials(이미 적용).

런타임 전용 사실 = **s1 게이트 스파이크(앱 preview :4002 실측·app-shell-runtime-verify)**:
- IonTabs + IonMenu 공존이 라우팅을 안 죽이나(falsy 트랩 회피 확인)·탭 하이라이트가 동적 href 로 맞나·"더보기"
  탭의 드로어 열기(`menuController.open()` 또는 IonMenuToggle)가 실동작하나. build green ≠ runtime 이므로 preview 필수.
- 표면 분리는 백엔드 `it`(s1)로 고정: device=X → `*`+X 만, null·타 표면 제외; no-device → 전체(웹 파리티).

## 10. 데이터 (데모)

- 백엔드: 신규 테이블/컬럼 0(표면 필터 로직만 변경·synchronize 무관).
- 데모 시드 재구성(중립): 모바일 공용 홈/설정 = `category='*'`, 표면 전용 = 표면 코드. 웹 어드민 메뉴는 null 유지
  (이제 모바일 미노출). 데모 화면 = 대시보드(요약)·피드(카드 리스트)·리스트·더보기(표면 전환 도구). 탭 = 최상위
  SCREEN 3–5개로 시드해 탭바 실증.

## 11. 성공 기준 (테스트 · 死메타 0)

- 백엔드 `it`: `GET /menus?device=X` 가 `*`+X 만(null·타 표면 제외)·no-device 전체(웹 파리티 회귀 0).
- 셸 단위(vitest): `toAppTabs` 가 최상위 SCREEN 을 cap·더보기 플래그·빈 자격 시 탭 0 으로 올바로 가른다.
- **死메타 0**: 표면 분리가 *실제로* 웹 메뉴를 거르고(드로어/탭에 웹 어드민 0)·탭바가 *실제* 최상위 화면으로 뜨고·
  더보기가 *실제* 드로어를 열고·로그인 그라데이션/컴포넌트 세트가 *실제* 화면에 보인다(설정 칸만·적용 0 금지).
- 시각 검증(§5.2·사용자): 데모 앱 preview(:4002)에서 탭바·드로어(웹 메뉴 0)·카드·로그인·표면 전환을 눈으로 확인.
- 게이트: app typecheck·demo `vite build`·백엔드 build/test/test:it/depcruise/dist/demo:check green.

## 12. 슬라이스 분할 (게이트로 판정되는 최대 단위 — slice-coarse-grained)

- **s1 — 표면 분리 v2 + 탭바 골격(가시 임팩트 먼저)**: `buildMenuTree` 필터 v2(null 제외·`*` 포함)+백엔드 `it`·
  `ALL_SURFACES` 상수·`toAppTabs` 순수 변환+단위·`MetaApp` IonTabs 전환(AppTabBar·더보기=드로어·로그인 탭바 숨김·
  falsy 트랩 회피)·데모 시드 표면 재구성(웹 메뉴 모바일 미노출·탭 3–5)·**앱 preview 런타임 스파이크**(탭/드로어/
  라우팅). 끝: 웹 어드민 메뉴가 모바일에서 사라지고 하단 탭바가 뜬다.
- **s2 — 셸 비주얼 + 로그인**: 헤더 블러·탭바 비주얼(블러·활성 인디케이터·아이콘 모션)·드로어 정돈(아바타·섹션)·
  카드 press·여백/타이포/모션 토큰 확장(tokens.css 재사용·<300ms)·로그인 그라데이션/로고/진입. 색·radius·폰트 불변.
- **s3 — 모바일 컴포넌트 세트 + 데모 화면 쇼케이스**: L1 컴포넌트 세트(실사용분)·데모 화면 재설계(대시보드·피드·
  리스트·더보기)·표면 전환 도구 이동·CORS/포트 README 갱신·시각 검증(사용자).

각 슬라이스는 완료 게이트(build·test·test:it·depcruise·dist·demo:check + 앱 typecheck/vite build)로 판정.

## 13. 리스크 · 미결정

- **IonTabs + IonMenu 런타임 공존**: 정적 분석은 통과(context7). 런타임에서 라우팅이 죽거나 더보기 드로어 토글이
  안 먹을 수 있음 → s1 preview 스파이크로 고정(추측 0). 안 되면 더보기를 전용 "전체" 화면 라우트로 폴백.
- **세션 쿠키 cross-origin 실기기**: ADR 0113 그대로(환경 없음·토큰 AuthStrategy 폴백 가용). 이 트랙 범위 밖.
- **화면 검증 한계(§5.2)**: 비주얼·실기기는 데모 앱에서 사용자 확인. L1 repo 에 실기기 없음.

## 14. 다음 단계

합의(또는 자율 진행)된 설계대로 `/next` s1 부터. 표면 필터 의미 재정의(ADR 0115)는 공개 계약 변경이라 구현 시
L2 통보 메모 초안을 남긴다(발송은 사용자 지시 후·기존 인증·디자인 묶음과 합류).
