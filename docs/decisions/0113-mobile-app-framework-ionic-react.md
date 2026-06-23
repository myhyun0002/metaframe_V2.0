# 0113 — 모바일 앱 프레임워크: Ionic React + Capacitor + Vite, 셸 라이브러리 모델

상태: 채택 · **구현 완료(2026-06-23·s1·s3·s4·s5 — `@metaframe/app` + `apps/demo-app`·코드 게이트 green·앱 화면 시각=사용자 §5.2)** · 표면 메타(s2)=ADR 0114
관련: 스펙 [2026-06-23-mobile-app-framework](../specs/2026-06-23-mobile-app-framework.md) · [ADR 0114](0114-menu-meta-surface-dimension-via-category.md)(표면 차원)

## 맥락

metaframe 의 모바일 쌍둥이가 필요하다 — 웹이 메뉴 메타로 화면을 동적 구동하듯, 앱도 백엔드 메뉴 메타를 소비해
화면을 동적 구동한다(화면 추가 = 코드가 아니라 메타 insert·§0 정체성). 신규 L1 패키지로 앱 셸을 만든다. 참조는 L2
프로젝트 vue-ui-operator(Ionic Vue)의 메타 주도 라우팅 — **구조·패턴만 읽기 참고**, L1 에 도메인/L2 개념 0(§8.1).

## 결정

### 1. 스택 = Ionic React v8 + Capacitor 7 + Vite

- 메모리 결정(`app-framework-ionic-react`) 확정 적용. 이유: React 생태계 정합(web 과 동일 언어/생태계)·Tailwind
  /`tokens.css` 공유·vue-ui-operator(Ionic Vue) 패턴 1:1 이식·Capacitor iOS/Android 배포. React Native 는 탈락
  (별도 네이티브 UI·토큰/컴포넌트 공유 불가).
- **react-router v5 고정 (실측·load-bearing)**: Ionic React v8 은 react-router **v5 만** 지원한다. v6/v7 미지원
  (Ionic v9 예정·미출시). v6/v7 로 짜면 `IonRouterOutlet` 페이지 전환 통합이 깨진다. 셸 라우팅은 v5 API 기준.
- **Capacitor 7**(7.4.x) 타깃 — v8 은 베타(미안정). `webDir` = Vite `build.outDir`. v8 안정화(2026 중 가능) 시 재확인.

### 2. 소비 모델 = 셸 라이브러리 (완성 앱 스캐폴드 아님)

`@metaframe/app` 은 **셸·네비·화면 레지스트리·api·auth 를 export 하는 TS 소스 라이브러리**다(web 의 소스 배포·
`transpilePackages` 소비와 같은 결). L2 가 자기 Capacitor 앱을 소유한다 — 네이티브 `ios/`·`android/`·
`capacitor.config`·`vite.config`·자기 도메인 화면 `import.meta.glob` 등록은 전부 L2. L1 셸은 L2 가 만든 glob 로더를
*주입받아* 해석한다(`import.meta.glob` 패턴은 정적 리터럴이라 빌드 시점에 등록 측에서 확정돼야 함 — L1 이 강제 불가).

- L1 검증 = 데모 호스트 Capacitor 앱(`apps/demo-app`·web 의 `apps/demo` 대응·§5.2 모바일판).
- react·react-router(v5)·@ionic/react 는 `@metaframe/app` 의 **peer** — 소비 앱이 단일 버전을 소유(중복 React 방지).

### 3. 디자인 토큰 공유

데모/L2 앱이 `@import '@metaframe/web/styles/tokens.css'`(CSS 만·JS 커플링 0) + `@metaframe/app` 의
`ionic-theme.css` 가 토큰을 Ionic `--ion-*` 변수에 매핑. 색·radius·폰트 정체성은 web 토큰 단일 출처를 그대로 승계
(§7.1). Tailwind v4 + Ionic 공존 시 `@reference`(`@apply` 아님)·CSS 변수 프리픽스 주의(실측). 별도 토큰 패키지
추출은 YAGNI(앱→web CSS 서브패스 import 로 충분·커플링 문제 생기면 그때).

### 4. 표면/디바이스 분기 = ADR 0114

디바이스 클래스를 L1 에 하드코딩하지 않는다 — 표면(surface)은 데이터주도 차원(공통코드)이고 셸은 메커니즘만 안다.
메뉴 메타 차원은 기존 `menus.category` 재사용. 상세는 ADR 0114.

### 5. 인증 = 웹 세션 재사용 (토큰 폴백 결정 보류)

기존 백엔드 세션 인증(`/auth/login`·CSRF)을 재사용한다. Capacitor WebView 의 cross-origin 쿠키 신뢰가 흔들리면
**additive 토큰 AuthStrategy**(기존 AuthStrategy 레지스트리에 Bearer 구현체 추가)로 폴백 — 구현 슬라이스 s4 에서
it/실측 스파이크로 고정(추측 0·§3.16).

### 6. 모바일 UX

IonReactRouter + IonRouterOutlet(전환) · IonMenu 사이드 드로어(메뉴 트리 1:1·웹 사이드바 대응)를 주 네비로.
하단 IonTabs 는 메타/설정 주도 옵션(다음 트랙). 터치 타깃 Ionic 기본(≈44px). 3상태·명시적 실패(§7.6)·메시지 단일
출처를 web 과 공유.

## 대안 (기각)

- **React Native**: 토큰/Tailwind/컴포넌트 공유 불가·생태계 분리 → 탈락(메모리 vben-comparison·app-framework 결정).
- **완성 앱 스캐폴드(복제형)**: L2 가 복제·설정. 셋업은 간단하나 업그레이드(포크 드리프트)가 어렵고 L1 재사용
  정체성과 덜 정합 → 셸 라이브러리 채택.
- **built-in 모바일 메타 템플릿 v1 포함**: 모바일 UX 가 데스크톱 그리드와 근본적으로 달라 지금 범용 템플릿 =
  추측 추상화(§7.4 YAGNI). v1 은 셸+동적 레지스트리만, 템플릿은 실수요 후 별도 `/design`.
- **react-router v6/v7**: Ionic v8 미지원 → 전환 깨짐. v5 핀.

## 새 의존성 (§3.20)

신규 패키지 `@metaframe/app`(+데모 앱)에만 — web/backend 비오염. 모바일 앱을 올리는 L2 만 영향.
`@ionic/react`·`@ionic/react-router`·`react-router@5`·`react-router-dom@5`·`@capacitor/core`·`@capacitor/cli`·
`@capacitor/ios`·`@capacitor/android`·(옵션 `@capacitor/device`)·`vite`·`@vitejs/plugin-react`.
정당화: Ionic React = 확정 스택(메모리)·react-router v5 = Ionic v8 강제·Capacitor = iOS/Android 배포 표준.

## 구현 메모 (2026-06-23)

- **web JS 커플링 0 확정**: 설계 §3 의 "토큰 CSS 만 공유"를 코드로 강제하려, 앱이 쓰는 메뉴/화면 와이어
  타입을 web 의 `lib/api`(Next/RSC 커플링)에서 import 하지 않고 `@metaframe/app/src/lib/api/meta-types.ts`
  에 따로 뒀다(백엔드 HTTP 형상의 소비측 뷰). 토큰은 데모 앱이 `@metaframe/web/styles/tokens.css` 를
  CSS 로만 @import 한다.
- **추가 의존성(§3.20·신규 패키지만·web/backend 비오염)**: 데모 앱에 `tailwindcss`·`@tailwindcss/vite` —
  공유 `tokens.css` 의 `@theme` 블록(모션·그림자 토큰)을 `:root` 변수로 컴파일하려고 쓴다(색·폰트 단일
  출처 공유의 전제). `@metaframe/app` devDep 에 `vitest` — 순수 로직 스파이크(레지스트리 glob·표면·네비)
  단위 테스트 러너. 설계 §"새 의존성"의 Ionic/Capacitor/Vite/react-router5 핵심 세트에 이 둘을 더한다.
- **검증 한계(정직)**: 세션 쿠키 cross-origin 의 실기기 동작은 이 repo 에 실기기·네이티브 빌드 환경이 없어
  검증 안 됨(§5.2). 폴백(토큰 AuthStrategy)은 백엔드 AuthStrategy 레지스트리에 가용 — 쿠키가 흔들리는
  것이 실측되면 Bearer 구현체를 additive 로 추가한다(추측으로 미리 만들지 않음·§3.16·YAGNI).
- **후속**: 데모 service 표면별 앱 메뉴 시드(표면 분기 라이브 시연)·`packages/app` depcruise 커버·built-in
  모바일 메타 템플릿(실수요 후 별도 `/design`).

## 결과

전부 신규 패키지라 기존 web/backend 계약 비파괴. 백엔드 표면 메타(ADR 0114)만 계약 확장(additive)·L2 통보 대상.
