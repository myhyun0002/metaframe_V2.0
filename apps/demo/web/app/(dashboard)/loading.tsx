import { Skeleton } from '@metaframe/web/components/ui/skeleton';

/**
 * 화면 로딩 상태 — 엔진이 메타·데이터를 fetch 하는 동안 보여주는 스켈레톤(§7.5).
 *
 * 역할: 캐치올 엔진 페이지의 서버 렌더(백엔드 fetch)가 끝날 때까지 App Router 가 이 화면을 자동으로
 * 띄운다. 검색·정렬·페이지 변경으로 RSC 가 다시 돌 때도 동일하게 나타난다. 제목·툴바·표 골격의
 * 자리표시로 빈 화면 대신 "불러오는 중"임을 즉시 드러낸다.
 */
export default function ScreenLoading() {
  return (
    <div className="space-y-6">
      <header>
        <Skeleton className="h-7 w-56" />
        <Skeleton className="mt-2 h-4 w-72" />
      </header>
      <div className="flex items-center justify-between">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-6 w-20" />
      </div>
      <div className="rounded-lg border p-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="mb-3 h-10 w-full" />
        ))}
      </div>
    </div>
  );
}
