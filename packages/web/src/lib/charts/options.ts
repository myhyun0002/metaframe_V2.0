import type { EChartsOption } from 'echarts';

/**
 * 차트 옵션 빌더 — 대시보드가 쓰는 5가지 차트(area·bar·radar·donut·rose)의 ECharts 옵션을 데이터로부터 만든다.
 *
 * 역할: 차트의 "모양"(축·격자·범례·툴팁·애니·색·반지름)을 한 곳에 고정하고, "데이터"(라벨·숫자)는 인자로만 받는다.
 * 그래서 모양은 프레임워크가 책임지고(이식 원본과 동일 수치) 데이터는 소비 앱이 도메인에 맞게 공급한다(도메인 중립).
 * 색 팔레트·반지름·애니 수치는 차트 시각 규약이라 토큰이 아닌 이름 붙은 상수로 둔다(canvas 는 CSS 변수를 못 읽음).
 * 운영: 순수 함수 — 같은 입력이면 같은 옵션. donut/rose 는 진입 애니에 난수 지연을 써 클라에서만 호출한다(함수 옵션).
 */

/** 차트 공통 색 팔레트 — 파이/도넛/로즈 조각과 레이더 계열 색. 시안 도넛 팔레트(primary·teal·violet·cyan) 순서와 일치.
 *  canvas 가 CSS 변수를 못 읽는 명시 색 사용처용 정적 폴백이고, 계열이 색을 안 주면 EchartsUI 가 토큰을 읽어 주입한다(테마 추종). */
export const CHART_PALETTE = ['#2F6BFF', '#14B8A6', '#7B2DF5', '#22D3EE'];

/** 면적(라인+면) 차트의 한 계열 — 이름·색·시계열 값. */
export interface AreaSeries {
  name: string;
  color: string;
  data: number[];
}

/** 면적 차트 — 부드러운 라인 + 반투명 채움. 여러 계열을 한 격자에 겹쳐 추세를 본다. */
export function areaChartOption(categories: string[], series: AreaSeries[]): EChartsOption {
  return {
    grid: { bottom: 0, containLabel: true, left: '1%', right: '1%', top: '2%' },
    tooltip: { trigger: 'axis', axisPointer: { lineStyle: { color: '#019680', width: 1 } } },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      axisTick: { show: false },
      splitLine: { show: true, lineStyle: { type: 'solid', width: 1 } },
      data: categories,
    },
    yAxis: [{ type: 'value', axisTick: { show: false }, splitArea: { show: true } }],
    series: series.map((s) => ({
      name: s.name,
      type: 'line',
      smooth: true,
      areaStyle: {},
      itemStyle: { color: s.color },
      data: s.data,
    })),
  };
}

/** 막대 차트 — 카테고리별 단일 계열. 막대 폭 상한을 둬 넓은 화면에서 과대 확장을 막는다. */
export function barChartOption(categories: string[], data: number[]): EChartsOption {
  return {
    grid: { bottom: 0, containLabel: true, left: '1%', right: '1%', top: '2%' },
    tooltip: { trigger: 'axis', axisPointer: { lineStyle: { width: 1 } } },
    xAxis: { type: 'category', data: categories },
    yAxis: { type: 'value' },
    series: [{ type: 'bar', barMaxWidth: 80, itemStyle: { color: CHART_PALETTE[0] }, data }],
  };
}

/** 레이더 축 한 개 — 이름과 (선택) 최댓값. */
export interface RadarIndicator {
  name: string;
  max?: number;
}

/** 레이더 한 계열 — 이름·색·축별 값. */
export interface RadarSeries {
  name: string;
  color: string;
  value: number[];
}

/** 레이더 차트 — 다축 비교. 채움에 옅은 그림자를 줘 계열을 떼어 보이게 한다. */
export function radarChartOption(indicators: RadarIndicator[], series: RadarSeries[]): EChartsOption {
  return {
    legend: { bottom: 0, data: series.map((s) => s.name) },
    tooltip: {},
    radar: { radius: '60%', splitNumber: 8, indicator: indicators },
    series: [
      {
        type: 'radar',
        symbolSize: 0,
        itemStyle: { borderRadius: 10, borderWidth: 2 },
        areaStyle: {
          opacity: 1,
          shadowBlur: 0,
          shadowColor: 'rgba(0,0,0,.2)',
          shadowOffsetX: 0,
          shadowOffsetY: 10,
        },
        data: series.map((s) => ({ name: s.name, value: s.value, itemStyle: { color: s.color } })),
      },
    ],
  };
}

/** 파이 조각 한 개 — 이름과 값. donut·rose 공용. */
export interface PieItem {
  name: string;
  value: number;
}

/** 도넛 차트 — 가운데가 빈 파이. 조각 모서리를 둥글려 부드럽게, 강조 시 가운데 라벨을 띄운다. */
export function donutChartOption(items: PieItem[]): EChartsOption {
  return {
    legend: { bottom: '2%', left: 'center' },
    tooltip: { trigger: 'item' },
    color: CHART_PALETTE,
    series: [
      {
        type: 'pie',
        radius: ['40%', '65%'],
        itemStyle: { borderRadius: 10, borderWidth: 2 },
        label: { show: false, position: 'center' },
        labelLine: { show: false },
        avoidLabelOverlap: false,
        emphasis: { label: { show: true, fontSize: 12, fontWeight: 'bold' } },
        animationType: 'scale',
        animationEasing: 'exponentialInOut',
        animationDelay: () => Math.random() * 100,
        data: items,
      },
    ],
  };
}

/** 꽉 찬 파이 차트 — 가운데 구멍 없는 원형 비중(시안 Category Share 의 conic 대응). 하단 범례 동반. */
export function pieChartOption(items: PieItem[]): EChartsOption {
  return {
    legend: { bottom: '2%', left: 'center' },
    tooltip: { trigger: 'item' },
    color: CHART_PALETTE,
    series: [
      {
        type: 'pie',
        radius: '68%',
        center: ['50%', '46%'],
        label: { show: false },
        labelLine: { show: false },
        emphasis: { label: { show: true, fontSize: 12, fontWeight: 'bold' } },
        animationType: 'scale',
        animationEasing: 'exponentialInOut',
        animationDelay: () => Math.random() * 100,
        data: items,
      },
    ],
  };
}

/** 로즈(남정원) 차트 — 값이 클수록 반지름이 큰 파이. 값 오름차순으로 정렬해 꽃잎처럼 퍼지게 한다. */
export function roseChartOption(items: PieItem[]): EChartsOption {
  return {
    tooltip: { trigger: 'item' },
    color: CHART_PALETTE,
    series: [
      {
        type: 'pie',
        radius: '80%',
        roseType: 'radius',
        center: ['50%', '50%'],
        animationType: 'scale',
        animationEasing: 'exponentialInOut',
        animationDelay: () => Math.random() * 400,
        data: [...items].sort((a, b) => a.value - b.value),
      },
    ],
  };
}
