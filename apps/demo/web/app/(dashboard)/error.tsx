'use client';

import { Button } from '@metaframe/web/components/ui/button';
import { messages } from '@/lib/messages';

/**
 * 화면 에러 상태 — 엔진의 메타·데이터 fetch 가 실패했을 때의 경계(§7.6).
 *
 * 역할: 캐치올 엔진 페이지의 fetch 가 throw 하면 App Router 가 셸 본문 자리에 이 화면을 띄운다(셸은
 * 유지). "무슨 일(연결 실패)·왜(백엔드 미실행 가능)·이제 뭘(확인 후 재시도)"의 3요소를 사람 말로 보여주고,
 * 재시도 버튼이 reset() 으로 같은 화면을 다시 렌더(=재요청)한다. 빈 결과(정상 0건)는 여기 오지 않는다.
 */
export default function ScreenError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-lg font-semibold text-destructive">{messages.error.title}</p>
      <p className="mt-2 text-sm text-muted-foreground">{messages.error.body}</p>
      <Button className="mt-6" onClick={reset}>
        {messages.error.retry}
      </Button>
    </div>
  );
}
