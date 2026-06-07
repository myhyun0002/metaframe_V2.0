import type { Metadata } from 'next';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import './globals.css';
import { Toaster } from '@metaframe/web/components/ui/sonner';
import { messages } from '@/lib/messages';

/**
 * 루트 레이아웃 — 모든 화면이 공유하는 최상위 셸.
 *
 * 역할: <html>/<body> 골격·전역 스타일(globals.css 토큰)·메타데이터(제목·favicon·lang=ko)를 한 곳에서
 * 입히고, 토스트 컨테이너(Toaster)를 한 번만 마운트한다(어디서든 toast 호출 가능). 폰트(Pretendard)는
 * globals.css 의 토큰 단일 출처를 따른다.
 * 운영: 앱의 모든 페이지(셸·404 포함)가 이 레이아웃 안에서 렌더된다.
 */
export const metadata: Metadata = {
  title: { default: messages.app.name, template: `%s · ${messages.app.name}` },
  description: '메타 주도 어드민 프레임워크의 화면 검증 하니스',
  icons: { icon: '/icon.svg' },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-background text-foreground">
        <NuqsAdapter>{children}</NuqsAdapter>
        <Toaster />
      </body>
    </html>
  );
}
