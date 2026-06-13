'use client';

import * as React from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { Circle } from 'lucide-react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui RadioGroup 프리미티브 — Radix RadioGroup 위에 토큰 스타일을 입힌 단일 선택 라디오.
 * 한 묶음에서 항목 하나만 고르는 자리(계정 소속 도메인 배정 등)에서 네이티브 <input type=radio>(각짐·토큰 무시)를
 * 대체한다. 고른 항목은 포인트 컬러(primary)로 또렷이 채우고(§7.3), 미선택도 진한 2px 테두리로 보이게 둔다.
 * 화살표 이동·포커스 관리·단일 선택 시맨틱(role=radiogroup)은 Radix 가 보장한다(접근성).
 */
function RadioGroup({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root className={cn('grid gap-2', className)} {...props} />;
}

/** 라디오 항목 하나 — 고르면 가운데 점(primary)이 차고, 테두리도 포인트 컬러로 또렷해진다. */
function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      className={cn(
        'aspect-square h-4 w-4 shrink-0 rounded-full border-2 border-muted-foreground/50 text-primary',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'data-[state=checked]:border-primary',
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="flex items-center justify-center">
        <Circle className="h-2 w-2 fill-primary text-primary" />
      </RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  );
}

export { RadioGroup, RadioGroupItem };
