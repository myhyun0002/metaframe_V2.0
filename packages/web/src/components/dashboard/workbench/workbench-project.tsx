import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@metaframe/web/components/ui/card';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';
import { cn } from '@metaframe/web/lib/utils';

/** 프로젝트 카드 한 칸 — 아이콘·제목·설명·그룹·날짜. 색(iconColor)은 선택(없으면 포인트색). 데이터는 소비 앱이 공급. */
export interface ProjectItem {
  icon: string;
  iconColor?: string;
  title: string;
  content: string;
  group: string;
  date: string;
}

/**
 * 워크벤치 프로젝트 — 프로젝트 항목들을 반응형 셀 그리드(1→2→3열)로 까는 카드(이식 원본 동형).
 * 각 셀은 상/우 테두리로 격자를 이루고 hover 시 살짝 떠오른다. 데이터는 props 로만 받는다(L1 비침투).
 */
export function WorkbenchProject({ title, items }: { title: string; items: ProjectItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap p-0">
        {items.map((item, index) => (
          <div
            key={item.title}
            className={cn(
              'group w-full cursor-pointer border-t border-r border-border p-4 transition-[box-shadow] duration-(--duration-base) ease-emphasized hover:shadow-md motion-reduce:transition-none md:w-1/2 lg:w-1/3',
              // 첫 줄(lg 3열 기준)은 상단 테두리를 빼고, 매 줄 끝 셀은 우측 테두리를 뺀다(겹선 정리).
              index < 3 && 'lg:border-t-0',
              index % 3 === 2 && 'lg:border-r-0',
            )}
          >
            <div className="flex items-center">
              <span className={item.iconColor ? undefined : 'text-primary'} style={item.iconColor ? { color: item.iconColor } : undefined}>
                <DynamicIcon name={item.icon} className="size-8" />
              </span>
              <span className="ml-4 text-lg font-medium">{item.title}</span>
            </div>
            <div className="mt-4 flex h-10 text-muted-foreground">{item.content}</div>
            <div className="flex justify-between text-muted-foreground">
              <span>{item.group}</span>
              <span>{item.date}</span>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
