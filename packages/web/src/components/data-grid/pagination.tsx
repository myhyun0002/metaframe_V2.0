'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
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
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-4">
      <span className="type-meta tabular-nums text-muted-foreground">
        {messages.grid.count(total)}
      </span>
      {!hidePageSize && (
        <label className="flex items-center gap-2 type-meta text-muted-foreground">
          {messages.grid.pageSizeLabel}
          {/* 페이지당 선택 — pill 보더 + 호버 시 포인트 라인(시안) */}
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-[34px] rounded-md border border-field-line bg-background px-3 type-header text-ink-2 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      <span className="type-meta text-muted-foreground">
        {messages.grid.page(page, totalPages)}
      </span>

      {/* 번호 페이저: 이전(32 보더) · [1](32 solid blue) … · 다음 — 시안 픽셀 32px 정사각 */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-ink-4 transition-colors hover:bg-line-soft disabled:pointer-events-none disabled:opacity-40"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label={messages.grid.prev}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        {pageItems(page, totalPages).map((item, idx) =>
          item === ELLIPSIS ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-1 type-meta text-muted-foreground"
              aria-hidden
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              // 현재 페이지는 포인트 솔리드, 나머지는 중립 보더(시안)
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-md type-header tabular-nums transition-colors',
                item === page
                  ? 'pointer-events-none bg-primary text-primary-foreground'
                  : 'border border-border text-ink-2 hover:bg-line-soft',
              )}
              onClick={() => onPageChange(item)}
              aria-label={messages.grid.gotoPage(item)}
              aria-current={item === page ? 'page' : undefined}
            >
              {item}
            </button>
          ),
        )}
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-ink-4 transition-colors hover:bg-line-soft disabled:pointer-events-none disabled:opacity-40"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label={messages.grid.next}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
