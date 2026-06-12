'use client';

import { useCallback, useMemo, useState } from 'react';
import type { ChromeQuery } from '@metaframe/web/components/data-grid/grid-chrome';
import type { GridColumn, SearchFilter } from '@metaframe/web/lib/grid/columns';
import type { GridRow } from '@metaframe/web/lib/api';
import { applyClientGridQuery, filterSortRows } from '@metaframe/web/lib/grid/client-query';

/** 읽기 그리드용 텍스트 컬럼 한 개(정렬 가능·자동 폭) — admin 목록처럼 메타 없는 GridChrome 소비자가 쓴다. */
export function textColumn(key: string, header: string, align: 'left' | 'center' | 'right' = 'left'): GridColumn {
  return {
    id: key,
    key,
    header,
    align,
    width: null,
    sortable: true,
    defaultSortDir: 'asc',
    format: null,
    editor: null,
    colType: 'string',
    gridRank: null,
    sortRank: null,
    defVal: null,
    ignoreOnSave: false,
  };
}

/** 텍스트 검색 위젯(부분일치) 한 개 — admin 목록의 검색 바 명세. */
export function textFilter(name: string, label: string): SearchFilter {
  return { name, label, widget: 'text', op: 'like', keys: [name], initValue: null, refName: null };
}

/**
 * 데모 운영 목록을 GridChrome 로 그리기 위한 클라이언트 쿼리 훅 — admin API 로 받아 둔 전체 행에
 * 검색·정렬·페이징을 클라이언트에서 적용한다(master-detail 자식 그리드와 동형). admin API 는 /data 엔티티가
 * 아니라 서버 페이징 계약이 없으므로, 소규모 목록을 전수 로드 후 여기서 슬라이스한다(ADR 0074).
 *
 * 반환: GridChrome 에 그대로 꽂는 query/setQuery/page(items·total)/fetchAllRows.
 */
export function useClientGrid(
  allRows: GridRow[],
  searchFilters: SearchFilter[],
  pageSize: number,
) {
  const [query, setQuery] = useState<ChromeQuery>({
    sort: '',
    dir: 'asc',
    page: 1,
    size: pageSize,
    filters: {},
  });

  const patchQuery = useCallback((patch: Record<string, string | number | null>) => {
    setQuery((prev) => {
      const next: ChromeQuery = { ...prev, filters: { ...prev.filters } };
      for (const [key, value] of Object.entries(patch)) {
        if (key === 'sort') next.sort = typeof value === 'string' ? value : '';
        else if (key === 'dir') next.dir = value === 'asc' || value === 'desc' ? value : 'asc';
        else if (key === 'page') next.page = typeof value === 'number' ? value : 1;
        else if (key === 'size') next.size = typeof value === 'number' ? value : prev.size;
        else if (value === null || value === '') delete next.filters[key];
        else next.filters[key] = String(value);
      }
      return next;
    });
  }, []);

  const page = useMemo(
    () => applyClientGridQuery(allRows, query, searchFilters),
    [allRows, query, searchFilters],
  );

  const fetchAllRows = useCallback(
    (q: { filters: Record<string, string>; sort?: string; dir?: 'asc' | 'desc' }) =>
      Promise.resolve(filterSortRows(allRows, { filters: q.filters, sort: q.sort, dir: q.dir }, searchFilters)),
    [allRows, searchFilters],
  );

  return { query, patchQuery, page, fetchAllRows };
}
