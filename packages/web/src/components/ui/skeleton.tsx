import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Skeleton 프리미티브 — 로딩 중 콘텐츠 자리를 잡아주는 시머 블록.
 * 데이터가 도착하기 전 화면이 비어 보이지 않게 한다(§7.5 로딩 상태). 크기·모양은 className 으로 맞춘다.
 * 룩=좌→우로 빛이 한 번씩 쓸고 지나가는 시머(시안 §4.7·shimmer 1.4s) — 정적 펄스보다 "로딩 중"이 또렷하다.
 */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'rounded-md bg-line-soft bg-[linear-gradient(90deg,hsl(var(--line-soft)),hsl(var(--muted)),hsl(var(--line-soft)))] bg-[length:200%_100%] animate-[shimmer_1.4s_ease-in-out_infinite]',
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
