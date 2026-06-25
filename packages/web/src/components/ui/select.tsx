'use client';

import * as React from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Select 프리미티브 — Radix Select 위에 토큰 스타일을 입힌 드롭다운 선택.
 * 그리드의 select 셀·검색폼의 단일선택/boolean 에서 네이티브 <select>(macOS 네이티브 팝업의 위치점프)를
 * 대체한다. content 를 position="popper" 로 트리거에 앵커 고정해 스크롤·재오픈에도 점프하지 않게 하고,
 * 선택 항목은 또렷한 포인트 강조(연한 accent 배경+primary 체크, 솔리드 큰 채움 금지 §7.3)로 표시한다.
 * 키보드 탐색·타입어헤드·select 시맨틱은 Radix 가 보장한다(접근성).
 *
 * 주의: Radix Select 는 빈 문자열 value 를 금지한다 — '전체' 같은 옵션은 소비자가 센티널 상수로 매핑한다.
 */
const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;
const SelectValue = SelectPrimitive.Value;

function SelectTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm',
        'placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1',
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="h-4 w-4 opacity-60" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  position = 'popper',
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        // 트리거에 앵커 고정 — 스크롤·재오픈에도 위치점프 없음
        position={position}
        className={cn(
          'relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-[13px] border bg-popover text-popover-foreground shadow-lg',
          // fade+zoom95+방향별 slide — 부드러운 착지 곡선·빠른 전환으로 튕김 없이 떠오른다.
          'ease-soft duration-(--duration-fast) data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
          // popper 모드: 트리거 너비에 맞추고 방향에 따라 살짝 띄운다
          position === 'popper' &&
            'data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1 w-[var(--radix-select-trigger-width)]',
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'relative flex w-full cursor-pointer select-none items-center rounded-[9px] py-1.5 pl-2 pr-8 text-sm outline-none transition-[color,background-color,transform] ease-ios',
        // hover/포커스=연한 중립(line-soft)+살짝 확대(시안 scale1.04)·선택=포인트 틴트(accent-weak)+포인트 글자(솔리드 채움 아님 §7.3)
        'focus:bg-line-soft focus:text-foreground data-[highlighted]:scale-[1.04] data-[state=checked]:bg-accent-weak data-[state=checked]:font-bold data-[state=checked]:text-primary',
        'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      {/* 선택된 항목은 포인트 컬러 체크로 표시 */}
      <span className="absolute right-2 flex h-4 w-4 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Check className="h-4 w-4 text-primary" />
        </SelectPrimitive.ItemIndicator>
      </span>
    </SelectPrimitive.Item>
  );
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      className={cn('px-2 py-1.5 text-xs font-medium text-muted-foreground', className)}
      {...props}
    />
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
  );
}

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectSeparator,
};
