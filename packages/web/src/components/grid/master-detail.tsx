'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Grid } from '@metaframe/web/components/data-grid/grid';
import { GridChrome, type ChromeQuery } from '@metaframe/web/components/data-grid/grid-chrome';
import type { ServerGridControlsProps } from '@metaframe/web/components/data-grid/server-grid-controls';
import { commitGridRows, fetchDetailRows, updateDetailColumn } from '@metaframe/web/lib/admin-api';
import { toWireValues, type DefaultGridSort, type GridColumn, type SearchFilter } from '@metaframe/web/lib/grid/columns';
import { toGridButtons } from '@metaframe/web/lib/grid/buttons';
import { applyClientGridQuery, filterSortRows } from '@metaframe/web/lib/grid/client-query';
import { detailGrow, masterGrow } from '@metaframe/web/lib/grid/split-ratio';
import { initialFilterValues } from '@metaframe/web/lib/grid/search-init';
import type { RowValues, WriteContract } from '@metaframe/web/lib/grid/types';
import type { CellValue } from '@metaframe/web/lib/grid/field-types';
import type { GridRow, MenuDetail, MenuDetailButton } from '@metaframe/web/lib/api';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * master-detail 화면 엔진 — 마스터 그리드의 행 선택을 상세(자식) 그리드 조회로 잇는 클라이언트 합성.
 *
 * 역할: 마스터(서버 소스 Grid)의 활성 행이 바뀌면 그 행의 masterField 값을 각 상세 섹션의
 *  search_url(:id)에 바인딩해 자식 전체 행을 받고, 자식도 마스터와 같은 크롬(GridChrome)으로 그린다 —
 *  검색폼(menu_detail_columns 검색 설정)·정렬·페이저·4분면 버튼(menu_detail_buttons)이 마스터와 완전
 *  동형이다. 자식 조회 계약은 쿼리 파라미터가 없으므로 검색·정렬·페이징은 받아 둔 행에 클라이언트 쿼리
 *  (client-query 순수 함수·백엔드와 같은 연산자 의미)로 적용한다. 배치(menus.detail_layout)는
 *  코드값→flex 축 룩업으로 정해진다(새 배치는 코드값+맵 1줄, 분기 없음).
 * 운영: 자식은 3상태(busy 오버레이·빈 안내·에러+재시도)를 모두 보이되 그리드 골격(검색폼·헤더·페이저)은
 *  바꾸지 않는다(I-29). 섹션 메타에 save_url 이 있으면 자식 편집이 [저장]으로 영속되고(공통코드 bulk 등),
 *  없으면 메모리에서만(휘발) — 마스터 그리드와 같은 계약이다.
 */

// 배치 코드값(VIEW_LAYOUT) → flex 축 클래스. 미지정·미등록 코드값은 상하(세로) 기본.
const LAYOUT_FLEX: Record<string, string> = {
  'left-right': 'flex-row',
  'top-bottom': 'flex-col',
};

/** 상세 섹션 한 개의 렌더 입력 — 섹션 정의 + 자식 컬럼·검색 명세·버튼·기본 정렬(RSC 가 메타에서 만들어 내린다). */
export interface DetailPane {
  detail: MenuDetail;
  columns: GridColumn[];
  searchFilters: SearchFilter[];
  buttons: MenuDetailButton[];
  defaultSort: DefaultGridSort | null; // 자식 메타 기본 정렬(sortRank) — 마스터와 동형
}

/** 자식 행의 식별 필드 — 섹션 메타에 별도 idField 가 없어 PK 'id' 규약을 따른다(공통코드 등 전 테이블 동일). */
const DETAIL_ID_FIELD = 'id';

/** 마스터 행 값을 자식 URL 의 :id 자리에 바인딩한다(값은 URL 인코딩). */
function bindMasterValue(url: string, value: CellValue): string {
  return url.replace(':id', encodeURIComponent(String(value)));
}

export function MasterDetail({
  layout,
  splitRatio,
  master,
  details,
}: {
  layout: string | null; // menus.detail_layout 코드값(VIEW_LAYOUT). null=상하 기본
  splitRatio: number | null; // menus.split_ratio(마스터 영역 백분율). null=기본 50(5:5)
  master: ServerGridControlsProps; // 마스터 그리드(서버 소스) props — 기존 화면과 동일 계약
  details: DetailPane[];
}) {
  // 마스터 활성 행 — 행이 바뀔 때만 갱신되고, 검색·페이지 전환(리마운트) 시 null 로 풀린다.
  const [activeRow, setActiveRow] = React.useState<RowValues | null>(null);

  // 분리 비율 — 마스터 grow=비율, 상세 그룹 grow=100-비율(섹션 수 동률). flex-basis 는 flex-1(0%)이 유지.
  const masterFlex = masterGrow(splitRatio);
  const detailFlex = detailGrow(splitRatio, details.length);

  return (
    // master 와 detail 을 하나의 흰 표면(bg-card) 위에 나란히 그린다 — 패널 사이 간격·구분선 없이 일반 단일
    // 그리드 화면과 같은 연속된 배경으로 보인다(좌/우 또는 상/하 배치는 LAYOUT_FLEX 로 정한다).
    <div
      className={cn('flex h-full min-h-0 bg-card', LAYOUT_FLEX[layout ?? ''] ?? 'flex-col')}
      data-detail-layout={layout ?? 'top-bottom'}
    >
      <div className="min-h-0 min-w-0 flex-1" style={{ flexGrow: masterFlex }}>
        <Grid source="server" {...master} onActiveRowChange={setActiveRow} />
      </div>
      {details.map((pane) => (
        <DetailGridSection
          key={pane.detail.id}
          pane={pane}
          grow={detailFlex}
          masterRow={activeRow}
          masterIdField={master.idField}
          pageSize={master.pageSize}
        />
      ))}
    </div>
  );
}

/** 자식 쿼리 초기 상태 — 마스터 행이 바뀌면 이 상태로 되돌린다(새 자식 = 새 검색).
 *  기본 정렬은 자식 메타(sortRank)에서 — 마스터의 nuqs 기본값과 동형이고, 정렬 해제도 여기로 돌아온다.
 *  초기 필터는 자식 검색 메타의 초기값(searchInitVal)에서 시드한다 — 마스터의 nuqs 기본값과 같은 한 쌍. */
function initialQuery(
  size: number,
  sort: string,
  dir: 'asc' | 'desc',
  initialFilters: Record<string, string>,
): ChromeQuery {
  return { sort, dir, page: 1, size, filters: { ...initialFilters } };
}

/**
 * 상세 섹션 한 개 — 마스터 행 값으로 자식 전체 행을 받아 마스터와 동형 크롬(GridChrome)으로 그린다.
 * 검색·정렬·페이징은 클라이언트 쿼리, 저장은 save_url 게이트. 마스터 미선택/빈 결과/에러는 그리드 골격을
 * 유지한 채 본문 안내로만 구분한다(빈 결과 ≠ 에러).
 */
function DetailGridSection({
  pane,
  grow,
  masterRow,
  masterIdField,
  pageSize,
}: {
  pane: DetailPane;
  grow: number; // 이 섹션의 flex-grow(분리 비율의 상세 그룹 몫·동률 분배)
  masterRow: RowValues | null;
  masterIdField: string;
  pageSize: number;
}) {
  const { detail, columns, searchFilters } = pane;
  // 자식 전체 행 — null 은 "아직 조회 대상 아님"(마스터 미선택). 클라이언트 쿼리의 원본이다.
  const [allRows, setAllRows] = React.useState<GridRow[] | null>(null);
  const [error, setError] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  // 저장 후·재시도·재조회 버튼이 같은 마스터 값으로 다시 조회하게 하는 시퀀스.
  const [reloadSeq, setReloadSeq] = React.useState(0);
  const t = messages.detail;

  // 자식 조회 키 — 섹션 메타 masterField 가 우선, 없으면 화면의 행 식별 필드(idField).
  const masterValue = masterRow?.[detail.masterField ?? masterIdField];
  const hasMaster = masterValue !== undefined && masterValue !== null && masterValue !== '';

  // 자식 검색·정렬·페이지 — 로컬 쿼리 상태(URL 비점유 — 마스터의 URL 키와 충돌하지 않는다).
  // 기본 정렬은 원시값으로 풀어 둔다 — RSC 재렌더로 pane 객체 identity 가 바뀌어도 effect 가 안 다시 돈다.
  const defaultSortKey = pane.defaultSort?.sort ?? '';
  const defaultSortDir = pane.defaultSort?.dir ?? 'asc';
  // 자식 검색 초기값에서 시드한 초기 필터. RSC 재렌더로 searchFilters identity 가 바뀌어도 내용이 같으면
  // 키(직렬화)가 같아 재시드 effect 가 안 다시 돈다(사용자의 자식 검색을 보존) — 기본 정렬 원시값과 같은 패턴.
  const initialFilters = React.useMemo(() => initialFilterValues(searchFilters), [searchFilters]);
  const initialFiltersKey = JSON.stringify(initialFilters);
  const [query, setQuery] = React.useState<ChromeQuery>(() =>
    initialQuery(pageSize, defaultSortKey, defaultSortDir, initialFilters),
  );
  const patchQuery = React.useCallback(
    (patch: Record<string, string | number | null>) => {
      setQuery((prev) => {
        const next: ChromeQuery = { ...prev, filters: { ...prev.filters } };
        for (const [key, value] of Object.entries(patch)) {
          // 정렬 해제(null)는 메타 기본 정렬로 되돌린다 — 마스터의 nuqs 기본값 폴백과 동형.
          if (key === 'sort') next.sort = typeof value === 'string' ? value : defaultSortKey;
          else if (key === 'dir')
            next.dir = value === 'asc' || value === 'desc' ? value : defaultSortDir;
          else if (key === 'page') next.page = typeof value === 'number' ? value : 1;
          else if (key === 'size') next.size = typeof value === 'number' ? value : prev.size;
          else if (value === null || value === '') delete next.filters[key];
          else next.filters[key] = String(value);
        }
        return next;
      });
    },
    [defaultSortKey, defaultSortDir],
  );

  // 마스터 행이 바뀌면 자식 쿼리를 초기화한다(이전 행의 검색·페이지를 새 행에 끌고 가지 않게).
  // 재조회(reloadSeq)는 쿼리를 유지한다 — 마스터의 새로고침이 URL 검색을 유지하는 것과 동형.
  React.useEffect(() => {
    setQuery(initialQuery(pageSize, defaultSortKey, defaultSortDir, initialFilters));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [masterValue, pageSize, defaultSortKey, defaultSortDir, initialFiltersKey]);

  React.useEffect(() => {
    // 마스터 미선택·조회 주소 없음 → 조회하지 않고 안내 상태로 둔다.
    if (!hasMaster || !detail.searchUrl) {
      setAllRows(null);
      setError(false);
      return;
    }
    let cancelled = false; // 선택이 빠르게 바뀔 때 늦게 도착한 응답이 덮지 않게
    setLoading(true);
    fetchDetailRows(bindMasterValue(detail.searchUrl, masterValue as CellValue), detail.dataProp)
      .then((rows) => {
        if (cancelled) return;
        setAllRows(rows);
        setError(false);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [masterValue, reloadSeq, detail.searchUrl, detail.dataProp, pageSize]);

  // 클라이언트 쿼리 적용 — 받아 둔 전체 행에 필터·정렬·페이지(백엔드와 같은 규칙·page clamp).
  const page = React.useMemo(
    () => applyClientGridQuery(allRows ?? [], query, searchFilters),
    [allRows, query, searchFilters],
  );

  // 영속 계약 — 섹션 메타 save_url 이 있을 때만(마스터 그리드의 grid_save_url 게이트와 동일 계약).
  // [저장]이 bulk 를 POST 하고 같은 마스터 값으로 재조회한다(새 행 묶음으로 리마운트 → 드래프트 교체).
  const writeContract = React.useMemo<WriteContract | undefined>(() => {
    const saveUrl = detail.saveUrl;
    if (!saveUrl || !hasMaster) return undefined;
    return {
      commit: async (payload) => {
        await commitGridRows(bindMasterValue(saveUrl, masterValue as CellValue), payload, (values) =>
          toWireValues(columns, values, DETAIL_ID_FIELD),
        );
        toast.success(messages.builder.grid.toast.saved);
        setReloadSeq((n) => n + 1);
        return [...payload.created, ...payload.updated].map((r) => ({ ...r, origin: { ...r.values } }));
      },
    };
  }, [detail.saveUrl, hasMaster, masterValue, columns]);

  // 본문 안내 — 메타 오설정 > 에러 > 마스터 미선택 > 자식 0행 순(전부 골격 유지). 필터 무매칭은 크롬 기본 문구.
  const emptyOverride = !detail.searchUrl
    ? t.noSearchUrl
    : error
      ? t.error
      : allRows === null
        ? t.pickRow
        : allRows.length === 0
          ? t.empty
          : undefined;

  return (
    <div
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
      style={{ flexGrow: grow }}
      data-detail-section={detail.name}
    >
      {/* 조회 실패 안내 바 — 그리드를 대체하지 않고 위에 끼운다(무슨 일·다음 행동, §7.6) */}
      {error && (
        <div className="mb-2 flex shrink-0 items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2">
          <span className="text-sm text-destructive">{t.error.title}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setReloadSeq((n) => n + 1)}>
            {messages.error.retry}
          </Button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <GridChrome
          columns={columns}
          rows={page.items}
          total={page.total}
          idField={DETAIL_ID_FIELD}
          searchFilters={searchFilters}
          pageSize={pageSize}
          buttons={toGridButtons(pane.buttons)}
          writeContract={writeContract}
          query={query}
          setQuery={patchQuery}
          isPending={loading}
          // 내보내기 — 자식 전체 행에 현재 필터·정렬만 적용한 전량(클라이언트 쿼리·페이지 무관).
          fetchAllRows={(q) =>
            Promise.resolve(filterSortRows(allRows ?? [], { filters: q.filters, sort: q.sort, dir: q.dir }, searchFilters))
          }
          // 자식 데이터 출처로 그리드를 식별해 정렬·검색·페이지 리마운트를 넘어 스크롤 위치를 잇는다.
          scrollKey={`detail:${detail.searchUrl ?? detail.name}`}
          refresh={() => setReloadSeq((n) => n + 1)}
          // 자식 컬럼 순위 영속(menu_detail_columns PATCH) — RSC 재조회는 하지 않는다(마스터 그리드가
          // 리마운트되며 활성 행이 풀려 상세가 사라지므로). 순서는 PATCH 로 영속·화면은 낙관 순서 유지.
          persistColumnRank={(id, gridRank) => updateDetailColumn(id, { gridRank })}
          onReorderResult={(ok) =>
            ok ? toast.success(messages.grid.reorderSaved) : toast.error(messages.grid.reorderFailed)
          }
          emptyOverride={emptyOverride}
        />
      </div>
    </div>
  );
}
