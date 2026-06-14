'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@metaframe/web/components/ui/button';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 데이터 그리드 번호 페이저 — 이전/다음 + 페이지 번호 버튼(1 2 3 … N)과 페이지 크기 선택.
 *
 * 역할: 서버 소스 그리드 푸터에서 현재 페이지를 번호로 보여주고 직접 점프할 수 있게 한다(이전/다음만으로는
 * 멀리 있는 페이지로 못 가는 문제 해소). 페이지 수가 많으면 양 끝과 현재 주변만 남기고 가운데를
 * 줄임표(…)로 접는다. 페이지 크기 선택으로 한 화면에 몇 행 볼지 바꾼다.
 */
const ELLIPSIS = 'ellipsis';

/** 현재 페이지 주변과 양 끝만 남기고 가운데를 줄임표로 접은 페이지 번호 목록을 만든다. */
function pageItems(current: number, total: number): (number | typeof ELLIPSIS)[] {
  // 페이지가 적으면 전부 노출(줄임표 불필요)
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const items: (number | typeof ELLIPSIS)[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) items.push(ELLIPSIS); // 1과 윈도우 사이가 떨어졌으면 접는다
  for (let p = start; p <= end; p++) items.push(p);
  if (end < total - 1) items.push(ELLIPSIS); // 윈도우와 마지막 사이가 떨어졌으면 접는다
  items.push(total);
  return items;
}

interface DataGridPaginationProps {
  page: number;
  totalPages: number;
  total: number; // 필터 후 전체 건수("총 N건" 표시용)
  pageSize: number;
  pageSizeOptions: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  // 페이지 크기 선택칸을 숨긴다 — 전체를 한 화면에 보이는 그리드(트리 등)는 페이지당 행 수가 의미 없어
  // 죽은 선택칸 대신 총 건수·페이지 표시만 남긴다. 미지정=노출(기존 동작).
  hidePageSize?: boolean;
}

export function DataGridPagination({
  page,
  totalPages,
  total,
  pageSize,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
  hidePageSize = false,
}: DataGridPaginationProps) {
  return (
    // 좌/우 분리 없이 우측 한 덩어리로: 총 N건 · 페이지당 · n/m 페이지 · 번호 페이저(한 곳만 보면 됨)
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">
      <span className="text-sm tabular-nums text-muted-foreground">
        {messages.grid.count(total)}
      </span>
      {!hidePageSize && (
        <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {messages.grid.pageSizeLabel}
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-8 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={messages.grid.pageSizeLabel}
          >
            {pageSizeOptions.map((n) => (
              <option key={n} value={n}>
                {messages.grid.pageSizeOption(n)}
              </option>
            ))}
          </select>
        </label>
      )}
      <span className="text-sm text-muted-foreground">
        {messages.grid.page(page, totalPages)}
      </span>

      {/* 번호 페이저: 이전 · 1 2 3 … N · 다음 */}
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          className="px-2"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label={messages.grid.prev}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        {pageItems(page, totalPages).map((item, idx) =>
          item === ELLIPSIS ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-1.5 text-sm text-muted-foreground"
              aria-hidden
            >
              …
            </span>
          ) : (
            <Button
              key={item}
              variant={item === page ? 'default' : 'outline'}
              size="sm"
              // 현재 페이지는 포인트 컬러로 강조, 나머지는 중립 외곽선
              className={cn('min-w-9 px-2 tabular-nums', item === page && 'pointer-events-none')}
              onClick={() => onPageChange(item)}
              aria-label={messages.grid.gotoPage(item)}
              aria-current={item === page ? 'page' : undefined}
            >
              {item}
            </Button>
          ),
        )}
        <Button
          variant="outline"
          size="sm"
          className="px-2"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label={messages.grid.next}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
