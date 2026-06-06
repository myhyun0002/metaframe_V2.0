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
          background: 'var(--popover)',
          color: 'var(--popover-foreground)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          fontFamily: 'var(--font-sans)',
        },
      }}
    />
  );
}
