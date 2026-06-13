'use client';

import { Toaster as SonnerToaster } from 'sonner';

/**
 * 토스트 알림 컨테이너(sonner 래퍼) — 화면 우측 상단에서 슬라이드되는 일시적 피드백을 띄운다(§7.0 C·§7.5).
 * 셸 레이아웃에 한 번만 마운트하고, 어디서든 `toast(...)` 로 호출한다. 색·radius·폰트는 토큰을
 * 따르도록 CSS 변수로 묶는다(디자인 단일 출처 — 토스트만 다른 색이 되지 않게).
 */
export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      toastOptions={{
        style: {
          // 색 토큰은 HSL 채널(`H S% L%`)이라 hsl() 로 감싸야 한다(감싸지 않으면 무효값이라 토스트 색이 깨진다).
          background: 'hsl(var(--popover))',
          color: 'hsl(var(--popover-foreground))',
          border: '1px solid hsl(var(--border))',
          borderRadius: 'var(--radius)',
          fontFamily: 'var(--font-sans)',
        },
      }}
    />
  );
}
