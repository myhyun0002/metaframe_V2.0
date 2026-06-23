'use client';

import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Popover 프리미티브 — Radix Popover 위에 토큰 스타일을 입힌 팝오버.
 * 날짜 검색·편집 셀에서 Calendar 를 트리거(셀/버튼)에 앵커 고정해 띄울 때 쓴다(네이티브 date picker 의
 * US달력·위치점프를 대체하는 조합의 한 축). content 는 트리거에 popper 로 앵커돼 스크롤에도 점프하지 않고,
 * 표면색은 popover 토큰으로 완전 불투명하게 둔다(§7.3). 포커스 트랩·ESC·바깥 클릭 닫힘은 Radix 가 보장한다.
 */
const Popover = PopoverPrimitive.Root;
const PopoverTrigger = PopoverPrimitive.Trigger;
const PopoverAnchor = PopoverPrimitive.Anchor;

function PopoverContent({
  className,
  align = 'start',
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 w-auto rounded-md border bg-popover p-3 text-popover-foreground shadow-md outline-none',
          // fade+zoom95, 뜨는 방향 반대편에서 살짝 미끄러져 들어온다 — 부드러운 착지 곡선·빠른 전환.
          'ease-soft duration-(--duration-fast) data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverTrigger, PopoverAnchor, PopoverContent };
