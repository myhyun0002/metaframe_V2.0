import * as React from 'react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Card 프리미티브 — 디자인 토큰 기반의 공용 카드 컨테이너.
 *
 * 역할: 화면의 한 영역(폼·목록·패널)을 표면(card 배경)·테두리·그림자로 묶어 시각적으로 구분한다.
 *  섹션을 맨 나열하지 않고 카드로 감싸 위계를 만드는 게 목적 — Header(제목/설명)·Content·Footer 조각을
 *  조합해 어떤 화면이든 같은 룩으로 영역을 짠다. 색·간격·모서리는 전부 토큰(card·border·radius)에서 온다.
 * 운영: 상태 없는 표현 컴포넌트 묶음. 각 조각은 className 으로 확장 가능하되 기본 간격을 한 곳에서 정한다.
 */
function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('rounded-lg border border-border bg-card text-card-foreground shadow-sm', className)}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1.5 p-4', className)} {...props} />;
}

function CardTitle({ className, ...props }: React.ComponentProps<'h3'>) {
  return <h3 className={cn('text-sm font-semibold leading-none', className)} {...props} />;
}

function CardDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return <p className={cn('text-xs text-muted-foreground', className)} {...props} />;
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('p-4 pt-0', className)} {...props} />;
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex items-center p-4 pt-0', className)} {...props} />;
}

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };
