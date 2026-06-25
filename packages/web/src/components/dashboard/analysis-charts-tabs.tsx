'use client';

import * as React from 'react';
import { Card } from '@metaframe/web/components/ui/card';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 분석 차트 탭 한 장 — 탭 라벨과 그 탭이 보일 차트(또는 임의 노드). 데이터/차트는 호출측이 만든다(도메인 중립).
 */
export interface ChartTab {
  value: string;
  label: string;
  content: React.ReactNode;
}

/**
 * 분석 차트 탭 — 여러 차트를 한 카드 안에서 탭으로 갈아 보여준다(이식 원본 AnalysisChartsTabs 동형).
 * 탭 줄은 밑줄 인디케이터로 활성 탭을 표시하고, 활성 탭의 차트만 렌더한다. 의존성 없이 자체 탭 상태로 구동한다.
 */
export function AnalysisChartsTabs({ tabs }: { tabs: ChartTab[] }) {
  const [active, setActive] = React.useState(tabs[0]?.value);
  const current = tabs.find((t) => t.value === active) ?? tabs[0];

  return (
    <Card className="w-full px-6 pb-5 pt-5">
      <div className="flex items-center gap-6 border-b border-line-soft">
        {tabs.map((tab) => {
          const on = tab.value === active;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => setActive(tab.value)}
              className={cn(
                '-mb-px border-b-2 pb-3 text-sm transition-colors',
                on
                  ? 'border-primary font-bold text-primary'
                  : 'border-transparent font-semibold text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div className="pt-4">{current?.content}</div>
    </Card>
  );
}
