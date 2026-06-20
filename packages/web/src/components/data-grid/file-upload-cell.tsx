'use client';

import * as React from 'react';
import { ImageOff, Upload } from 'lucide-react';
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
import { ActionModal } from '@metaframe/web/components/ui/action-modal';
import { Button } from '@metaframe/web/components/ui/button';
import type { EditRenderProps } from '@metaframe/web/lib/grid/field-types/registry';

/**
 * 그리드 file 셀의 즉시 업로드 위젯 — 편집 진입 시 중앙 모달을 자동으로 열어 그 안에서 파일을 미리보고 올린다.
 *
 * 역할: 셀 재클릭/Enter/더블클릭(2단계·§7.5 — 첫 클릭은 선택만)로 편집에 들어오면 ActionModal(중앙 모달)이
 *       자동으로 열린다. 모달은 값이 있으면 큰 미리보기(이미지=확대 프리뷰·그 외=종류 아이콘+파일명+크기)를,
 *       빈 셀이면 드롭존+[파일 선택]을 보인다. [파일 선택]/[교체]/드롭으로 고른 파일은 곧바로 POST /api/files
 *       (apiFetch 가 CSRF 동봉)로 올리고, 성공하면 envelope 를 셀에 반영하며 편집을 끝내(dirty) 행 저장이
 *       참조를 확정한다. [삭제]는 셀 값을 빈 값으로 두어 행 저장 때 참조를 끊는다(temp 파일은 즉시 DELETE 하지
 *       않고 서버 GC 가 한곳에서 회수 — undo 안전). 실패는 무슨 일·왜·이제 뭘(§7.6)+재시도로 본문에 보인다.
 * 운영: 업로드 중에는 모달 셸이 스피너+"업로드 중…"으로 본문을 대신 그린다. 모달을 닫으면(바깥 클릭·ESC·닫기 X·
 *       [닫기]) 값을 유지한 채 편집을 끝낸다(취소=덮어쓰지 않음). 이전 temp 파일은 즉시 지우지 않는다(고아
 *       처리는 서버 GC 한 곳·undo 안전).
 *
 * 닫힘 가드: [파일 선택]→OS 파일창이 뜨면 모달이 포커스를 잃어 Radix 가 focus-outside 로 모달을 닫아버린다.
 *       파일창이 떠 있는 동안만 ActionModal 의 dismiss 가드(onFocusOutside/onInteractOutside)로 닫힘을
 *       막고, 파일창이 닫혀 창이 포커스를 돌려받으면 가드를 해제한다 — 기존 닫힘(ESC·바깥클릭·X·[닫기])은 불변.
 */
export function FileUploadCell(p: EditRenderProps): React.ReactNode {
  const inputRef = React.useRef<HTMLInputElement>(null);
  // OS 파일창이 떠 있는 동안 true — 그 사이의 focus-outside 닫힘만 막는다.
  const pickingRef = React.useRef(false);
  const [open, setOpen] = React.useState<boolean>(!!p.autoFocusOpen);
  const [phase, setPhase] = React.useState<'idle' | 'uploading' | 'error'>('idle');
  const [message, setMessage] = React.useState('');
  const [dragging, setDragging] = React.useState(false);
  const [imageFailed, setImageFailed] = React.useState(false);

  // onCommit 최신 참조를 ref 로 잡는다(모달 닫힘 핸들러가 stale 클로저를 안 잡게).
  const commitRef = React.useRef(p.onCommit);
  commitRef.current = p.onCommit;

  // 현재 셀 값 해석 — envelope 면 미리보기, 빈 값/깨진 값이면 빈 상태로 본다.
  const env = parseFileEnvelope(p.value);
  const isEmpty = p.value === '' || p.value === null || p.value === undefined;

  // 파일창을 연다 — 그 사이의 모달 닫힘을 막고, 파일창이 닫혀 창이 포커스를 돌려받으면(선택·취소 모두) 가드를 푼다.
  const openDialog = React.useCallback(() => {
    pickingRef.current = true;
    inputRef.current?.click();
    const release = () => {
      pickingRef.current = false;
      window.removeEventListener('focus', release);
    };
    window.addEventListener('focus', release);
  }, []);

  // 파일창이 떠 있는 동안의 바깥 닫힘 시도만 막는다(미픽업 상태면 기본 닫힘 그대로 — ESC·바깥클릭·X 불변).
  const guardDismiss = React.useCallback((event: Event): void => {
    if (pickingRef.current) event.preventDefault();
  }, []);

  // 고른 파일을 즉시 업로드한다 — 선택/교체/드롭이 모두 이 한 경로로 흐른다.
  async function upload(file: File): Promise<void> {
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
      // 즉시 업로드 성공 → envelope 를 셀에 반영하고 모달을 닫으며 편집 종료(행 저장이 temp→committed 로 확정).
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

  // 파일 다이얼로그 선택 — 고르면 업로드, 취소하면 모달을 유지한다(값 그대로).
  function onPick(event: React.ChangeEvent<HTMLInputElement>): void {
    pickingRef.current = false; // 파일창이 닫혔다 — 가드 해제.
    const file = event.target.files?.[0];
    event.target.value = ''; // 같은 파일 재선택도 change 가 다시 뜨게 입력을 비운다.
    if (file) void upload(file);
  }

  // 드롭존에 떨군 첫 파일을 같은 업로드 경로로 흘려보낸다(네이티브 HTML5·라이브러리 0).
  function onDrop(event: React.DragEvent): void {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void upload(file);
  }

  // 삭제 = 셀 값 비우기(빈 값). temp 파일은 서버 GC 가 회수(즉시 DELETE 안 함·undo 안전).
  function onRemove(): void {
    p.onChange('');
    p.onCommit(null);
  }

  // 모달 닫힘(바깥 클릭·ESC·닫기 X·[닫기]) = 값 유지한 채 편집 종료.
  function onOpenChange(next: boolean): void {
    setOpen(next);
    if (!next) commitRef.current(null);
  }

  const status = phase === 'uploading' ? 'loading' : 'ready';

  return (
    <>
      {/* 모달 뒤 셀 — 현재 값을 간략히 보이고, 자동 오픈이 막혔을 때 다시 열 수 있는 폴백 트리거. */}
      <button
        type="button"
        className={cn(
          'flex h-full min-h-9 w-full min-w-0 items-center gap-2 px-2 text-left text-sm',
          p.invalid && 'text-destructive',
        )}
        onClick={() => setOpen(true)}
        aria-label={p.ariaLabel}
      >
        {env && isImageMime(env.mime) ? (
          <GridThumbnail src={fileUrl(env.fileId)} title={env.name || env.fileId} className="shrink-0" />
        ) : !isEmpty ? (
          <span className="truncate text-muted-foreground">{fileDisplayText(p.value)}</span>
        ) : (
          <span className="flex items-center gap-1.5 text-primary">
            <Upload className="h-4 w-4 shrink-0" />
            <span className="truncate">{messages.grid.upload.pick}</span>
          </span>
        )}
      </button>

      <ActionModal
        open={open}
        onOpenChange={onOpenChange}
        title={messages.grid.upload.modalTitle}
        titleNote={env ? env.name || env.fileId : undefined}
        status={status}
        statusText={{ loading: messages.grid.upload.uploading, error: '' }}
        size="lg"
        onFocusOutside={guardDismiss}
        onInteractOutside={guardDismiss}
        footer={
          <>
            {!isEmpty && (
              <Button type="button" variant="destructive-outline" onClick={onRemove}>
                {messages.grid.upload.remove}
              </Button>
            )}
            <Button type="button" variant="destructive-outline" onClick={() => onOpenChange(false)}>
              {messages.grid.upload.close}
            </Button>
          </>
        }
      >
        {/* 드롭존 — 본문 전체가 드래그앤드롭 받이(드래그 중 테두리 강조·§7.3). 안에 3상태를 그린다. */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'flex flex-col items-center gap-4 rounded-lg border-2 border-dashed p-6 transition-colors',
            dragging ? 'border-primary bg-primary/5' : 'border-border',
          )}
        >
          {phase === 'error' ? (
            // 실패 3요소(무슨 일·왜[413/415/연결]) + [다시 시도] — 본문 인라인(재시도 버튼이 본문에 있어야).
            <p className="text-center text-sm text-destructive">{message}</p>
          ) : env && isImageMime(env.mime) ? (
            // 이미지 = 모달 폭 큰 프리뷰(object-contain). 로딩 실패면 폴백 아이콘+안내(깨진 이미지 금지·§7.6).
            imageFailed ? (
              <span className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
                <ImageOff className="h-12 w-12" aria-hidden />
                <span className="text-sm">{messages.grid.upload.imageError}</span>
              </span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={fileUrl(env.fileId)}
                alt={env.name || env.fileId}
                onError={() => setImageFailed(true)}
                className="max-h-72 max-w-full rounded border object-contain"
              />
            )
          ) : env ? (
            // 비이미지 = 큰 종류 아이콘 + 파일명 + 크기.
            <span className="flex flex-col items-center gap-2 py-4 text-center">
              {React.createElement(fileIconFor(env.mime), {
                className: 'h-12 w-12 text-muted-foreground',
                'aria-hidden': true,
              })}
              <span className="break-all text-sm font-medium">{env.name || env.fileId}</span>
              {env.sizeBytes != null && (
                <span className="text-xs text-muted-foreground">{humanFileSize(env.sizeBytes)}</span>
              )}
            </span>
          ) : (
            // 빈 값 = 드롭존 안내(아래 버튼이 자동 포커스).
            <span className="py-6 text-sm text-muted-foreground">{messages.grid.upload.dropHint}</span>
          )}

          <input
            ref={inputRef}
            type="file"
            className="sr-only"
            aria-label={p.ariaLabel}
            onChange={onPick}
          />
          <div className="flex flex-col items-center gap-2">
            <Button
              type="button"
              variant="default"
              autoFocus={isEmpty}
              onClick={() => {
                setPhase('idle');
                openDialog();
              }}
            >
              <Upload className="h-4 w-4" />
              {phase === 'error'
                ? messages.grid.upload.retry
                : isEmpty
                  ? messages.grid.upload.pick
                  : messages.grid.upload.replace}
            </Button>
            {!isEmpty && phase !== 'error' && (
              <span className="text-xs text-muted-foreground">{messages.grid.upload.dropHint}</span>
            )}
          </div>
        </div>
      </ActionModal>
    </>
  );
}

/** 업로드 실패 status → 사용자 안내(§7.6 단일 출처). */
function uploadError(status: number): string {
  if (status === 413) return messages.grid.upload.failTooLarge;
  if (status === 415) return messages.grid.upload.failType;
  return messages.grid.upload.failGeneric;
}
