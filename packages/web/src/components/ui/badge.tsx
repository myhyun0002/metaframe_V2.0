import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Badge 프리미티브 — 작은 상태·수치 라벨(예: 결과 건수, 순위 강조).
 * 줄글 대신 배지로 스캔 가능하게(§7.4) 만들 때 화면마다 새로 만들지 않고 재사용한다.
 */
const badgeVariants = cva(
  'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        outline: 'border-border text-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
