'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@metaframe/web/components/ui/card';
import { Checkbox } from '@metaframe/web/components/ui/checkbox';
import { cn } from '@metaframe/web/lib/utils';

/** 할 일 한 줄 — 제목·설명·날짜·완료 여부. 데이터는 소비 앱이 공급(도메인 중립). */
export interface TodoItem {
  title: string;
  content: string;
  date: string;
  completed: boolean;
}

/**
 * 워크벤치 할 일 — 체크박스로 완료를 토글하는 할 일 목록 카드(이식 원본 동형). 완료 항목은 취소선+흐리게.
 * 토글은 화면 안 로컬 상태로만 동작한다(데모/표시용 — 서버 영속은 소비 앱이 핸들러로 확장).
 */
export function WorkbenchTodo({ title, items: initial }: { title: string; items: TodoItem[] }) {
  const [items, setItems] = React.useState(initial);
  const toggle = (index: number) =>
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, completed: !it.completed } : it)));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="w-full divide-y divide-border">
          {items.map((item, index) => (
            <li
              key={item.title}
              className={cn(
                'flex cursor-pointer justify-between gap-x-6 py-4',
                item.completed && 'line-through opacity-60',
              )}
            >
              <div className="flex min-w-0 items-center gap-x-4">
                <Checkbox checked={item.completed} onCheckedChange={() => toggle(index)} />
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
