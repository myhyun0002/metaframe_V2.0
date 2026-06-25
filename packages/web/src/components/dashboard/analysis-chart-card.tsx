import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@metaframe/web/components/ui/card';

/**
 * 분석 차트 카드 — 제목 헤더 + 차트 슬롯을 카드로 묶는 단순 컨테이너(이식 원본 AnalysisChartCard 동형).
 * 차트(children)는 호출측이 넣는다 — 카드는 제목·표면·간격만 책임진다.
 */
export function AnalysisChartCard({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="px-6 pb-2 pt-5">
        <CardTitle className="type-section">{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-6 pb-5">{children}</CardContent>
    </Card>
  );
}
