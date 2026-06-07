import Link from 'next/link';
import { Button } from '@metaframe/web/components/ui/button';
import { messages } from '@/lib/messages';

/**
 * 404 화면 — 없는 경로로 들어왔을 때(§7.0 D).
 *
 * 역할: 막다른 길에서 "무슨 일·왜·이제 뭘"을 보여주고 홈(첫 화면)으로 돌아갈 길을 준다.
 * 침묵·빈 화면 금지(§7.6). App Router 가 매칭 실패 시 자동으로 이 화면을 렌더한다.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="text-5xl font-bold tracking-tight text-primary">404</p>
      <p className="mt-4 text-lg font-semibold">{messages.notFound.title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{messages.notFound.body}</p>
      <Button asChild className="mt-6">
        <Link href="/">{messages.notFound.home}</Link>
      </Button>
    </main>
  );
}
