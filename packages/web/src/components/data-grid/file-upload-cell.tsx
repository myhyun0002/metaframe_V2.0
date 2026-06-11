'use client';

import * as React from 'react';
import { Loader2, Upload } from 'lucide-react';
import { apiFetch } from '@metaframe/web/lib/auth-client';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';
import { fileDisplayText } from '@metaframe/web/lib/grid/file-envelope';
import type { EditRenderProps } from '@metaframe/web/lib/grid/field-types/registry';

/**
 * 그리드 file 셀의 즉시 업로드 위젯 — 편집 진입 시 파일 다이얼로그를 열고, 고른 파일을 곧바로 업로드한다.
 *
 * 역할: 셀 재클릭/Enter 로 편집에 들어오면(2단계·§7.5 — 첫 클릭은 선택만) 파일 다이얼로그를 자동으로 열고,
 *       선택 즉시 POST /api/files(apiFetch 가 CSRF 동봉)로 올린다. 성공하면 envelope 를 셀에 반영하고
 *       편집을 끝내(dirty) 행 저장이 참조를 확정한다. 실패는 무슨 일·왜·이제 뭘(§7.6) + 재시도로 안내한다.
 * 운영: 업로드 중에는 스피너+"업로드 중…"으로 진행을 보이고, 다이얼로그 취소는 값을 유지한 채 편집을
 *       끝낸다. 이전 temp 파일은 즉시 지우지 않는다(고아 처리는 서버 GC 한 곳·undo 안전).
 */
export function FileUploadCell(p: EditRenderProps): React.ReactNode {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const opened = React.useRef(false);
  const [phase, setPhase] = React.useState<'idle' | 'uploading' | 'error'>('idle');
  const [message, setMessage] = React.useState('');

  const openDialog = React.useCallback(() => inputRef.current?.click(), []);

  // 편집 진입 즉시 파일 다이얼로그를 연다(picker — 재클릭/Enter 진입에서만 온다·첫 클릭은 선택만).
  React.useEffect(() => {
    if (p.autoFocusOpen && !opened.current) {
      opened.current = true;
      openDialog();
    }
  }, [p.autoFocusOpen, openDialog]);

  // 다이얼로그를 선택 없이 닫으면(취소) 값을 유지한 채 편집을 끝낸다. onCommit 최신 참조를 ref 로 잡는다.
  const commitRef = React.useRef(p.onCommit);
  commitRef.current = p.onCommit;
  React.useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const handleCancel = () => commitRef.current(null);
    el.addEventListener('cancel', handleCancel);
    return () => el.removeEventListener('cancel', handleCancel);
  }, []);

  async function onPick(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) {
      p.onCommit(null); // 선택 취소 — 편집 종료(값 유지).
      return;
    }
    setPhase('uploading');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch('/api/files', { method: 'POST', body: form });
      if (!res.ok) {
        setMessage(uploadError(res.status));
        setPhase('error');
        return;
      }
      const body = (await res.json()) as { fileId: string; name: string; mime: string };
      // 즉시 업로드 성공 → envelope 를 셀에 반영하고 편집 종료(행 저장이 temp→committed 로 확정).
      p.onChange(JSON.stringify({ fileId: body.fileId, name: body.name, mime: body.mime }));
      p.onCommit(null);
    } catch {
      setMessage(messages.grid.upload.failGeneric);
      setPhase('error');
    }
  }

  return (
    <div className={cn('flex h-full min-h-9 items-center gap-2 px-2 text-sm', p.invalid && 'text-destructive')}>
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        aria-label={p.ariaLabel}
        onChange={onPick}
      />
      {phase === 'uploading' ? (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {messages.grid.upload.uploading}
        </span>
      ) : phase === 'error' ? (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-destructive" title={message}>
            {message}
          </span>
          <button
            type="button"
            className="shrink-0 rounded-md border border-primary px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/10"
            onClick={() => {
              setPhase('idle');
              openDialog();
            }}
          >
            {messages.grid.upload.retry}
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="flex min-w-0 items-center gap-1.5 text-primary hover:underline"
          onClick={openDialog}
        >
          <Upload className="h-4 w-4 shrink-0" />
          <span className="truncate">{fileDisplayText(p.value) || messages.grid.upload.pick}</span>
        </button>
      )}
    </div>
  );
}

/** 업로드 실패 status → 사용자 안내(§7.6 단일 출처). */
function uploadError(status: number): string {
  if (status === 413) return messages.grid.upload.failTooLarge;
  if (status === 415) return messages.grid.upload.failType;
  return messages.grid.upload.failGeneric;
}
