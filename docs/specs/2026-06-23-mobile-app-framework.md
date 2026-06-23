# 모바일 앱 프레임워크 — 메타 주도 셸 (Ionic React + Capacitor + Vite)

> **구현 완료(2026-06-23·s1~s5·코드 게이트 green·앱 화면 시각=사용자 §5.2).** 아래는 설계 원문(누적 기록).
> 관련 결정: [ADR 0113](../decisions/0113-mobile-app-framework-ionic-react.md)(앱 프레임워크·스택·셸 라이브러리 모델),
> [ADR 0114](../decisions/0114-menu-meta-surface-dimension-via-category.md)(메뉴 메타 표면/디바이스 차원).

## 1. 목적

metaframe 의 **모바일 쌍둥이**. 웹(`@metaframe/web`)이 메뉴 메타로 화면을 구동하듯, 앱도 백엔드 메뉴 메타를 소비해
화면을 동적으로 구동한다. 화면 추가가 "코드 작성"이 아니라 "메타 행 insert"가 되는 정체성을 모바일에서도 지킨다
(웹과 동일 정체성·§0).

신규 L1 패키지 `@metaframe/app` = **앱 셸**(로그인·메뉴 메타 소비·동적 라우팅·표면/디바이스 분기·디자인 토큰 web 공유·
모바일 UX). 도메인 화면은 소비 서비스(L2)가 앱 전용으로 따로 구현하고, 메뉴 메타의 `template` 이 그것을 지목한다.

## 2. L1 적격성 (§0)

"어떤 사이트든 위에 올릴 수 있는가" — 통과한다. 메타 주도 모바일 셸은 어떤 도메인에도 매이지 않는다.

**핵심 규율: 디바이스 클래스(TABLET/KIOSK/PDA 같은 값)를 L1 에 하드코딩하지 않는다.** 셸은 "표면(surface)으로
메뉴를 거른다"는 *메커니즘*만 안다. 실제 표면 코드값은 데이터(공통코드 그룹)이며 L2 가 시드한다. L1 의 이름·코드·
설정·문서에 특정 디바이스 어휘를 박지 않는다(§3.15·§8.1).

## 3. 범위 (포함 / 제외)

### 포함 (v1)
- 신규 L1 패키지 `@metaframe/app` 부트스트랩 — Ionic React + Capacitor + Vite.
- 앱 셸: IonApp 부트스트랩·providers(테마·인증·표면 해석)·디자인 토큰 web 공유.
- 메뉴 메타 소비 → 사이드 메뉴(IonMenu) 네비 트리 + 동적 라우팅.
- 화면 레지스트리: `template`(컴포넌트 경로 문자열) → 컴포넌트 해석. L2 가 만든 `import.meta.glob` 로더를 셸이
  주입받아 해석한다(glob 패턴은 정적 리터럴이라 빌드 시점에 L2 측에서 확정).
- 로그인·세션 인증(웹 auth 재사용)·미인증 리다이렉트.
- 모바일 UX 3상태(로딩 스켈레톤·빈·에러)·명시적 실패 안내(§7.6)·메시지 단일 출처 공유.
- 백엔드: 메뉴 메타에 **표면/디바이스 차원**(기존 `category` 컬럼 재사용) + `GET /menus?device=` additive 필터.
- 검증용 데모 호스트 앱(`apps/demo-app`) — 화면 검증 하니스(§5.2 의 모바일 대응).

### 제외 (다음 트랙·YAGNI §7.4)
- **built-in 모바일 메타 템플릿**(resourceUrl 을 소비해 모바일 grid/list/form 을 코드 0 으로 렌더) — v1 은 셸+동적
  레지스트리만. 모바일 UX(터치·스캔 워크플로)는 데스크톱 그리드와 근본적으로 달라, 지금 범용 템플릿을 만들면 추측
  추상화가 된다. 실수요가 모이면 별도 `/design`.
- 하단 탭(IonTabs) 메타/설정 주도 옵션 — v1 은 사이드 드로어 단일.
- 오프라인 캐시·푸시 알림·바코드/카메라 등 네이티브 플러그인 — L2 영역(서비스 특화).
- E2E 자동화(§5.2 와 동일 보류).

## 4. 패키지 구조 — 셸 라이브러리 모델

L1 = **셸·네비·레지스트리·api·auth 를 export 하는 TS 소스 라이브러리**(web 의 소스 배포·`transpilePackages` 소비와
같은 결). L2 = 자기 Capacitor 앱을 소유하고(네이티브 `ios/`·`android/`·`capacitor.config`·`vite.config`·자기 화면
`import.meta.glob` 등록) L1 셸을 import 해 조립한다. 완성 앱 스캐폴드(복제형)는 기각 — 업그레이드가 어렵고 L1/L2
분리(§8.1)·재사용 정체성과 덜 정합(ADR 0113 §대안).

```
packages/app/                @metaframe/app — 모바일 앱 셸 라이브러리 (신규 L1)
├── src/
│   ├── shell/               IonApp·setupIonicReact·providers(테마·auth·표면)
│   ├── nav/                 메뉴 메타 → IonMenu 트리 · 라우트 빌드 (menuHelper 이식)
│   ├── screens/             화면 레지스트리 인터페이스 + template→컴포넌트 해석(loader 주입형)
│   ├── lib/api              apiFetch(세션 쿠키·CSRF 재사용) · 메뉴/화면 메타 fetch
│   ├── lib/auth             로그인 · 세션 · 미인증 리다이렉트
│   ├── lib/surface          SurfaceResolver 포트(기본 localStorage 어댑터 · L2 재정의)
│   └── lib/config           셸 설정 스키마(브랜딩 · API base · 기본 표면)
│   └── styles/ionic-theme.css   tokens.css → --ion-* 매핑(얇은 어댑터)
apps/demo-app/               데모 호스트 Capacitor 앱 — 화면 검증 하니스 (신규)
```

- **토큰 공유**: 데모 앱·L2 앱이 `@import '@metaframe/web/styles/tokens.css'`(CSS 만·JS 커플링 0) + `@metaframe/app`
  의 `ionic-theme.css` 가 토큰을 Ionic `--ion-*` 변수에 매핑. 별도 토큰 패키지 추출은 YAGNI(커플링 문제 생기면 그때).
- **react/react-dom**: 앱이 직접 번들(Vite·Capacitor)하므로 web 처럼 peer 가 아니라 L2 앱이 소유. `@metaframe/app` 은
  react·react-router(v5)·@ionic/react 를 peer 로 선언(소비 앱이 단일 버전 소유·중복 React 방지).

## 5. 모듈/구조 · 헥사고날 정합

프론트 패키지라 백엔드식 도메인/어댑터 계층은 아니지만, 셸 내부도 경계로 가른다:
- **포트**: `SurfaceResolver`(표면 해석)·`ScreenLoader`(template→컴포넌트)·`MetaClient`(메뉴/화면 메타 fetch)·
  `AuthClient`(로그인/세션) 를 인터페이스로 두고, 기본 어댑터(localStorage 표면·apiFetch 메타·세션 auth)를 함께 제공.
- L2 는 이 포트들을 재정의해 확장(§8.2·§8.4) — 예: 표면 해석을 자기 디바이스 설정에서 읽기, ScreenLoader 에 자기
  glob 주입. 분기(if/switch)로 사이트별 동작을 가르지 않는다(§3.2·§3.10).

백엔드 변경(표면 차원·§6)은 platform 모듈 안에서 헥사고날을 그대로 지킨다(domain·use-case·ORM·HTTP 분리).

## 6. 메타 / 계약 (공개 API §8.3 — 계약 확장)

ADR 0114 가 단일 출처. 요지:

- **표면/디바이스 차원 = 기존 `menus.category` 컬럼 재사용.** 이미 존재(nullable·`@Index(['category','menuType',
  'rank'])`)하고 "참조 동형·소비처 없음"인 死메타였다. 이것이 정확히 참조 프로젝트의 디바이스 차원에 대응한다.
  새 `device` 컬럼 추가는 死메타 잔존 + 차원 의미 중복(§3.5)이라 기각. `category` 가 `device` 보다 오히려 L1
  중립적(웹도 한 값/널로 포함).
  - 의미: `null` = 전 표면 노출(웹 포함·현행 동작). 값(예 L2 가 시드한 표면 코드) = 해당 표면 전용.
- **`GET /menus?device=<surface>` — additive 쿼리 파라미터.** 미전달 = 현행 전체 트리(웹 비파괴). 전달 시
  `category IS NULL OR category = <surface>` 로 필터(전 표면 + 해당 표면).
- **`ListMenusUseCase.execute(includeHidden?, surface?)` — additive optional 파라미터.**
- **`seedScreen` MenuSpec 에 `category?` (표면) 노출** — 이미 `NewMenu` 에 category 가 있다면 시드에서 채우기만
  하면 된다(스키마 변경 0). 시드 헬퍼 계약은 additive(미지정 = null = 전 표면).
- 표면 코드값 목록 = 공통코드 그룹(L2 가 시드). L1 은 그룹 키 규약만 제공하고 구체 코드는 박지 않는다.

**호환성**: 전부 additive·기본값 유지+옵션 추가(§8.4)·호환 불가 변경 0. 그래도 계약 표면(메타 타입·HTTP 형상·시드
헬퍼)에 닿으므로 **L2 통보 대상**: ① 왜 — 모바일 셸이 표면별 메뉴를 받기 위함 ② 영향 — `GET /menus` 에 옵션 파라미터
추가·`category` 가 표면 필터 의미를 획득(이전엔 미사용)·seedScreen 에 표면 지정 가능 ③ 이전 방법 — 소비측 조치 불요
(미사용 시 동작 동일). 통보는 사용자 지시 후 1회(인증·디자인 묶음과 합류 가능).

## 7. 데이터

- 백엔드: 신규 테이블/컬럼 0(기존 `menus.category` 재사용·`synchronize` 흡수·마이그레이션 없음 §3.19).
- 표면 코드 공통코드 그룹: 데모는 중립 표면 코드 1~2개 시드(예 `SURFACE` 그룹·중립 값). L1 시드 헬퍼는 그룹 키
  규약만, 실제 코드값은 데모/L2.

## 8. 성공 기준 (테스트 · 死 메타 0)

- 백엔드 it: `GET /menus?device=X` 가 표면 전용 + 전(null) 메뉴를 주고, 미전달 시 현행 전체 트리(웹 파리티 회귀 0).
- 셸 순수 로직 단위: 메뉴 트리 → 라우트/네비 변환·template→컴포넌트 키 해석(loader 주입 mock).
- **死 메타 0 합격 기준**: 표면 분기가 *실제로* 메뉴를 거르고(설정만 있고 적용 0 금지), template 이 *실제* 컴포넌트로
  해석돼 화면이 뜨고, 로그인이 *실제* 세션을 태운다. 데모 앱에서 표면 전환 → 메뉴 달라짐을 시각 확인(§5.2·사용자).
- 게이트: 기존 web `next build` 식 빌드 검증의 모바일 대응(앱 `vite build` + Capacitor `cap sync` 가 빌드 레벨에서
  깨지는지) — s1 에서 데모 호스트로 확정.

## 9. 리스크 · 미결정 (실측 스파이크로 고정)

- **react-router v5 고정** (실측): Ionic React v8 은 react-router **v5 만** 지원(v6/v7 은 Ionic v9 예정·미출시).
  v6/v7 로 짜면 `IonRouterOutlet` 전환이 깨진다 — v5 핀 필수. 셸 라우팅 설계는 v5 API 기준.
- **세션 쿠키 cross-origin** (s4 스파이크): Capacitor WebView 는 앱 자산을 `capacitor://localhost`(iOS)/
  `http://localhost`(Android)에서 로드 → API 와 다른 origin. 세션 쿠키 신뢰가 흔들리면 **additive 토큰 AuthStrategy**
  (Bearer 헤더·기존 AuthStrategy 레지스트리에 구현체 추가)로 폴백. s4 에서 it/실측으로 고정(추측 0·§3.16).
- **Capacitor 7 안정·8 베타** (실측): v7(7.4.x) 타깃. v8 이 2026 중 안정화되면 재확인.
- **Tailwind v4 + Ionic** (실측): 공존 가능하나 `@reference`(`@apply` 아님) 규칙·CSS 변수 프리픽스 주의. tokens.css
  를 단일 출처로 두고 Ionic `--ion-*` 에 매핑하는 방식(커뮤니티 가이드 기반·1st-party 아님).
- **모노레포 + Capacitor**: 네이티브 프로젝트는 L2 앱 패키지에 살고 `cap sync` 가 `webDir` 복사. hoisting/CocoaPods
  경로 주의 — L1 데모 앱에서 한 번 검증.
- 화면 검증 한계(§5.2): 셸의 시각·실기기 동작은 데모 앱에서 사용자가 확인. L1 repo 에 실 기기는 없다.

## 10. 슬라이스 분할 (게이트로 판정되는 최대 단위로 — slice-coarse-grained)

- **s1 부트스트랩**: `@metaframe/app` 패키지 + Ionic React/Capacitor/Vite 셋업·react-router v5 핀·tokens.css 공유
  (ionic-theme 매핑)·IonApp 빈 셸·데모 호스트 앱(`apps/demo-app`)·빌드/실행 게이트. **실측 스파이크**: tokens→ion
  변수 매핑이 실제 렌더에 먹나·`import.meta.glob` 로더 1개로 컴포넌트 1장 동적 렌더 확인.
- **s2 백엔드 표면 메타**: domain/ORM(`category` 표면 의미 부여)·`ListMenusUseCase` surface 필터·`GET /menus?device=`·
  seedScreen 표면 노출·it(표면 필터·미전달 비파괴·웹 파리티).
- **s3 메뉴 소비 + 동적 라우팅**: SurfaceResolver(localStorage 기본)·MetaClient 메뉴 fetch·트리→IonMenu 네비·화면
  레지스트리(L2 glob 주입형)·template 해석·라우트 빌드·404/빈/에러 3상태.
- **s4 인증**: 로그인 화면·세션 재사용(쿠키 스파이크·필요 시 토큰 AuthStrategy 폴백 결정)·미인증 리다이렉트·CSRF 재사용.
- **s5 모바일 UX 마감 + 데모**: 중립 샘플 화면 1~2개 L2식 등록·표면 분기 시연(표면 전환→메뉴 달라짐)·시각 검증(사용자).

## 11. 다음 단계

합의 후 `/next` 로 s1 부터. 백엔드 표면 메타(s2)는 공개 계약 확장이라 구현 시 L2 통보 메모 초안을 남긴다(발송은
사용자 지시 후).
