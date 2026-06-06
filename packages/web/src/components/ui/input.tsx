import * as React from 'react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Input 프리미티브 — 디자인 토큰 기반의 공용 텍스트 입력.
 * 검색창·폼 입력을 화면마다 새로 만들지 않고 이걸 재사용한다. 포커스 링·placeholder·disabled
 * 상태를 토큰으로 갖춰(§7.5) 입력 중임이 화면에 드러나게 한다.
 */
function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm',
        'placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
