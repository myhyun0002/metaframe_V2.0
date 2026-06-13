import * as React from 'react';
import { Card } from '@metaframe/web/components/ui/card';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';

/** 워크벤치 헤더의 통계 한 칸 — 라벨과 값(예: 할 일 2/10). 데이터는 소비 앱이 공급(도메인 중립). */
export interface WorkbenchStat {
  label: string;
  value: string;
}

/**
 * 워크벤치 헤더 — 아바타 + 인사말 + 우측 통계 묶음을 한 카드에 담는 작업공간 상단 배너(이식 원본 동형).
 * 아바타는 둥근 원에 아이콘으로 둔다. 인사·통계는 props 로만 받는다(L1 비침투).
 */
export function WorkbenchHeader({
  title,
  description,
  stats,
}: {
  title: string;
  description: string;
  stats: WorkbenchStat[];
}) {
  return (
    <Card className="flex flex-col p-4 py-6 lg:flex-row lg:items-center">
      <div className="flex size-20 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <DynamicIcon name="user" className="size-10" />
      </div>
      <div className="mt-4 flex flex-col justify-center lg:ml-6 lg:mt-0">
        <h1 className="text-md font-semibold md:text-xl">{title}</h1>
        <span className="mt-1 text-muted-foreground">{description}</span>
      </div>
      <div className="mt-4 flex flex-1 justify-end gap-10 md:gap-16 lg:mt-0">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col justify-center text-right">
            <span className="text-muted-foreground">{stat.label}</span>
            <span className="text-2xl">{stat.value}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
