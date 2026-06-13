# 0079 — 마이크로 인터랙션 · 애니메이션 토대 (tw-animate-css)

> 상태: 구현 완료(s6 — 오버레이 애니 vben 정렬·tw-animate-css 는 데모에 기도입이라 의존성 추가 0) · 날짜: 2026-06-13
> 보정(2026-06-13): s6 가 넣은 **전역 prefers-reduced-motion 킬러를 제거**했다(§5). vben 엔 전역 reduced-motion 이 없어 정상 트랜지션까지 죽어 "딱딱 끊김"을 유발 — vben 범위로 환원.
> 스펙: [2026-06-13 vben UI/UX 이식](../specs/2026-06-13-vben-uiux-port.md) §1.4·§3(s6) · CLAUDE.md §7.1(애니메이션 YAGNI 보류 — 이 ADR이 해제)

## 맥락

vben의 모양·동작 동형 이식(스펙 §0)에는 트랜지션·애니메이션이 포함된다(스펙 §1.4 실측) — `tw-animate-css`(Tailwind v4 플러그인)·페이지 전환(fade-slide 0.3s)·모달(fade+zoom95+slide 500/300ms)·드로어(slide 500/300ms)·드롭다운/팝오버(0.3s `cubic-bezier(0.16,1,0.3,1)`)·버튼/행 transition-colors·로딩 스피너·collapse(0.2s). 현 metaframe은 §7.1에서 "애니메이션 YAGNI 보류"였으나 이식 작업이 해제 근거.

## 결정

### 1. 애니메이션 라이브러리 = tw-animate-css (s6)
- **의존성 1 정당화(§3.20)**: Tailwind v4용 애니메이션 유틸(`animate-in`/`animate-out`·`fade-in/out`·`zoom-in/out`·`slide-in-from-*`·delay 토큰). shadcn 표준 동반·vben과 동일(검증). 직접 keyframe 흩뿌리기보다 단일 출처. tailwindcss-animate(v3용) 대신 tw-animate-css(v4·vben 동일).

### 2. 트랜지션 토큰 단일 출처 (s6)
- duration/easing을 한 곳(토큰/유틸)에 정의(§3.5·§7.1) — `cubic-bezier(0.16,1,0.3,1)`(팝오버)·`ease-in-out`(일반)·`ease-out`(collapse)·`cubic-bezier(0.25,0.8,0.5,1)`(slide)·`cubic-bezier(0.76,0,0.24,1)`(브레드크럼). 화면은 토큰만 참조(임의 duration 하드코딩 금지).

### 3. 컴포넌트별 애니 = vben값 (s6)
- 모달(open 500/close 300·fade+zoom95+slide-top48%)·드로어(slide 500/300)·드롭다운/팝오버/툴팁(side별 slide 0.3s elastic)·버튼/인풋/행(transition-colors·hover bg-primary/90·focus ring)·로딩(스피너 0.5s linear·버튼 animate-spin·오버레이 backdrop-blur)·collapse(0.2s ease-in-out)·페이지 전환(fade-slide). 전부 vben 실측 duration/easing(스펙 §1.4).

### 4. §7.5 편집 그리드 2단계·즉각 피드백과 정합
- 그리드 엑셀식 2단계 편집(§7.5)·100ms 내 반응은 불변 — 애니메이션은 그 위 시각 레이어로만 추가(동작 변경 0).

### 5. reduced-motion = vben 범위(전역 킬러 없음·보정)
- **전역 `@media (prefers-reduced-motion: reduce)` 로 모든 트랜지션·애니를 죽이지 않는다.** vben 실측: 전역 reduced-motion CSS 가 **없고**, 테마 토글의 View Transition(원형 reveal) 한 곳만 JS(`matchMedia`)로 게이트한다. metaframe 은 그 View Transition 자체가 없으므로 게이트할 대상도 없다 → 전역 킬러는 vben 범위를 넘은 과구현이었다.
- s6 이 넣었던 `*,::before,::after { transition-duration: 0.01ms !important }` 블록은 OS "동작 줄이기"가 켜진 개발기에서 §3(컴포넌트별 vben 애니)·메뉴/버튼 `transition-colors`(150ms·vben 동일)를 전부 무력화해 "딱딱 끊김"을 만들었다(死메타: 클래스만 있고 미동작 = §24 위반). 제거해 vben 범위로 환원한다.
- 향후 metaframe 이 테마 전환 같은 큰 화면 모션을 도입하면, 그때 vben 처럼 **그 한 곳만** JS 로 reduced-motion 게이트한다(전역 CSS 킬러 재도입 금지).

## 死메타 금지
애니메이션은 실제로 적용돼야 한다(클래스만 달고 미동작 금지). 부드러움·모양은 데모 시각 검증(사용자·§5.2).

## 공개 계약(§8.3)
애니 유틸·트랜지션 토큰은 `@metaframe/web` **순수 추가(additive·시각)** — 기능 동작 불변(순수 시각 레이어). L2 통보 묶음(0076~0079) 합류.

## 기각
- **tailwindcss-animate(v3)**: Tailwind v4 비정합. tw-animate-css가 v4·vben 동일.
- **Framer Motion 등 JS 애니 라이브러리**: §7.1 "애니메이션 라이브러리 YAGNI"·CSS 트랜지션으로 vben 동형 달성 가능·번들·L2 전파 과대. CSS/tw-animate-css로 충분.
- **애니 흩뿌리기(컴포넌트별 keyframe)**: 단일 출처 위반(§3.5). 토큰·유틸로 모은다.
