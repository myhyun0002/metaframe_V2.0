import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Skeleton 프리미티브 — 로딩 중 콘텐츠 자리를 잡아주는 회색 펄스 블록.
 * 데이터가 도착하기 전 화면이 비어 보이지 않게 한다(§7.5 로딩 상태). 크기·모양은 className 으로 맞춘다.
 */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('animate-pulse rounded-md bg-muted', className)} {...props} />;
}

export { Skeleton };
