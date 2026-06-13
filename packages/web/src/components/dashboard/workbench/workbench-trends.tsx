import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@metaframe/web/components/ui/card';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';

/** 활동 피드 한 줄 — 아이콘 아바타·제목·설명·시각. 데이터는 소비 앱이 공급(도메인 중립). */
export interface TrendItem {
  icon: string;
  title: string;
  content: string;
  date: string;
}

/**
 * 워크벤치 활동 피드 — 최근 활동을 아바타+한 줄 설명+시각으로 쌓는 카드(이식 원본 동형).
 * 데이터는 props 로만 받는다(L1 비침투). 활동 출처·문구는 소비 앱이 정한다.
 */
export function WorkbenchTrends({ title, items }: { title: string; items: TrendItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="w-full divide-y divide-border">
          {items.map((item, index) => (
            <li key={index} className="flex justify-between gap-x-6 py-4">
              <div className="flex min-w-0 items-center gap-x-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <DynamicIcon name={item.icon} className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{item.content}</p>
                </div>
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">{item.date}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
