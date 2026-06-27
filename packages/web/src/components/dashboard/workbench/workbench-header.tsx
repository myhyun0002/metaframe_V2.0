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
    <Card className="relative flex flex-col overflow-hidden rounded-[20px] p-7 lg:flex-row lg:items-center">
      {/* 배경 드리프트 오브(시안) — 은은한 포인트색 글로우가 천천히 떠다닌다. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-20 size-60 rounded-full bg-primary/[0.06] blur-3xl [animation:orbA_14s_ease-in-out_infinite]"
      />
      <div className="relative flex size-[72px] shrink-0 items-center justify-center rounded-full bg-primary-weak text-primary [animation:floatY_5s_ease-in-out_infinite]">
        <DynamicIcon name="user" className="size-9" />
      </div>
      <div className="relative mt-4 flex flex-col justify-center lg:ml-6 lg:mt-0">
        <h1 className="text-2xl font-extrabold tracking-[-0.025em]">{title}</h1>
        <span className="mt-1 text-[15px] text-muted-foreground">{description}</span>
      </div>
      <div className="relative mt-4 flex flex-1 justify-end gap-9 lg:mt-0">
        {stats.map((stat, i) => (
          <div key={stat.label} className="flex flex-col justify-center text-center">
            <span className="type-label text-muted-foreground">{stat.label}</span>
            {/* 값 색별(시안) — 둘째=포인트·셋째=바이올렛·나머지=잉크. 데모 스탯 순서(할일·프로젝트·팀)에 맞춘 강조. */}
            <span
              className={
                'mt-0.5 text-[26px] font-extrabold tracking-tight ' +
                (i === 1 ? 'text-primary' : i === 2 ? 'text-violet' : 'text-foreground')
              }
            >
              {stat.value}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
