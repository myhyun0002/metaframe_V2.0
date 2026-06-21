# 디자인 시스템 고도화 — spacing·shadow·motion 토큰 + 마이크로 인터랙션 + 로그인 브랜딩

> 2026-06-21 · 관련 ADR: [0111](../decisions/0111-design-system-enhancement-tokens-and-micro-interactions.md)
> 선행: vben UI/UX 이식 [0076](../decisions/0076-dynamic-theme-engine-and-dark-mode.md)~[0080](../decisions/0080-vben-interaction-parity-sortable-and-motion.md)

## 1. 목적

vben 이식으로 색·다크·레이아웃·기본 애니는 갖췄으나, **간격·그림자·모션이 컴포넌트마다 하드코딩**(`px-3 py-2`·`shadow-sm`·`duration-300`/`500` 흩어짐)되어 §7.1 단일 출처를 벗어났고 드리프트·미감 한계가 있다. 정체성(색·radius·폰트 = 테마 엔진 런타임 소유)은 그대로 두고, 흩어진 시각값을 **토큰 단일 출처로 체계화**한 뒤 그 위에 **마이크로 인터랙션**과 **로그인 브랜딩**을 얹어, 사용자가 좋다고 한 "카드/버튼 디테일"의 세련도를 전 화면에 일관 적용한다.

리서치 근거(Linear·Vercel·Stripe·토스 공통): 색 절제·**border 우선(그림자 절제)**·넉넉한 여백·은은한 모션·인터랙션 밀도. 우리는 이미 border 우선이라 정합.

## 2. 범위

**포함**
- `tokens.css` 단일 출처에 **motion(duration·easing)·shadow(elevation)·spacing 규율** 토큰 신설 + Tailwind v4 `@theme` 매핑
- 공통 컴포넌트(`components/ui/` button·card·input·dialog·popover·select·dropdown 등)가 그 토큰을 **실사용**하도록 일관화(死메타0)
- 마이크로 인터랙션(카드/행 hover lift·선택/편집 진입 피드백) — `prefers-reduced-motion` 존중([0079](../decisions/0079-micro-interactions-and-animation.md) §5)
- 로그인 화면 브랜딩 고도화(레이아웃·배경 표면·로고 슬롯·에러 fade·3상태)
- 데모 시각 검증

**제외**
- 색·radius·폰트 정체성 변경 — 테마 엔진([0076](../decisions/0076-dynamic-theme-engine-and-dark-mode.md))이 런타임 소유, 사용자가 고른다. 건드리지 않는다.
- 새 컴포넌트 무차별 추가(§7.4 YAGNI) — 해당 화면 올 때
- 앱(Ionic React) 프레임워크 — 별도 트랙(메모리 [[app-framework-ionic-react]])

## 3. 설계

### 3.1 토큰 (tokens.css 확장 — 단일 출처)

- **motion**: `--duration-fast/base/slow`(현 150/300/500 정리)·`--ease-standard`/`--ease-emphasized`. 다크 무관. 흩어진 `duration-300`·`duration-500`(sheet)·tw-animate-css 기본을 이 토큰으로 수렴.
- **shadow(elevation)**: `--shadow-sm/md/lg/xl` 을 HSL 기반 **부드러운 색조 그림자**로 정의. 라이트=얇은 border + 은은한 그림자, **다크=그림자 가시성 낮으므로 border/elevated 표면으로 보강**(별도 값).
- **spacing**: 새 변수는 최소(§3.20 — Tailwind 기본 스케일 재사용 강제). 카드 padding 스케일만 토큰/관례로 통일(임의 `mt-6`·`p-3`/`p-5` 혼용 정리).

### 3.2 컴포넌트 일관화 (死메타0)

- `card`: padding/shadow/transition 토큰화 + **hover lift**(미세 translate + shadow 한 단계 승급) = "살아있는 카드".
- `button`/`input`/`dialog`/`popover`/`select`/`dropdown`: hover/focus transition 을 motion 토큰으로 통일·그림자 elevation 토큰으로.
- border 1차 + 은은한 그림자(Linear/Vercel 정신) 정합 유지.
- **추가한 토큰은 전부 컴포넌트가 실사용**(grep 증명) — 빌더 칸만 만들고 안 쓰는 死메타 금지.

### 3.3 마이크로 인터랙션 (§7.5 피드백)

- 카드/행 hover lift·선택 행 피드백·셀 편집 진입 미세 애니. 전부 motion 토큰 사용·`prefers-reduced-motion` 존중.
- 100ms 내 반응 원칙(§7.5) 유지. 과한 모션 금지(은은하게).

### 3.4 로그인 화면 (§7.0 A·§7.6)

- 중앙 카드 → 브랜딩 강화: 로고 슬롯(props·§8.4 브랜딩 재사용)·은은한 배경 표면·와이드 뷰포트에서 좌우 분할(브랜드 패널 + 폼) 옵션·에러 fade-in·로딩 디테일. 3상태(로딩·빈·에러) 유지·메시지 단일 출처(§7.1).

## 4. 계약 (§8.3)

`@metaframe/web` 토큰·공개 컴포넌트 표면. 새 토큰 = **additive**. 컴포넌트 시각 변화 = **비파괴**(룩만·props/형상 불변). 색/radius/폰트 토큰 불변(테마 엔진 소유). **L2 통보**: 룩 갱신(미발송 묶음에 합류·사용자 지시 후). 호환 불가 0.

## 5. 성공 기준

- 추가 토큰 전부 컴포넌트가 실사용(死메타0·grep).
- `npm run build`·`test`·`test:it`·`depcruise`·dist·`demo:check` green.
- 데모 시각 검증: 카드 hover lift·버튼/입력 디테일·로그인 브랜딩·마이크로 인터랙션 라이브 확인(§5.2).
- `prefers-reduced-motion` 존중 확인.
- 색·radius·폰트 정체성 불변(테마 드로어 동작 회귀 0).

## 6. 리스크

- 시각 변화가 L2 룩을 바꾼다(비파괴지만 통보 필요).
- 死메타(토큰 추가 후 미사용) → 슬라이스마다 grep 게이트.
- 다크 그림자 가시성 → border/elevated 보강으로 해소.
- 과한 모션 → reduced-motion + 은은함 원칙.

## 7. 슬라이스

- **s1** motion·shadow·spacing 토큰 신설 + `@theme` 매핑 + 흩어진 하드코딩 수렴
- **s2** 공통 컴포넌트 토큰 적용·일관화(card·button·input·dialog·popover·select·dropdown)
- **s3** 마이크로 인터랙션(카드/행 hover lift·선택/편집 진입 피드백)
- **s4** 로그인 화면 브랜딩 고도화
- **s5** 데모 시각 검증

구현은 `/next` s1부터.
