# 0118 — 웹 어드민 비주얼 고도화 v2: 시안 정렬·타이포 스케일 통일·DateRangePicker 신규

- 상태: 구현 완료(s1~s5·코드 게이트 green·데모 시각 픽셀 대조=사용자 §5.2) · 2026-06-25
- 관련 스펙: [2026-06-25-web-redesign-v2](../specs/2026-06-25-web-redesign-v2.md)
- 선행: [0017](0017-frontend-introduction-tokens-wiring.md)(토큰 도입) · [0076](0076-dynamic-theme-engine-and-dark-mode.md)(테마 엔진·다크) · [0111](0111-design-system-enhancement-tokens-and-micro-interactions.md)(motion·shadow 토큰·마이크로 인터랙션) · [0112](0112-soft-visual-tone-and-refined-motion.md)
- 시각 SSOT: `design_handoff_web_redesign/`(README §0~§7 + `Web Redesign v2.dc.html` + `Sample Shared Grid (component source).dc.html`)

## 맥락

기능은 완성됐으나(그리드·검색·셸·차트 다 동작) **비주얼·타이포·모션이 화면마다 제각각**이라 시안에 미달한다. 직독 실측: 타이포 스케일 토큰이 **전무**(폰트만·16px rem)해 화면별 폰트 크기/굵기가 흩어져 있고, 그리드엔 시각 노이즈인 **세로 구분선이 현존**하며, 사이드바 활성은 **솔리드 진파랑**(§7.3 "글자 뒤 큰 채움 솔리드 금지" 위반 톤), 듀얼먼스 **DateRangePicker 부재**(현재 날짜범위=텍스트 2칸), 시안의 행별 shimmer·104 빈상태·색별 호버 lift·로그인 오브/glowRing·차트 드로잉이 없다.

디자인 핸드오프(`design_handoff_web_redesign/`)가 8화면 픽셀 마크업으로 의도를 못 박았다 — **모든 목록/검색 화면이 단 하나의 공유 컴포넌트 세트를 동일하게 쓰고**, 색·radius·폰트·간격은 한 번만 정의(토큰)한다는 철학. metaframe 은 이미 단일 GridShell·토큰 단일 출처·테마 엔진을 갖춰 토대가 맞다 — 비주얼 레이어만 시안으로 교체하면 된다.

## 결정

정체성(**색·radius·폰트 = 테마 엔진 런타임 소유·사용자가 고름·불변**) 안에서, 시안을 **fidelity 우선**으로 정렬한다(재해석·장식 추가 금지):

1. **타이포 스케일 통일** — `tokens.css` 에 타이포 토큰(title·header·cell-key·cell-sub·label·meta·mono)을 additive 신설하고, 전 화면이 이 스케일만 쓴다(화면별 하드코딩 제거·死메타0=grep 증명·글자크기 슬라이더 실연동).
2. **공유 컴포넌트 8종 시안 정렬** — DataGrid(세로선 제거·헤더50/행60·헤더bg `--header-row`·행호버 `--row-hover`·체크박스 56px·인라인 편집 파란 보더+포커스링·인라인 select 팝오버)·SearchBar·Toolbar(색별 호버)·Pagination·ValuePickerModal·States(shimmer·104 빈상태)·Feedback(선택 바·코랄 확인·다크 토스트). **props 형상 불변=룩 교정(비파괴).**
3. **DateRangePicker(듀얼먼스) 신규** — 기존 `react-day-picker`(calendar.tsx) 위 `mode="range" numberOfMonths={2}` + 프리셋 컬럼·년월 드롭다운·범위 밴드·푸터 N일 칩 래퍼. **새 의존성 0.** 신규 공개 컴포넌트(additive). 기존 `dateRangePair` 2칸은 보존.
4. **신규 토큰 additive** — 시안 hex → `var(--token)` 매핑(accent 계열=테마 primary 파생·의미색[info/violet/teal/cyan/success]·중립[header-row/line-soft/field-line/row-hover/ink-2/ink-4]·호버 그림자[blue/coral/neutral]·brand-grad·keyframe 16종). 데모 **기본 프리셋**에만 시안값 정렬·`.dark` 양쪽 정의.
5. **화면 비주얼·모션** — 로그인(브랜드 그라데+오브+glowRing+sheen)·대시보드(블러 헤더·KPI countUp·차트 드로잉, **기존 ECharts 에 시안 팔레트만**)·워크스페이스(fadeUp/popIn). `prefers-reduced-motion` 존중.

색·radius·폰트 **값**은 건드리지 않는다(테마 엔진이 런타임 소유·사용자가 14프리셋+커스텀으로 선택·radius·글자크기 슬라이더 연동).

## 근거

- 시안 SSOT 철학 = §7.1 시각 자산 단일 출처(토큰·메시지·공통 컴포넌트 한 곳)와 정확히 일치.
- §7.3 미감(또렷·절제·둥근·여백·**큰 채움 솔리드 진파랑 금지**) — 사이드바 활성 솔리드→`--accent-weak` 틴트+좌바 정렬이 규칙과 정합.
- §7.5 즉각 피드백(모든 상호작용 반응) — 색별 호버 lift·포커스링·시머·토스트.
- §7.6 명시적 실패 안내 — 104 빈상태(무엇/왜/복구)·삭제 확인 3요소.
- 死메타0(§2) — 추가 토큰·컴포넌트는 전부 런타임 적용(설정 칸만 금지).
- §3.20 보수적 의존성 — DateRangePicker 는 기존 react-day-picker 재사용(새 의존성 0).

## 계약 (§8.3)

`@metaframe/web` 토큰·공개 컴포넌트 표면에 닿는다. **호환 불가 변경 0.**
- 신규 토큰(타이포·신규 색·호버 그림자·brand-grad·keyframe) = **additive**.
- 공통 컴포넌트(DataGrid·SearchBar·Toolbar·Pagination·ValuePickerModal·States·Feedback·AppShell·로그인·대시보드) 시각 변화 = **비파괴**(룩만 시안 정렬·props/형상/동작 불변).
- **DateRangePicker(듀얼먼스)** = **신규 공개 컴포넌트(additive)**. 검색바 날짜범위·필드타입에서 소비. `dateRangePair` 2칸 텍스트는 보존(계약 불변).
- 색·radius·폰트 토큰 **값** = 불변(테마 엔진 소유).
- **L2 통보**: 룩 갱신(소비 화면 코드 변경 0·DateRangePicker·신규 토큰만 신규 표면)·미발송 묶음(0111/0115)에 합류(사용자 지시 후).

## 대안과 기각

- **색/radius/폰트 값 변경**: 기각 — 테마 엔진이 런타임 소유, 사용자가 정한다. 시안 hex 박기는 테마/다크 파괴.
- **DateRangePicker 새 라이브러리 도입**(react-datepicker 등): 기각 — 기존 react-day-picker 가 range+다중 월 지원(§3.20 보수).
- **화면별 그리드/검색 컴포넌트 분리**: 기각 — 시안 철학(단일 공유 세트) 정면 위반. 단일 GridShell 유지.
- **행 높이 현행 유지(44/48)**: 검토 후 기각 — 사용자가 fidelity 우선(시안 50/60)로 확정.
- **ADR 4분할**(비주얼·컴포넌트·타이포·피커 각각): 기각 — 한 작업 단위·응집 높음. 1개 ADR 절 구분으로 충분.

## 슬라이스

s1 공유 그리드+검색바+툴바+페이지네이션+타이포 통일 · s2 DateRangePicker+ValuePickerModal · s3 States+Feedback · s4 셸 비주얼+호버 모션 · s5 대시보드 팔레트+로그인+워크스페이스. 슬라이스마다 死메타0·게이트 통과·demo-web(:4001) preview 시각 대조(§5.2). 구현은 `/next` s1 부터.
