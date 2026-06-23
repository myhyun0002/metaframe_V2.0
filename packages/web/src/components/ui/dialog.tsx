'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@metaframe/web/lib/utils';
import { messages } from '@metaframe/web/lib/messages';

/**
 * shadcn/ui Dialog 프리미티브 — Radix Dialog 위에 토큰 스타일을 입힌 모달 조각들.
 * 커맨드 팔레트(⌘K)·모바일 사이드바 시트가 이 모달 위에 올라간다. 접근성(포커스 트랩·ESC·
 * 스크린리더 라벨)은 Radix 가 보장한다(§7.5 접근성). 화면마다 모달을 새로 만들지 않고 재사용한다.
 */
const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogTitle = DialogPrimitive.Title;
const DialogDescription = DialogPrimitive.Description;

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={cn(
        'fixed inset-0 z-50 bg-overlay data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        className,
      )}
      {...props}
    />
  );
}

/**
 * 모달 본체. showClose=false 면 우상단 닫기 버튼을 숨긴다(커맨드 팔레트는 자체 입력에 집중).
 * side 가 주어지면 화면 가장자리에 붙는 시트(모바일 사이드바)로, 없으면 가운데 카드로 띄운다.
 */
function DialogContent({
  className,
  children,
  showClose = true,
  side,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showClose?: boolean;
  side?: 'left' | 'right';
}) {
  // 측면 시트: side 별 slide·열림(slow)/닫힘(base)·표준 가속 곡선.
  const sidePositions = {
    left: 'inset-y-0 left-0 h-full w-72 border-r ease-standard data-[state=open]:duration-(--duration-slow) data-[state=closed]:duration-(--duration-base) data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left',
    right:
      'inset-y-0 right-0 h-full w-80 border-l sm:w-96 ease-standard data-[state=open]:duration-(--duration-slow) data-[state=closed]:duration-(--duration-base) data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right',
  };
  // 가운데 모달: fade+zoom95+위에서 살짝 내려오는 slide·기본 전환 시간. 부드러운 착지 곡선으로 튕김 없이 떠오른다.
  const positionClass = side
    ? sidePositions[side]
    : 'left-1/2 top-1/2 w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border ease-soft duration-(--duration-base) data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-top-[48%]';
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          'fixed z-50 bg-background shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          positionClass,
          className,
        )}
        {...props}
      >
        {children}
        {showClose && (
          <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 transition-[opacity,color] hover:opacity-100 hover:text-destructive focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-4 w-4" />
            <span className="sr-only">{messages.common.close}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

export {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogDescription,
};
