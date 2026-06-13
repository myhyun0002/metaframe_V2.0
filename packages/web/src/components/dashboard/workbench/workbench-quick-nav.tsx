import * as React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@metaframe/web/components/ui/card';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';
import { cn } from '@metaframe/web/lib/utils';

/** 퀵내비 한 칸 — 아이콘·라벨·(선택) 이동 경로. 색(iconColor)은 선택. 데이터는 소비 앱이 공급. */
export interface QuickNavItem {
  icon: string;
  iconColor?: string;
  title: string;
  href?: string;
}

/**
 * 워크벤치 퀵내비 — 자주 가는 화면으로 가는 아이콘 바로가기 3열 격자 카드(이식 원본 동형).
 * 각 칸은 hover 시 강조 배경으로 바뀐다. href 가 있으면 링크, 없으면 표시만. 데이터는 props 로만 받는다.
 */
export function WorkbenchQuickNav({ title, items }: { title: string; items: QuickNavItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap p-0">
        {items.map((item) => {
          const inner = (
            <>
              <span className={item.iconColor ? undefined : 'text-primary'} style={item.iconColor ? { color: item.iconColor } : undefined}>
                <DynamicIcon name={item.icon} className="size-7" />
              </span>
              <span className="mt-2 truncate text-sm">{item.title}</span>
            </>
          );
          const cls = cn(
            'flex w-1/3 cursor-pointer flex-col items-center justify-center border-t border-r border-border py-8 transition-colors hover:bg-accent',
          );
          return item.href ? (
            <Link key={item.title} href={item.href} className={cls}>
              {inner}
            </Link>
          ) : (
            <div key={item.title} className={cls}>
              {inner}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
