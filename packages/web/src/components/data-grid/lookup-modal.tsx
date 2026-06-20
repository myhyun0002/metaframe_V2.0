'use client';

import * as React from 'react';
import { ActionModal } from '@metaframe/web/components/ui/action-modal';
import { Button } from '@metaframe/web/components/ui/button';
import { GridChrome, type ChromeQuery } from '@metaframe/web/components/data-grid/grid-chrome';
import { applyClientGridQuery, filterSortRows } from '@metaframe/web/lib/grid/client-query';
import { fetchAllGridRows, fetchScreenMetaByResource } from '@metaframe/web/lib/admin-api';
import { toGridColumns, toSearchFilters, type GridColumn, type SearchFilter } from '@metaframe/web/lib/grid/columns';
import type { RowValues } from '@metaframe/web/lib/grid/types';
import type { GridRow } from '@metaframe/web/lib/api';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 공통 lookup 팝업 — 컬럼 참조 메타로 띄우는 "검색+그리드"의 메타 주도 미니 화면(커스텀 화면 0).
 *
 * 역할: 어떤 lookup 컬럼이든(편집 셀·검색칸) 같은 한 컴포넌트가 ActionModal(중앙 모달) + GridChrome(검색폼·표·
 *  페이저·3상태)으로 구성돼 뜬다. 대상 데이터(resourceUrl)에서 표시/값 2컬럼 그리드를 그리고, 행을 고르면
 *  값(valueField)·표시(displayField)를 원래 칼럼으로 역류시킨다(onPick). 셀 앵커가 아닌 중앙 모달(0101 정합).
 * 운영: 열릴 때 한 번 대상 데이터를 받아(클라이언트 쿼리·detail 그리드와 동형) 검색·정렬·페이징을 인메모리로
 *  적용한다. 참조 데이터는 보통 작아 한 번에 받는다(LOOKUP_FETCH_MAX 상한 — 그보다 크면 검색으로 좁힌다).
 *  행 선택은 GridChrome 활성 행 통지(onActiveRowChange)로 받아 푸터 [선택]이 그 행을 고른다.
 *  팝업의 컬럼·검색은 대상 엔티티 자체 화면 메타(resourceUrl 로 조회)를 그대로 쓴다 — 그 화면이 없으면
 *  표시/값 2칸 기본으로 폴백한다(메타 단일 출처·별도 팝업 빌더 0).
 */

// 한 번에 받아 인메모리 검색하는 참조 행 상한 — 참조/코드 테이블은 보통 이보다 작다(초과분은 검색으로 좁힌다).
const LOOKUP_FETCH_MAX = 1000;

export interface LookupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 모달 타이틀 옆 보조문구(보통 컬럼 라벨). */
  titleNote?: React.ReactNode;
  /** 팝업 그리드 데이터 URL(제네릭 /data/:entity 또는 원격 URL). */
  resourceUrl: string;
  /** 행 선택 시 셀에 들어갈 값 필드. */
  valueField: string;
  /** 팝업 그리드·표시에 쓸 사람이 읽는 값 필드. */
  displayField: string;
  /** 행 선택 — value=셀 값(valueField), displayText=표시(displayField), row=선택 행 전체(다중 필드 채움용·옵셔널). */
  onPick: (value: string, displayText: string, row?: RowValues) => void;
  pageSize?: number;
}

/** 표시·값 2컬럼 최소 그리드 — 대상 화면 메타가 없을 때의 기본(displayField=텍스트 검색·valueField=읽기). */
function buildColumns(valueField: string, displayField: string): GridColumn[] {
  const base = {
    align: 'left' as const,
    width: null,
    sortable: true,
    defaultSortDir: 'asc' as const,
    format: null,
    colType: 'string' as const,
    sortRank: null,
    defVal: null,
    ignoreOnSave: false,
  };
  const cols: GridColumn[] = [
    { ...base, id: `lk-${displayField}`, key: displayField, header: displayField, editor: 'readonly', gridRank: 1 },
  ];
  // 값 필드가 표시 필드와 다르면 코드 열도 함께 보인다(같으면 한 열).
  if (valueField !== displayField) {
    cols.push({ ...base, id: `lk-${valueField}`, key: valueField, header: valueField, editor: 'readonly', gridRank: 2 });
  }
  return cols;
}

/** 표시 필드 부분일치 검색 한 칸 — 팝업 그리드를 좁히는 기본 검색(대상 화면 메타 없을 때). */
function buildSearchFilters(displayField: string): SearchFilter[] {
  return [
    {
      name: displayField,
      label: messages.grid.lookup.placeholder,
      widget: 'text',
      op: 'like',
      keys: [displayField],
      initValue: null,
      refName: null,
    },
  ];
}

export function LookupModal({
  open,
  onOpenChange,
  titleNote,
  resourceUrl,
  valueField,
  displayField,
  onPick,
  pageSize = 20,
}: LookupModalProps) {
  const fallbackColumns = React.useMemo(() => buildColumns(valueField, displayField), [valueField, displayField]);
  const fallbackSearch = React.useMemo(() => buildSearchFilters(displayField), [displayField]);
  // 대상 화면 메타가 있으면 그 컬럼·검색으로 그린다(없으면 2칸 fallback) — 열 때 resourceUrl 로 시도 로드.
  const [metaColumns, setMetaColumns] = React.useState<GridColumn[] | null>(null);
  const [metaSearch, setMetaSearch] = React.useState<SearchFilter[] | null>(null);
  const columns = metaColumns ?? fallbackColumns;
  const searchFilters = metaSearch ?? fallbackSearch;

  const [allRows, setAllRows] = React.useState<GridRow[] | null>(null);
  const [error, setError] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [active, setActive] = React.useState<RowValues | null>(null);
  const [query, setQuery] = React.useState<ChromeQuery>({ sort: '', dir: 'asc', page: 1, size: pageSize, filters: {} });

  // 열릴 때 한 번 대상 데이터를 받는다(detail 그리드와 동형 — 받아 둔 전체 행에 클라이언트 쿼리).
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(false);
    setActive(null);
    setQuery({ sort: '', dir: 'asc', page: 1, size: pageSize, filters: {} });
    fetchAllGridRows(resourceUrl, { filters: {}, total: LOOKUP_FETCH_MAX })
      .then((rows) => {
        if (cancelled) return;
        setAllRows(rows);
      })
      .catch(() => {
        if (cancelled) return;
        setAllRows([]);
        setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, resourceUrl, pageSize]);

  // 대상 화면 메타를 resourceUrl 로 시도 로드 — 성공+컬럼이 있으면 그 화면대로(편집 매퍼 재사용), 실패/없으면
  // 2칸 fallback(비파괴). 팝업 그리드는 read 표시라 편집기는 트리거되지 않는다(picking 전용).
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setMetaColumns(null);
    setMetaSearch(null);
    fetchScreenMetaByResource(resourceUrl)
      .then((meta) => {
        if (cancelled) return;
        const cols = toGridColumns(meta.columns);
        if (cols.length === 0) return; // 컬럼 없는 화면 메타는 fallback 유지
        setMetaColumns(cols);
        setMetaSearch(toSearchFilters(meta.columns));
      })
      .catch(() => {
        // 대상 화면 메타 없음 — fallback(표시/값 2칸) 유지(死박스 금지).
      });
    return () => {
      cancelled = true;
    };
  }, [open, resourceUrl]);

  const patchQuery = React.useCallback((patch: Record<string, string | number | null>) => {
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

  const page = React.useMemo(
    () => applyClientGridQuery(allRows ?? [], query, searchFilters),
    [allRows, query, searchFilters],
  );

  const pick = (row: RowValues | null) => {
    if (!row) return;
    onPick(String(row[valueField] ?? ''), String(row[displayField] ?? row[valueField] ?? ''), row);
    onOpenChange(false);
  };

  // 본문 안내 — 에러 > 빈 결과(전부 골격 유지·빈 결과 ≠ 에러).
  const emptyOverride = error
    ? { title: messages.grid.lookup.error, body: messages.grid.lookup.error }
    : allRows !== null && allRows.length === 0
      ? { title: messages.grid.lookup.empty, body: messages.grid.lookup.empty }
      : undefined;

  return (
    <ActionModal
      open={open}
      onOpenChange={onOpenChange}
      title={messages.grid.lookup.title}
      titleNote={titleNote}
      size="wide"
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {messages.grid.lookup.close}
          </Button>
          <Button type="button" disabled={!active} onClick={() => pick(active)}>
            {messages.grid.lookup.pick}
          </Button>
        </>
      }
    >
      <div className="h-[60vh] min-h-0">
        <GridChrome
          columns={columns}
          rows={page.items}
          total={page.total}
          idField={valueField}
          searchFilters={searchFilters}
          pageSize={pageSize}
          query={query}
          setQuery={patchQuery}
          isPending={loading}
          onActiveRowChange={setActive}
          fetchAllRows={(q) =>
            Promise.resolve(
              filterSortRows(allRows ?? [], { filters: q.filters, sort: q.sort, dir: q.dir }, searchFilters),
            )
          }
          scrollKey={`lookup:${resourceUrl}`}
          refresh={() => setQuery((q) => ({ ...q }))}
          persistColumnRank={() => Promise.resolve()}
          emptyOverride={emptyOverride}
        />
      </div>
    </ActionModal>
  );
}
