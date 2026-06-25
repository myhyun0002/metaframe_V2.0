'use client';

import * as React from 'react';
import { Maximize, Minimize } from 'lucide-react';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 전체화면 토글 — 브라우저 전체화면을 켜고 끄는 헤더 위젯(셸 위젯·도메인 무관).
 *
 * 역할: Fullscreen API 로 문서 루트를 전체화면 전환한다. 전체화면 상태 변화를 구독해 아이콘(확대↔축소)을
 * 맞추므로, ESC 등으로 빠져나와도 표시가 어긋나지 않는다. 데이터 없이 자체로 동작한다.
 */
export function FullScreenToggle() {
  const [isFull, setIsFull] = React.useState(false);

  React.useEffect(() => {
    const onChange = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // 전체화면이면 빠져나오고, 아니면 문서 루트를 전체화면으로 — 브라우저가 거부하면 무시한다(권한·미지원).
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen().catch(() => {});
  };

  const label = isFull ? messages.widget.fullscreenExit : messages.widget.fullscreenEnter;
  return (
    <button
      type="button"
      onClick={toggle}
      title={label}
      aria-label={label}
      className="flex h-[38px] w-[38px] items-center justify-center rounded-[11px] text-foreground/70 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {isFull ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
    </button>
  );
}
