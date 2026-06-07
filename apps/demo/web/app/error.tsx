'use client';

import { Button } from '@metaframe/web/components/ui/button';
import { messages } from '@/lib/messages';

/**
 * 전역 에러 경계 — 하위 화면이 자체 error.tsx 로 잡지 못한 예외의 최종 폴백(§7.0 D).
 *
 * 역할: 어떤 화면에서든 처리되지 않은 throw 가 올라오면 빈 화면·무한 로딩 대신 이 화면을 띄운다.
 * "무슨 일·왜·이제 뭘"의 3요소(§7.6)와 재시도 버튼을 준다. 셸 밖에서도 뜰 수 있어 자체적으로 가운데 정렬한다.
 * 운영: 셸 본문 오류는 (dashboard)/error.tsx 가 먼저 잡고, 여기는 그 밖의 최종 폴백이다.
 */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="text-lg font-semibold text-destructive">{messages.error.global.title}</p>
      <p className="mt-2 text-sm text-muted-foreground">{messages.error.global.body}</p>
      <Button className="mt-6" onClick={reset}>
        {messages.error.retry}
      </Button>
    </main>
  );
}
