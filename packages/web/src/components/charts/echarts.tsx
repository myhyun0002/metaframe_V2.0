'use client';

import * as React from 'react';
import type { EChartsOption } from 'echarts';
import { echarts } from '@metaframe/web/components/charts/echarts-core';

/**
 * ECharts 래퍼 — 차트 한 장을 그리는 클라 전용 컴포넌트(div + ref). 옵션을 받아 그리고, 컨테이너 크기 변화에
 * 맞춰 리사이즈하며, 다크/라이트 전환에 색을 맞춘다. 차트는 canvas/DOM 의존이라 서버 렌더가 불가능해
 * `'use client'` 전용이다 — 서버 전용 모듈(next/headers 등)을 값으로 import 하지 않는다(RSC 경계).
 * 운영: 마운트 시 init, 옵션이 바뀌면 setOption(notMerge), 언마운트 시 dispose. 데이터는 호출측이 props 로 넣는다.
 */

// 시안 차트 팔레트 토큰 — 이 순서로 차트 계열 색이 돈다(primary·teal·violet·cyan·info·시안 도넛 순서). canvas 는
// CSS 변수를 못 읽어, 런타임에 getComputedStyle 로 HSL 채널 토큰을 읽어 hsl() 문자열로 만들어 옵션에 주입한다(테마/다크 추종).
const PALETTE_TOKENS = ['--primary', '--teal', '--violet', '--cyan', '--info'];

/** 현재 테마의 차트 팔레트(hsl 문자열 배열)를 토큰에서 읽어 만든다 — 다크/프리셋 전환마다 다시 읽힌다. */
function readChartPalette(): string[] {
  if (typeof window === 'undefined') return [];
  const style = getComputedStyle(document.documentElement);
  return PALETTE_TOKENS.map((token) => {
    const channels = style.getPropertyValue(token).trim(); // 예: "218 100% 65%"
    return channels ? `hsl(${channels})` : '';
  }).filter(Boolean);
}

/** documentElement 의 `.dark` 클래스를 구독해 다크 여부를 돌려준다 — 테마 엔진(별도 슬라이스) 비의존이라 어떤 셸에서도 동작. */
function useIsDark(): boolean {
  const [dark, setDark] = React.useState(false);
  React.useEffect(() => {
    const root = document.documentElement;
    const read = () => setDark(root.classList.contains('dark'));
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

export function EchartsUI({
  option,
  height = '300px',
  width = '100%',
  className,
}: {
  option: EChartsOption;
  height?: string;
  width?: string;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const chartRef = React.useRef<ReturnType<typeof echarts.init> | null>(null);
  const isDark = useIsDark();

  // 마운트 시 한 번 init + 컨테이너 리사이즈 추종. 옵션·다크는 아래 effect 가 setOption 으로 반영한다.
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const chart = echarts.init(el);
    chartRef.current = chart;
    const resizeObserver = new ResizeObserver(() => chart.resize());
    resizeObserver.observe(el);
    return () => {
      resizeObserver.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  // 옵션 또는 다크 여부가 바뀌면 다시 그린다. 배경은 투명(셸 카드 위에 얹힘)·축/범례 텍스트는 다크/라이트로 맞춘다.
  // canvas 는 CSS 변수를 못 읽어, 시안 팔레트를 토큰에서 읽어 색 사이클로 주입한다(계열이 자체 색을 안 주면 이 순서로 돈다).
  React.useEffect(() => {
    const palette = readChartPalette();
    chartRef.current?.setOption(
      {
        darkMode: isDark,
        backgroundColor: 'transparent',
        textStyle: { color: isDark ? '#a1a1aa' : '#52525b' },
        ...(palette.length > 0 ? { color: palette } : {}),
        ...option,
      },
      true,
    );
  }, [option, isDark]);

  return <div ref={ref} className={className} style={{ height, width }} />;
}
