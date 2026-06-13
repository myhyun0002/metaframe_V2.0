# 0076 — 동적 테마 엔진 + HSL 토큰 전환 + 다크모드 (디자인 시스템 v2)

> 상태: 채택 · **s1(토큰 HSL+다크)·s2(동적 테마 엔진)·s3(테마 설정 드로어) 구현 완료(2026-06-13·demo:check green·백엔드 파리티 280/230·web .mjs 86)** · 레이아웃(s4~) 후속 · 날짜: 2026-06-13 · 스펙: [2026-06-13 vben UI/UX 이식](../specs/2026-06-13-vben-uiux-port.md) §1.1·§3(s1~s3)
>
> **s3 드로어**: 상단바 진입 버튼(팔레트 아이콘)→우측 Sheet(기존 `DialogContent side='right'` 재사용·신규 Sheet 컴포넌트 0). 외관 탭=테마 모드 3(라이트/다크/시스템)·14 프리셋 스와치 그리드+커스텀 컬러피커(`<input type=color>`·hex 저장·deriveScale 가 hex 직접 파싱)·radius toggle(0~1·5단)·글자 크기 슬라이더(15~22). 모든 컨트롤이 `useTheme().setTheme` 으로 s2 엔진 실구동(死메타0=누르면 전 화면 반영·localStorage 저장·새로고침 유지). 컴포넌트는 `@metaframe/web` 셸 자산(`ThemeDrawer`·app-topbar 마운트).
>
> **s2 실측 고정(theme-colors 파생 스파이크 2026-06-13)**: `getColors(hex)`→11단계(`50·100·…·950`)·**500=입력색 그대로(무손실)**·600=한 단계 진하게(212 100% 45%→212 100% 41%)·반올림 `Math.round(h)/round(s·100)%/round(l·100)%`. vben 과 동일 라이브러리(theme-colors `0.1.0`·@ctrl/tinycolor `4.2.0`·정확 핀)·동일 로직이라 출력 일치 보장. 엔진은 화면이 실제 소비하는 토큰만 주입한다: `--primary`(500)·`--primary-hover`(600·버튼 hover 소비)·`--ring`(500)·`--radius`(rem)·`--font-size-base`(px·`html` 소비 규칙 additive 추가). 死메타0=주입 토큰 전부 소비처 있음 + 입력값(파생·프리셋 해석)을 leaf 단위 테스트로 고정.
> 관련: [0017 프론트엔드 도입·토큰](0017-frontend-introduction-tokens-wiring.md)·[0018 어드민 파운데이션](0018-admin-foundation-adoption.md) · CLAUDE.md §7.1(다크모드 YAGNI 보류 — 이 ADR이 해제)

## 맥락

vben(vue-vben-admin)의 UI/UX 전면 이식(스펙 §0)의 토대. 현 metaframe 토큰(`packages/web/src/styles/tokens.css`)은 **HEX 값·다크모드 없음·정적**이다. vben은 **HSL 채널 토큰 + 1색→11단계 자동 파생 + 런타임 주입 + 14 프리셋 + light/dark/auto**의 동적 테마 시스템을 가진다(스펙 §1.1 실측). vben과 같은 토대(Reka-UI/Radix + Tailwind v4 + CSS변수)라 포팅이 성립한다. CLAUDE.md §7.1은 "다크모드·애니메이션 YAGNI 보류"였으나 이 작업이 그 해제 근거다(사용자 지시).

## 결정

### 1. 토큰 색 포맷 HEX → HSL 채널 (s1)
- `tokens.css`의 색 변수를 `H S% L%` 채널 포맷(`hsl()` 래퍼 없이)으로 전환 — 알파 합성·파생·동적 주입이 채널 포맷에서만 깔끔히 된다.
- `@theme inline` 매핑을 `--color-x: hsl(var(--x))` 래핑으로 배선(Tailwind v4가 `bg-primary` 등 유틸리티 생성). **유틸리티 이름은 보존**(소비측 `bg-primary`/`text-foreground` 불변).
- 기본 primary = vben `default` 값 `212 100% 45%`(현 #2563eb 대체). 의미색(success/warning/destructive)·중립·base 토큰을 vben 실측값(스펙 §1.1)으로 확장(background-deep·accent 변이·sidebar/header·overlay·input-placeholder 등).
- **`.dark` 블록 신설** — 같은 변수 전부 다크값 재정의. 선택자 = `.dark` 클래스 + `[data-theme='...']` 속성 병행(프리셋별 override 수용).

### 2. 색 파생: theme-colors + @ctrl/tinycolor (s2)
- 1색(예 primary)에서 50~950 11단계를 `theme-colors`의 `getColors(hex)`로 파생, `@ctrl/tinycolor`로 hex↔HSL 변환(round) → `--{name}-{50..950}` CSS 변수 주입. semantic 4종(primary·success·warning·destructive) 각각 파생.
- **의존성 2 추가 정당화(§3.20)**: `theme-colors`(1색→팔레트·표준 라이브러리로 대체 불가·작음)·`@ctrl/tinycolor`(색 변환·직접 구현 시 HSL 반올림·감마 오류 위험). vben이 동일 조합을 검증함(재사용). L2 전체 전파를 감안해도 색 시스템 핵심이라 정당. tinycolor2 대신 `@ctrl/tinycolor`(vben과 동일·타입 내장).

### 3. 런타임 주입 (s2)
- `document.documentElement.style.setProperty(...)`로 토큰·파생 11단계를 주입 — **리렌더 0**(CSS 변수 변경만). `.dark` 클래스 토글·`data-theme` 속성 set·`--radius`/`--font-size-base` set. 다크 시 프리셋 `darkPrimaryColor` 우선.
- 클라 전용(`'use client'`) — `next/headers` 값 import 금지(I-48 게이트). 초기값은 인라인 스크립트로 FOUC 방지(localStorage 즉시 적용).

### 4. 다크모드 light/dark/auto (s2)
- `mode: 'light'|'dark'|'auto'`. auto = `matchMedia('(prefers-color-scheme: dark)')` 추종(리스너로 변경 반영). `isDarkTheme()` 단일 판정.

### 5. 프리퍼런스 스토어 (s2)
- 전체 Preferences(theme·sidebar·header·tabbar·navigation·breadcrumb·widget·transition…) 객체를 React 컨텍스트 + localStorage(`{namespace}-preferences`·JSON·150ms debounce)로. theme 필드 = builtinType·colorPrimary·colorDestructive·colorSuccess·colorWarning·mode·radius·fontSize·semiDark*. **L1 단일 출처**(§3.5·§7.1) — 화면은 스토어만 읽고 토큰은 스토어가 주입.
- 소비측(L2) 재정의 = 스토어 기본값 + props override(§8.4) — 셸 브랜딩 관용구 연장.

### 6. 14 프리셋 + 커스텀 (s2·s3)
- 빌트인 14(default·violet·pink·yellow·sky-blue·green·zinc·deep-green·deep-blue·orange·rose·neutral·slate·gray) primary HSL을 vben 실측값으로 고정 + custom(컬러피커). 일부 프리셋의 라이트/다크 override 블록도 이식. 분기 아닌 **데이터(프리셋 테이블)**로 — 새 프리셋 = 행 추가(§3.2).

## 死메타 금지
프리셋/모드/radius/폰트를 바꾸면 **전 화면이 즉시 반영**돼야 한다(설정 칸만 만들고 미적용 금지). s3 드로어 컨트롤은 실제 엔진을 구동해야 게이트 통과.

## 공개 계약(§8.3) — 호환 절차
- **왜 바꾸나**: vben UI/UX 동형 이식의 토대(동적 테마·다크). HEX 정적 토큰으로는 1색 파생·런타임 프리셋·다크가 불가.
- **영향 범위**: `tokens.css`(web 디자인 토큰 단일 출처)의 **색 값·포맷(HEX→HSL)·기본 테마값·다크 토큰·base 토큰 확장**. 유틸리티 이름(bg-primary 등)은 보존이라 소비 화면 코드 변경 불필요. **단 raw hex를 직접 박은 소비 코드(있다면 §7.1 위반)·다크 미대응 커스텀 색은 영향**.
- **L2 이전 방법**: ① 토큰 유틸리티(bg-primary·text-muted-foreground)만 쓰면 무변경. ② raw hex 박은 곳이 있으면 토큰 유틸로 교체. ③ 다크 대응이 필요하면 의미 토큰만 사용(자동 다크). ④ 테마 엔진/드로어는 opt-in(스토어 Provider 미장착 시 정적 기본 토큰 = 현행 동작 파리티).
- **L2 통보**: 0076~0079 + tokens 변경을 별도 묶음으로 통보 준비(실제 발송 사용자 지시 후). 안내 문구 도메인 중립([[l2-memo-domain-neutral]]).
- **깨지 않는 길 우선**: 엔진은 opt-in(Provider 없으면 정적 토큰=파리티)·유틸리티 이름 보존·기본값만 시각 변경.

## 기각
- **HEX 유지 + 별도 다크 파일**: 1색 파생·런타임 프리셋이 불가(채널 포맷 필수). vben 검증 조합을 버릴 이유 없음.
- **직접 색 파생 구현**: HSL 반올림·팔레트 곡선 재발명·버그 위험. theme-colors가 표준.
- **tinycolor2(구)**: 타입 분리·미유지. `@ctrl/tinycolor`가 vben과 동일·타입 내장.
- **CSS-in-JS 테마**: Tailwind v4 + CSS변수가 이미 토대(§7.1)·리렌더0 주입이 더 단순.
