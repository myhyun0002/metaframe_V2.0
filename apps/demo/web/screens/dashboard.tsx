'use client';

import { AnalysisOverview } from '@metaframe/web/components/dashboard/analysis-overview';
import type { OverviewItem } from '@metaframe/web/components/dashboard/analysis-overview';
import { AnalysisChartsTabs } from '@metaframe/web/components/dashboard/analysis-charts-tabs';
import { AnalysisChartCard } from '@metaframe/web/components/dashboard/analysis-chart-card';
import { EchartsUI } from '@metaframe/web/components/charts/echarts';
import {
  areaChartOption,
  barChartOption,
  donutChartOption,
  pieChartOption,
  radarChartOption,
} from '@metaframe/web/lib/charts/options';

/**
 * 데모 대시보드 커스텀 화면 — 메뉴 메타의 template='dashboard' 가 pageMap 으로 찾아 렌더하는 화면(클라).
 *
 * 역할: L1 의 대시보드 컴포넌트(통계카드·차트 탭·차트 카드)와 ECharts 래퍼를 조립해, 어드민 첫 화면다운
 * 분석 대시보드를 보여준다. **모양·차트 타입·색·애니는 이식 원본과 동일**하고, **데이터(라벨·숫자)는 이 파일이
 * 공급하는 도메인 중립 데모값**이다 — L1 은 컴포넌트/래퍼만 갖고 데이터는 모른다(§8.1 경계).
 * 차트 옵션은 진입 애니에 함수(난수 지연)를 써 서버 직렬화가 불가하므로 화면 전체를 클라로 둔다.
 * 운영: 정적 데모 데이터라 백엔드 없이도 차트가 뜬다. 실제 서비스는 자기 데이터를 같은 컴포넌트에 공급한다.
 */

// 4 통계카드 — 범용 지표(도메인 무색). 실제 서비스는 자기 KPI 로 바꾼다.
const OVERVIEW: OverviewItem[] = [
  { title: 'Users', value: 2000, icon: 'users', totalTitle: 'Total Users', totalValue: 120000 },
  { title: 'Visits', value: 20000, icon: 'eye', totalTitle: 'Total Visits', totalValue: 500000 },
  { title: 'Downloads', value: 8000, icon: 'download', totalTitle: 'Total Downloads', totalValue: 120000 },
  { title: 'Activity', value: 5000, icon: 'activity', totalTitle: 'Total Activity', totalValue: 50000 },
];

// 면적 차트(추세) — 시간대별 두 계열. 색은 이식 원본 팔레트.
const HOURS = ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00'];
const TREND_OPTION = areaChartOption(HOURS, [
  { name: 'Inbound', color: '#5ab1ef', data: [120, 2000, 6000, 16000, 33000, 42000, 38000, 21000] },
  { name: 'Outbound', color: '#019680', data: [60, 900, 2400, 7200, 12000, 18000, 14000, 8000] },
]);

// 막대 차트(월 방문) — 12개월 단일 계열.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const VISITS_OPTION = barChartOption(
  MONTHS,
  [3000, 2000, 3300, 5000, 3200, 4200, 3200, 4800, 4100, 5200, 3900, 4600],
);

// 레이더 차트(채널 비교) — 6축 두 계열. 색은 시안 팔레트(blue·violet).
const RADAR_OPTION = radarChartOption(
  [
    { name: 'Web' },
    { name: 'Other' },
    { name: 'API' },
    { name: 'Email' },
    { name: 'Tablet' },
    { name: 'Mobile' },
  ],
  [
    { name: 'Visits', color: '#4C8DFF', value: [90, 50, 40, 60, 86, 50] },
    { name: 'Trend', color: '#7B2DF5', value: [70, 75, 20, 40, 70, 76] },
  ],
);

// 도넛 차트(유입 채널 구성) — 시안 범례(Direct/Search/Social/Referral/Other).
const SOURCE_OPTION = donutChartOption([
  { name: 'Direct', value: 30 },
  { name: 'Search', value: 22 },
  { name: 'Social', value: 20 },
  { name: 'Referral', value: 16 },
  { name: 'Other', value: 12 },
]);

// 꽉 찬 파이(카테고리 비중) — 시안 Category Share 의 conic 대응.
const CATEGORY_OPTION = pieChartOption([
  { name: 'Category A', value: 42 },
  { name: 'Category B', value: 20 },
  { name: 'Category C', value: 18 },
  { name: 'Category D', value: 20 },
]);

export default function DashboardScreen() {
  return (
    <div className="flex flex-col gap-[18px] overflow-auto">
      <AnalysisOverview items={OVERVIEW} />

      <AnalysisChartsTabs
        tabs={[
          {
            value: 'trends',
            label: 'Traffic Trends',
            content: <EchartsUI option={TREND_OPTION} height="360px" />,
          },
          {
            value: 'visits',
            label: 'Monthly Visits',
            content: <EchartsUI option={VISITS_OPTION} height="360px" />,
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-3">
        <AnalysisChartCard title="Channels">
          <EchartsUI option={RADAR_OPTION} />
        </AnalysisChartCard>
        <AnalysisChartCard title="Visit Source">
          <EchartsUI option={SOURCE_OPTION} />
        </AnalysisChartCard>
        <AnalysisChartCard title="Category Share">
          <EchartsUI option={CATEGORY_OPTION} />
        </AnalysisChartCard>
      </div>
    </div>
  );
}
