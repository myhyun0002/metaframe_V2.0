'use client';

import * as React from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Info } from 'lucide-react';
import { Badge } from '@metaframe/web/components/ui/badge';
import { Button } from '@metaframe/web/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@metaframe/web/components/ui/dialog';
import type { ConfirmRequest } from '@metaframe/web/lib/grid/buttons';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 공용 확인 다이얼로그 — 모든 확인 팝업(파괴적 스키마 변경·미저장 이탈 등)의 한 가지 모양.
 *
 * 구성(§7.6): 의미색 원형 아이콘 + 제목/한 줄 핵심(무슨 일·왜) → 영향 배지(데이터 N건·되돌릴 수 없음)
 *  → 평이한 변경 요약 리스트 → 개발자용 원문(SQL)은 '자세히 보기' 접기(기본 닫힘) → 우측 정렬
 *  [취소]·[실행] 푸터. severity 가 danger 면 경고 아이콘+빨간 실행 버튼, info 면 안내 아이콘+기본 버튼.
 * 운영: ConfirmDialogView 는 표현만 담당(열림·결과는 호출측 소유) — useConfirmDialog(Promise 확인)와
 *  미저장 이탈 가드가 같은 뷰를 공유해 톤이 갈라지지 않는다. 접근성(포커스 트랩·ESC·라벨)은 Radix 보장.
 */
export function ConfirmDialogView({
  open,
  req,
  onSettle,
}: {
  open: boolean;
  req: ConfirmRequest | undefined;
  onSettle: (ok: boolean) => void;
}) {
  const danger = (req?.severity ?? 'danger') === 'danger';
  // 원문(SQL) 접기 — 기본 닫힘, 다이얼로그가 닫히면 다음 열림을 위해 초기화한다.
  const [showDetail, setShowDetail] = React.useState(false);
  React.useEffect(() => {
    if (!open) setShowDetail(false);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onSettle(false)}>
      {/* 우상단 X 는 절제(취소 버튼·ESC 가 닫기) — 본문은 넉넉한 패딩의 가운데 카드. */}
      <DialogContent className="max-w-md p-6" showClose={false}>
        {/* 머리 — 의미색 원형 아이콘 + 제목·한 줄 핵심(위계는 타이포로). */}
        <div className="flex items-start gap-4">
          <span
            aria-hidden
            className={cn(
              'flex h-12 w-12 shrink-0 items-center justify-center rounded-full',
              danger ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary',
            )}
          >
            {danger ? <AlertTriangle className="h-6 w-6" /> : <Info className="h-6 w-6" />}
          </span>
          <div className="min-w-0 flex-1 space-y-1.5 pt-1">
            <DialogTitle className="text-lg font-extrabold tracking-[-0.02em]">{req?.title}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
              {req?.body}
            </DialogDescription>
          </div>
        </div>

        {/* 영향 배지 — 의미색으로 또렷하게(흐릿 금지). */}
        {req?.impact && req.impact.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {req.impact.map((text) => (
              <Badge
                key={text}
                variant="outline"
                className="border-destructive/40 bg-destructive/5 text-destructive"
              >
                {text}
              </Badge>
            ))}
          </div>
        )}

        {/* 변경 요약 — 사용자가 읽는 평이한 리스트(SQL 아님). */}
        {req?.summary && req.summary.length > 0 && (
          <ul className="mt-4 space-y-1.5 rounded-md border bg-muted/40 px-4 py-3 text-sm">
            {req.summary.map((line, index) => (
              <li key={index} className="flex gap-2">
                <span aria-hidden className="text-muted-foreground">
                  •
                </span>
                <span className="min-w-0">{line}</span>
              </li>
            ))}
          </ul>
        )}

        {/* 개발자용 원문(계획 SQL) — 기본 닫힘 접기. 모노 박스는 이 안에서만. */}
        {req?.detail && req.detail.length > 0 && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowDetail((v) => !v)}
              aria-expanded={showDetail}
              className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showDetail ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              {showDetail ? messages.confirm.detailHide : messages.confirm.detailShow}
            </button>
            {showDetail && (
              <pre className="mt-2 max-h-44 overflow-auto rounded-md border bg-muted px-3 py-2 font-mono text-xs whitespace-pre-wrap">
                {req.detail.join('\n')}
              </pre>
            )}
          </div>
        )}

        {/* 푸터 — 우측 정렬, 취소는 절제(ghost)·실행은 의미색. 비동기 onClick 은 버튼이 자동 로딩 처리. */}
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => onSettle(false)}>
            {req?.cancelText ?? messages.confirm.cancel}
          </Button>
          <Button
            type="button"
            variant={danger ? 'destructive' : 'default'}
            size="sm"
            onClick={() => onSettle(true)}
          >
            {req?.confirmText ?? messages.confirm.run}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * 범용 확인 다이얼로그 훅 — 버튼 핸들러(평범한 함수)가 Promise<boolean> 으로 사용자 확인을 받게 한다.
 *
 * 역할: 네이티브 window.confirm 대신 앱 토큰의 커스텀 다이얼로그(§7.1)를 띄운다. confirm(요청)을
 *  부르면 다이얼로그가 열리고, 사용자가 실행/취소를 누르면 그 결과로 resolve 된다.
 * 운영: 크롬(GridChrome)이 한 번 인스턴스화해 ScreenApi.confirm 으로 핸들러에 주입하고, dialog 를
 *  화면에 렌더한다. 닫기(ESC·바깥 클릭)는 취소와 같다.
 */
export function useConfirmDialog(): {
  confirm: (req: ConfirmRequest) => Promise<boolean>;
  dialog: React.ReactNode;
} {
  // 열려 있는 요청 + 그 결과를 기다리는 resolve — 없으면 다이얼로그가 닫힌 상태.
  const [pending, setPending] = React.useState<{
    req: ConfirmRequest;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const confirm = React.useCallback(
    (req: ConfirmRequest) => new Promise<boolean>((resolve) => setPending({ req, resolve })),
    [],
  );

  // 결과 확정 — resolve 후 닫는다(이중 resolve 방지를 위해 pending 을 먼저 비운다).
  const settle = (ok: boolean) => {
    setPending((current) => {
      current?.resolve(ok);
      return null;
    });
  };

  const dialog = <ConfirmDialogView open={pending !== null} req={pending?.req} onSettle={settle} />;

  return { confirm, dialog };
}
