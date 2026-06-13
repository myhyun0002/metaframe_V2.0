'use client';

import * as React from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Checkbox 프리미티브 — Radix Checkbox 위에 토큰 스타일을 입힌 체크박스.
 * 그리드의 boolean 셀·검색폼 multiSelect 항목 등에서 네이티브 <input type=checkbox>(각짐·토큰 무시)를
 * 대체한다. 체크 시 포인트 컬러(primary)로 또렷이 채우고(§7.3), radius 토큰으로 살짝 둥글게 한다.
 * 키보드(Space 토글)·포커스 관리·indeterminate 시맨틱은 Radix 가 보장한다(접근성).
 */
function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        // 체크 시 포인트 컬러로 채우고 흰 체크 — 미체크도 진한 2px 테두리로 클릭 영역이 또렷이 보이게(§7.3 흐릿 금지)
        'peer h-4 w-4 shrink-0 rounded-sm border-2 border-muted-foreground/50',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
