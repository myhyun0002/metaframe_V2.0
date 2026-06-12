'use client';

import * as React from 'react';
import { Loader2, Upload } from 'lucide-react';
import { apiFetch } from '@metaframe/web/lib/auth-client';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';
import {
  fileDisplayText,
  fileUrl,
  humanFileSize,
  isImageMime,
  parseFileEnvelope,
} from '@metaframe/web/lib/grid/file-envelope';
import { fileIconFor } from '@metaframe/web/lib/grid/file-icon';
import { GridThumbnail } from '@metaframe/web/components/data-grid/grid-thumbnail';
import type { EditRenderProps } from '@metaframe/web/lib/grid/field-types/registry';

// 편집 셀 안의 작은 액션 버튼 공통 룩 — 또렷한 테두리 포인트(솔리드 채움 금지·§7.3).
const cellBtn = 'shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium';
const changeBtn = `${cellBtn} border-primary text-primary hover:bg-primary/10`;
const removeBtn = `${cellBtn} border-destructive text-destructive hover:bg-destructive/10`;

/**
 * 그리드 file 셀의 즉시 업로드 위젯 — 편집 셀에 현재 파일을 미리보고, 새 파일을 골라 곧바로 업로드한다.
 *
 * 역할: 셀 재클릭/Enter 로 편집에 들어오면(2단계·§7.5 — 첫 클릭은 선택만), 빈 셀이면 파일 다이얼로그를 곧장
 *       열어 바로 고르게 하고, 값이 이미 있으면 미리보기(이미지=썸네일·그 외=종류 아이콘+파일명+크기)와
 *       [변경]·[삭제] 버튼을 보여 실수로 덮어쓰지 않게 한다([변경]을 눌러야만 파일창). 선택 즉시 POST
 *       /api/files(apiFetch 가 CSRF 동봉)로 올리고, 성공하면 envelope 를 셀에 반영하며 편집을 끝내(dirty)
 *       행 저장이 참조를 확정한다. [삭제]는 셀 값을 빈 값으로 두어 행 저장 때 참조를 끊는다(temp 파일은
 *       즉시 DELETE 하지 않고 서버 GC 가 한곳에서 회수 — undo 안전). 실패는 무슨 일·왜·이제 뭘(§7.6)+재시도.
 * 운영: 업로드 중에는 스피너+"업로드 중…"으로 진행을 보이고, 다이얼로그 취소는 값을 유지한 채 편집을
 *       끝낸다. 이전 temp 파일은 즉시 지우지 않는다(고아 처리는 서버 GC 한 곳·undo 안전).
 */
export function FileUploadCell(p: EditRenderProps): React.ReactNode {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const opened = React.useRef(false);
  const [phase, setPhase] = React.useState<'idle' | 'uploading' | 'error'>('idle');
  const [message, setMessage] = React.useState('');

  const openDialog = React.useCallback(() => inputRef.current?.click(), []);

  // 현재 셀 값 해석 — envelope 면 미리보기, 빈 값이면 자동 오픈, 그 외(깨진 값)는 미리보기 폴백으로.
  const env = parseFileEnvelope(p.value);
  const isEmpty = p.value === '' || p.value === null || p.value === undefined;
  // 비이미지 미리보기의 종류 아이콘(표시 셀과 같은 매핑) — 이미지는 썸네일로 그린다.
  const FileIcon = env ? fileIconFor(env.mime) : null;

  // 빈 셀로 편집에 들어오면 파일 다이얼로그를 곧장 연다(빈 셀은 바로 고르는 게 자연스러움·§7.5). 값이 이미
  // 있으면 자동으로 열지 않는다 — 미리보기를 먼저 보이고 [변경]을 눌러야만 파일창이 열린다(실수 덮어쓰기 방지).
  React.useEffect(() => {
    if (p.autoFocusOpen && isEmpty && !opened.current) {
      opened.current = true;
      openDialog();
    }
  }, [p.autoFocusOpen, isEmpty, openDialog]);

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
      const body = (await res.json()) as {
        fileId: string;
        name: string;
        mime: string;
        sizeBytes: number;
      };
      // 즉시 업로드 성공 → envelope 를 셀에 반영하고 편집 종료(행 저장이 temp→committed 로 확정).
      // sizeBytes 를 함께 담아 미리보기에 인간친화 크기를 보인다(옛 envelope 와 호환·옵셔널).
      p.onChange(
        JSON.stringify({ fileId: body.fileId, name: body.name, mime: body.mime, sizeBytes: body.sizeBytes }),
      );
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
            className={changeBtn}
            onClick={() => {
              setPhase('idle');
              openDialog();
            }}
          >
            {messages.grid.upload.retry}
          </button>
        </span>
      ) : !isEmpty ? (
        // 값 있음 — 미리보기 먼저, [변경]/[삭제]를 눌러야만 동작(자동 오픈 없음·실수 덮어쓰기 방지).
        <span className="flex min-w-0 items-center gap-2">
          {env && isImageMime(env.mime) ? (
            <GridThumbnail src={fileUrl(env.fileId)} title={env.name || env.fileId} className="shrink-0" />
          ) : env ? (
            <span className="flex min-w-0 items-center gap-1.5">
              {FileIcon && <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
              <span className="truncate" title={env.name || env.fileId}>
                {env.name || env.fileId}
              </span>
              {env.sizeBytes != null && (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {humanFileSize(env.sizeBytes)}
                </span>
              )}
            </span>
          ) : (
            <span className="truncate text-muted-foreground" title={fileDisplayText(p.value)}>
              {fileDisplayText(p.value)}
            </span>
          )}
          <span className="flex shrink-0 items-center gap-1">
            <button type="button" className={changeBtn} onClick={openDialog}>
              {messages.grid.upload.change}
            </button>
            {/* 삭제 = 셀 값 비우기(빈 값). temp 파일은 서버 GC 가 회수(즉시 DELETE 안 함·undo 안전). */}
            <button
              type="button"
              className={removeBtn}
              onClick={() => {
                p.onChange('');
                p.onCommit(null);
              }}
            >
              {messages.grid.upload.remove}
            </button>
          </span>
        </span>
      ) : (
        // 빈 셀 — 자동 오픈(위 effect) + 클릭 폴백(자동 오픈이 막혀도 클릭하면 반드시 열린다).
        <button
          type="button"
          className="flex min-w-0 items-center gap-1.5 text-primary hover:underline"
          onClick={openDialog}
        >
          <Upload className="h-4 w-4 shrink-0" />
          <span className="truncate">{messages.grid.upload.pick}</span>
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
