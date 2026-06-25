'use client';

import { Toaster as SonnerToaster } from 'sonner';

/**
 * 토스트 알림 컨테이너(sonner 래퍼) — 화면 하단 중앙에서 떠오르는 일시적 피드백을 띄운다(§7.0 C·§7.5·시안 §4.8).
 * 셸 레이아웃에 한 번만 마운트하고, 어디서든 `toast(...)` 로 호출한다. 색·radius·폰트는 토큰을
 * 따르도록 CSS 변수로 묶는다(디자인 단일 출처 — 토스트만 다른 색이 되지 않게). 시안 룩=다크 pill
 * (foreground/background 반전·둥근 pill)로, 어두운 알약 위에 밝은 글자가 또렷이 뜬다.
 */
export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-center"
      toastOptions={{
        style: {
          // 다크 pill — foreground 를 배경으로, background 를 글자로 반전(라이트=어두운 알약·다크=밝은 알약).
          // 색 토큰은 HSL 채널이라 hsl() 로 감싸야 유효하다(안 감싸면 토스트 색이 깨진다).
          background: 'hsl(var(--foreground))',
          color: 'hsl(var(--background))',
          border: 'none',
          borderRadius: '9999px',
          fontFamily: 'var(--font-sans)',
        },
      }}
    />
  );
}
