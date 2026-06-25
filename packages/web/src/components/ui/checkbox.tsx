'use client';

import * as React from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Checkbox 프리미티브 — Radix Checkbox 위에 토큰 스타일을 입힌 단일 체크박스.
 * 모든 화면의 체크박스가 이 한 컴포넌트만 쓴다(그리드 행 선택·boolean 셀·검색폼 multiSelect) — 네이티브
 * <input type=checkbox>(각짐·토큰 무시)를 한 곳에서 대체한다. 두 변형(variant)으로 크기를 가른다:
 *  - select(기본): 행 선택 체크박스 — 20px·radius6.
 *  - boolean: 그리드 boolean 셀의 토글 — 22px·radius7(셀 안에서 살짝 더 큼).
 * 미선택은 1.5px 옅은 회색 테두리(#D6D8DE)로 클릭 영역이 또렷이 보이고, 체크 시 포인트 컬러(primary)로
 * 채우고 흰 체크를 그린다(§7.3 흐릿 금지). 키보드(Space 토글)·포커스·indeterminate 시맨틱은 Radix 가 보장한다.
 */
function Checkbox({
  className,
  variant = 'select',
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root> & { variant?: 'select' | 'boolean' }) {
  const boolean = variant === 'boolean';
  return (
    <CheckboxPrimitive.Root
      className={cn(
        'peer shrink-0 border-[1.5px] border-check-line bg-background',
        boolean ? 'h-[22px] w-[22px] rounded-[7px]' : 'h-5 w-5 rounded-md',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        <Check className={boolean ? 'h-[13px] w-[13px]' : 'h-3.5 w-3.5'} strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
