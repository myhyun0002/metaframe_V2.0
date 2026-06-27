import type { Metadata } from 'next';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import './globals.css';
import { Toaster } from '@metaframe/web/components/ui/sonner';
import { ThemeProvider } from '@metaframe/web/lib/theme/theme-provider';
import { ThemeScript } from '@metaframe/web/lib/theme/theme-script';
import { LayoutProvider } from '@metaframe/web/lib/layout';
import { messages } from '@/lib/messages';

/**
 * 루트 레이아웃 — 모든 화면이 공유하는 최상위 셸.
 *
 * 역할: <html>/<body> 골격·전역 스타일(globals.css 토큰)·메타데이터(제목·favicon·lang=ko)를 한 곳에서
 * 입히고, 토스트 컨테이너(Toaster)를 한 번만 마운트한다(어디서든 toast 호출 가능). 폰트(Pretendard)는
 * globals.css 의 토큰 단일 출처를 따른다. 동적 테마는 ThemeProvider(런타임 CSS 변수 주입)로 전 화면을
 * 감싸고, ThemeScript 가 하이드레이션 전에 저장된 다크/둥근/폰트를 박아 깜빡임을 막는다.
 * 운영: 앱의 모든 페이지(셸·404 포함)가 이 레이아웃 안에서 렌더된다. 테마는 localStorage 단일 출처라
 * 새로고침해도 유지된다.
 */
export const metadata: Metadata = {
  title: { default: messages.app.name, template: `%s · ${messages.app.name}` },
  description: '메타 주도 어드민 프레임워크의 화면 검증 하니스',
  icons: { icon: '/icon.svg' },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // suppressHydrationWarning: ThemeScript 가 하이드레이션 전에 <html> 의 data-theme·style(둥근/폰트)을
  // 박으므로 서버 HTML 과 속성이 달라진다(의도된 FOUC 방지). 이 노드의 속성 불일치 경고만 끈다(자식 영향 0).
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* Pretendard 웹폰트 — <head> 에서 직접 로드한다. tokens.css 의 @import 는 Tailwind 번들에서 다른
            규칙 뒤로 밀려(CSS @import 는 모든 규칙보다 앞에 와야 유효) 브라우저가 무시하므로, 폰트 파일
            로드는 호스트가 책임진다(폰트 패밀리 변수 --font-sans 는 tokens.css 가 단일 출처로 소유). */}
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/variable/pretendardvariable.min.css"
        />
        <ThemeScript />
      </head>
      <body className="min-h-screen bg-background text-foreground">
        <ThemeProvider>
          <LayoutProvider>
            <NuqsAdapter>{children}</NuqsAdapter>
            <Toaster />
          </LayoutProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
