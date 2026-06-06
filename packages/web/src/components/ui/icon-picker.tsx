'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DynamicIcon, useLucideCatalog } from '@metaframe/web/components/ui/dynamic-icon';
import { Input } from '@metaframe/web/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@metaframe/web/components/ui/popover';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 아이콘 피커 — lucide 전체(1,500+ 키)를 검색·미리보기 그리드·페이징으로 고르는 Popover 컨트롤.
 *
 * 역할: 선택지는 카탈로그(useLucideCatalog=lucide 키 전체)가 곧 데이터라, 새 아이콘은 시드·코드 수정 없이
 *  검색해 고른다(코드 0). 빌더 폼(메뉴 아이콘)과 그리드 icon-combo 편집 셀이 같은 컨트롤을 공유한다.
 * 운영: 값 계약은 lucide kebab 키 문자열(''=없음). 트리거는 현재 키+미리보기를 보이고, 팝업은 트리거에
 *  앵커 고정으로 뜬다(위치 점프 없음). 고르면 즉시 onChange 후 닫힌다 — 편집 셀은 onClose 로 커밋한다.
 */

// 미리보기 그리드 한 페이지 — 8열 × 6행. 전체(1,500+)를 한 번에 그리지 않기 위한 페이징 단위.
const PAGE_SIZE = 48;
const GRID_COLS = 'grid-cols-8';

/** 검색어로 키 목록을 거른다 — kebab 그대로와 하이픈 제거 표기 양쪽 매칭('listtree'도 'list-tree'를 찾게). */
function filterKeys(keys: string[], query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return keys;
  const flat = q.replace(/[-\s]/g, '');
  return keys.filter((key) => key.includes(q) || key.replace(/-/g, '').includes(flat));
}

export function IconPicker({
  id,
  value,
  onChange,
  ariaLabel,
  autoOpen,
  onClose,
  className,
}: {
  id?: string;
  value: string; // lucide kebab 키(''=없음)
  onChange: (key: string) => void;
  ariaLabel?: string;
  autoOpen?: boolean; // 편집 셀: 진입 즉시 피커를 연다(§7.5 피커 류)
  onClose?: () => void; // 닫힘(선택·Esc·바깥 클릭) — 편집 셀이 편집을 끝내는 데 쓴다
  className?: string; // 트리거 룩 재정의(편집 셀은 in-place 룩으로 덮는다)
}) {
  const m = messages.iconPicker;
  const [open, setOpen] = React.useState(!!autoOpen);
  const [query, setQuery] = React.useState('');
  const [page, setPage] = React.useState(1);
  const catalog = useLucideCatalog();

  const filtered = catalog ? filterKeys(catalog.keys, query) : [];
  const lastPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, lastPage); // 검색으로 결과가 줄면 마지막 페이지로 당긴다
  const pageKeys = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function pick(key: string) {
    onChange(key);
    setOpen(false);
    onClose?.();
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onClose?.();
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          aria-label={ariaLabel}
          className={cn(
            'flex h-10 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-sm',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            className,
          )}
        >
          {value ? (
            <>
              <DynamicIcon name={value} className="h-4 w-4 shrink-0" />
              <span className="truncate">{value}</span>
            </>
          ) : (
            <span className="text-muted-foreground">{m.none}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 space-y-2 p-3">
        {!catalog ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{m.loading}</p>
        ) : (
          <>
            <Input
              autoFocus
              value={query}
              placeholder={m.searchPlaceholder}
              aria-label={m.searchPlaceholder}
              className="h-9"
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1); // 검색이 바뀌면 첫 페이지부터
              }}
            />
            {filtered.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{m.empty(query.trim())}</p>
            ) : (
              <div className={cn('grid gap-1', GRID_COLS)} role="listbox" aria-label={m.gridAria}>
                {pageKeys.map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="option"
                    aria-selected={key === value}
                    title={key}
                    aria-label={key}
                    onClick={() => pick(key)}
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      // 현재 값 = 연한 틴트 + 또렷한 포인트 테두리(§7.3)
                      key === value && 'bg-primary/10 ring-2 ring-primary',
                    )}
                  >
                    <DynamicIcon name={key} fallback="none" className="h-4 w-4" />
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between border-t pt-2 text-sm">
              <button
                type="button"
                onClick={() => pick('')}
                className="rounded-md px-2 py-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                {m.clear}
              </button>
              <div className="flex items-center gap-1 text-muted-foreground">
                <span className="mr-1 tabular-nums">{m.count(filtered.length)}</span>
                <button
                  type="button"
                  aria-label={m.prev}
                  disabled={safePage <= 1}
                  onClick={() => setPage(safePage - 1)}
                  className="rounded-md p-1 hover:bg-accent disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="tabular-nums">{m.pageInfo(safePage, lastPage)}</span>
                <button
                  type="button"
                  aria-label={m.next}
                  disabled={safePage >= lastPage}
                  onClick={() => setPage(safePage + 1)}
                  className="rounded-md p-1 hover:bg-accent disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
