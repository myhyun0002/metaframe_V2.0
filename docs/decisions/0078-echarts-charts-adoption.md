# 0078 — ECharts 대시보드·차트 도입 (도메인 중립 데모)

> 상태: 구현 완료(s8 — Analysis 대시보드 + Workbench·5 series 실렌더·도메인 중립) · 날짜: 2026-06-13
> 스펙: [2026-06-13 vben UI/UX 이식](../specs/2026-06-13-vben-uiux-port.md) §1.6·§3(s8)·§4
>
> **구현 결과(s8)**: `echarts` **6.1.0**(이식 원본 동일) = `@metaframe/web` 의 **dependency 로 확정**(peer 아님 — echarts 는 순수 JS·React/싱글톤 제약 0·버전 분기 무의미·L1 이 차트 모양 책임). react·next 만 peer 유지. L1 추가물: `components/charts/echarts-core`(트리셰이킹 등록)·`echarts`(클라 래퍼·RSC 경계·다크 MutationObserver 연동)·`lib/charts/options`(5 series 빌더·순수)·`components/dashboard/*`(CountTo·AnalysisOverview·AnalysisChartCard·AnalysisChartsTabs·workbench 5종). 데이터는 `apps/demo` 가 공급(데모 /dashboard=Analysis·/workspace=Workbench·도메인 중립 영문 라벨·중립 숫자·L1 비침투). 死메타0=5 series 실렌더+다크 연동·CountTo/Todo 토글 실동작. 게이트(build·test 280·test:it 230·depcruise·dist·web .mjs 98·demo:check) green.

## 맥락

vben의 대시보드(Analytics·Workspace)는 ECharts v6 기반 차트를 쓴다(스펙 §1.6 실측) — 통계카드 4·트래픽 area+line 듀얼Y·월방문 bar·radar·donut pie·rose pie(5 series 타입). 래퍼 `EchartsUI`(div+ref) + `useEcharts()` 훅(`renderEcharts(option)`). 현 metaframe엔 차트가 없다. 이식 요구(스펙 §0)는 **레이아웃·차트 타입·색·애니는 동일·데이터는 도메인 중립**.

## 결정

### 1. ECharts 도입 + 클라 전용 래퍼 (s8)
- `echarts` v6 도입. **의존성 1 정당화(§3.20)**: 차트는 표준 라이브러리·직접 구현 비현실적·vben과 동일 버전(검증). L2 전파 감안해도 대시보드 필수. mini 사용처 없음(필요 시 동일 래퍼 재사용).
- 래퍼 = `'use client'` 컴포넌트(div+ref·height/width props) + `useEcharts` 훅(`echarts.init` in effect·`setOption`·resize observer·다크 토글 연동). **RSC 경계**: 차트는 클라 전용 — `next/headers` 값 import 금지(I-48 게이트·next build 검증).
- 등록 차트 = Bar·Line·Pie·Radar + Grid/Legend/Tooltip/Title/Dataset/Transform·CanvasRenderer(vben 동형·번들 최소).

### 2. 대시보드 컴포넌트 = vben 레이아웃 그대로 (s8)
- AnalysisOverview(4 통계카드 grid 1/2/4·CountTo 애니 숫자+아이콘·총계)·AnalysisChartCard(제목+차트 슬롯)·AnalysisChartsTabs(탭 차트)·Workbench(header·project·quick-nav·todo·trends). shadcn Card/Tabs 위에 조립.
- 5 series(area/bar/radar/donut/rose) ECharts option을 vben값(색 `#5ab1ef·#b6a2de·#67e0e3·#2ec7c9`·radius·animation)으로 이식.

### 3. ★도메인 중립 (게이트·§8.1·§4)
- vben 콘텐츠(用户量/访问量/下载量/使用量·중국어 라벨·프로젝트 인용·날씨·활동 피드)는 **0 유입** → 범용 데모(Users/Visits/Downloads/Activity·영문 중립 라벨·중립 숫자). 차트 데이터는 `apps/demo` 시드/메타로 공급, **L1은 컴포넌트·래퍼만**(데이터 비침투). 모양은 100% 동일.

## 死메타 금지
차트가 실제로 렌더되고 테마(다크/프리셋)와 연동돼야 한다(빈 차트·미연동 금지). 데모 시각 검증.

## 공개 계약(§8.3)
ECharts 래퍼·대시보드 컴포넌트는 `@metaframe/web` **순수 추가(additive)** — 소비측 0 변경. L2 통보 묶음(0076~0079) 합류. echarts 의존성은 web peer/dep 판정을 s8에서 실측(react·next는 peer 유지·§3.20).

## 기각
- **Recharts/visx**: vben과 다른 차트 → 모양·옵션 비동형(이식이 재구현이 됨). ECharts가 vben 동형·검증.
- **차트 데이터를 L1에 하드코딩**: §8.1 위반(도메인 색). 데모 시드/메타가 공급.
- **SSR 차트**: ECharts는 DOM/canvas 의존 — 클라 전용이 단순·정합(RSC 경계).
