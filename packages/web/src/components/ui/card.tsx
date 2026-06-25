import * as React from 'react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Card 프리미티브 — 디자인 토큰 기반의 공용 카드 컨테이너.
 *
 * 역할: 화면의 한 영역(폼·목록·패널)을 표면(card 배경)·테두리·그림자로 묶어 시각적으로 구분한다.
 *  섹션을 맨 나열하지 않고 카드로 감싸 위계를 만드는 게 목적 — Header(제목/설명)·Content·Footer 조각을
 *  조합해 어떤 화면이든 같은 룩으로 영역을 짠다. 색·간격·모서리는 전부 토큰(card·border·radius)에서 온다.
 * 운영: 상태 없는 표현 컴포넌트 묶음. 각 조각은 className 으로 확장 가능하되 기본 간격을 한 곳에서 정한다.
 *
 * interactive=true 면 "살아있는 카드"로 — hover 시 미세하게 떠오르고(translate) 그림자가 한 단계 승급한다
 *  (부드러운 착지 곡선·기본 전환 시간으로 튕김 없이 떠올랐다 내려앉는다). 색은 바뀌지 않는다.
 *  "동작 줄이기"(prefers-reduced-motion)를 켠
 *  사용자에겐 전환·이동을 끈다(motion-reduce). 클릭 가능한 카드면 소비자가 cursor-pointer·onClick 을 함께
 *  준다. 정적 컨테이너(그리드 패널 등)는 기본값 false 로 둬 떠오르지 않는다.
 */
function Card({
  className,
  interactive,
  ...props
}: React.ComponentProps<'div'> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-card border border-border bg-card text-card-foreground shadow-sm',
        interactive &&
          'transition-[transform,box-shadow] duration-(--duration-base) ease-soft hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        className,
      )}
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
