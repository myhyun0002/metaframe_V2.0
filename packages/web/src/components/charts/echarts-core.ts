/**
 * ECharts 모듈 등록 — 트리셰이킹된 `echarts/core` 에 대시보드가 실제로 쓰는 차트·컴포넌트·렌더러만 끼운다.
 *
 * 역할: 전체 echarts 번들 대신 Bar·Line·Pie·Radar 차트와 Grid/Legend/Tooltip/Title/Dataset/Transform
 * 컴포넌트, Label/UniversalTransition 기능, Canvas 렌더러만 골라 실어 번들을 최소화한다(이식 원본과 동일 조합).
 * 운영: import 사이드이펙트로 한 번 등록되고, 차트 래퍼(EchartsUI)가 이 echarts 인스턴스를 공유해 init·setOption 한다.
 * 서버/클라 무관한 순수 등록 모듈이지만, init 은 DOM 의존이라 클라 래퍼에서만 호출한다.
 */
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, RadarChart } from 'echarts/charts';
import {
  DatasetComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  TransformComponent,
} from 'echarts/components';
import { LabelLayout, UniversalTransition } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  RadarChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  TitleComponent,
  DatasetComponent,
  TransformComponent,
  LabelLayout,
  UniversalTransition,
  CanvasRenderer,
]);

export { echarts };
