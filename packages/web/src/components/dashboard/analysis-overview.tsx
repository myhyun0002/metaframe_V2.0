import * as React from 'react';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@metaframe/web/components/ui/card';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';
import { CountTo } from '@metaframe/web/components/dashboard/count-to';

/**
 * 분석 개요 통계카드 한 장의 데이터 — 제목·현재값·아이콘·총계 라벨/값. 라벨·숫자는 소비 앱이 공급(도메인 중립).
 */
export interface OverviewItem {
  title: string;
  value: number;
  icon: string;
  totalTitle: string;
  totalValue: number;
}

/**
 * 분석 개요 — 4장의 통계카드를 반응형 그리드(1→2→4열)로 깐다(이식 원본 AnalysisOverview 동형).
 * 각 카드는 제목·차오르는 현재값(CountTo)+아이콘·하단 총계로 구성된다. 데이터는 props 로만 받는다(L1 비침투).
 */
export function AnalysisOverview({ items }: { items: OverviewItem[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <Card key={item.title} interactive>
          <CardHeader>
            <CardTitle className="text-xl">{item.title}</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <CountTo endVal={item.value} className="text-xl" />
            <DynamicIcon name={item.icon} className="size-8 shrink-0 text-primary" />
          </CardContent>
          <CardFooter className="justify-between">
            <span className="text-muted-foreground">{item.totalTitle}</span>
            <CountTo endVal={item.totalValue} />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
