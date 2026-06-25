'use client';

import * as React from 'react';
import { Bell } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@metaframe/web/components/ui/popover';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/** 알림 한 건 — 제목·내용·시각·읽음 여부. 데이터는 소비 앱이 공급(도메인 중립·L1 비침투). */
export interface NotificationItem {
  id: string;
  title: string;
  content: string;
  date: string;
  read: boolean;
}

/**
 * 알림 벨 — 헤더의 알림 위젯. 안 읽은 알림 수를 점 배지로 알리고, 누르면 팝오버로 알림 목록을 펼친다.
 *
 * 역할: 알림 목록(props)을 받아 보여주고, 항목 클릭=읽음·[모두 읽음]·[모두 지우기]를 로컬 상태로 처리한다.
 * 데이터·영속(서버 알림)은 소비 앱이 공급/확장한다 — L1 은 표시·읽음 상호작용만 책임진다. 빈 목록은
 * "읽을 알림이 없어요"로 명시한다(§7.5 빈 상태). 알림이 0건이면 호출측이 벨을 숨길 수 있다.
 */
export function NotificationBell({ items: initial }: { items: NotificationItem[] }) {
  const [items, setItems] = React.useState(initial);
  const unread = items.filter((it) => !it.read).length;

  const markRead = (id: string) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, read: true } : it)));
  const markAll = () => setItems((prev) => prev.map((it) => ({ ...it, read: true })));
  const clearAll = () => setItems([]);

  return (
    <Popover>
      <PopoverTrigger
        title={messages.widget.notifications}
        aria-label={messages.widget.notifications}
        className="relative flex h-[38px] w-[38px] items-center justify-center rounded-[11px] text-foreground/70 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bell className="h-[19px] w-[19px]" strokeWidth={2} />
        {/* 안 읽은 알림 — 코랄 닷(7px)에 흰 1.5px 테두리, 코랄 링을 퍼뜨리며 맥동(시안 헤더 알림) */}
        {unread > 0 && (
          <span className="absolute right-[9px] top-2 h-[7px] w-[7px] rounded-full border-[1.5px] border-background bg-alert animate-[pulseRing_2.2s_ease-in-out_infinite]" />
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <span className="text-sm font-semibold">{messages.widget.notifications}</span>
          {items.length > 0 && (
            <button
              type="button"
              onClick={markAll}
              className="text-xs text-primary transition-colors hover:text-primary-hover"
            >
              {messages.widget.markAllRead}
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {messages.widget.notificationsEmpty}
          </p>
        ) : (
          <>
            <ul className="max-h-80 divide-y divide-border overflow-y-auto">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => markRead(item.id)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent"
                  >
                    {/* 안 읽은 항목만 포인트 점으로 표시 — 읽으면 자리만 비워 정렬을 유지한다. */}
                    <span
                      className={cn(
                        'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                        item.read ? 'bg-transparent' : 'bg-primary',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {item.content}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">{item.date}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-border px-4 py-2 text-center">
              <button
                type="button"
                onClick={clearAll}
                className="text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                {messages.widget.clearAll}
              </button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
