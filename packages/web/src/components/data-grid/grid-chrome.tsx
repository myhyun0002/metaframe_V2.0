'use client';

import * as React from 'react';
import { ChevronDown, ChevronsUpDown, ChevronUp, GripVertical, Loader2 } from 'lucide-react';
import { useConfirmDialog } from '@metaframe/web/components/data-grid/confirm-dialog';
import { DataGridPagination } from '@metaframe/web/components/data-grid/pagination';
import { DraftGrid } from '@metaframe/web/components/data-grid/draft-grid';
import { SearchFilters } from '@metaframe/web/components/data-grid/search-filters';
import { useUnsavedGuard } from '@metaframe/web/components/data-grid/unsaved-guard';
import type { GridColumn, SearchFilter } from '@metaframe/web/lib/grid/columns';
import { toEnvelope, type RowValues, type TreeConfig, type WriteContract } from '@metaframe/web/lib/grid/types';
import type { GridButton, ScreenApi } from '@metaframe/web/lib/grid/buttons';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';
import type { GridRow } from '@metaframe/web/lib/api';

/**
 * 그리드 크롬 — 검색폼·정렬 헤더·리사이즈/재정렬·페이저·busy 오버레이를 가진 공용 제어 표면.
 *
 * 역할: "이미 처리된 한 페이지(rows·total)"와 쿼리 상태(query/setQuery)를 주입받아, 데이터가 어디서
 *  오는지 모른 채 동작한다 — 마스터(ServerGridControls)는 URL(nuqs)+RSC 재조회를, 상세(DetailGridSection)는
 *  로컬 상태+클라이언트 쿼리를 꽂는다(검색·정렬·페이징·버튼이 완전 동형). 표 자체는 서버 행을 봉투로 시드한
 *  DraftGrid 가 그리고(displayMode='read'·헤더 주입·footer=페이저), 버튼은 4분면 바로 DraftGrid 가 그린다.
 * 운영: 미저장 편집이 있는 채로 검색·정렬·페이지를 바꾸면 이탈 다이얼로그로 확인받는다(계속=드래프트 폐기 —
 *  영속 계약이 있는 그리드만). 행 묶음이 바뀌면 시드 키로 DraftGrid 를 리마운트한다(새 진실로 교체). 정렬
 *  허용 필드는 데이터 소유측(백엔드 화이트리스트/클라 쿼리)이 권위다.
 */

/** 크롬이 소비하는 쿼리 상태 — 누가 들고 있든(URL/로컬) 같은 형상으로 주입한다. */
export interface ChromeQuery {
  sort: string; // ''=정렬 없음(중립)
  dir: 'asc' | 'desc';
  page: number;
  size: number;
  filters: Record<string, string>; // 필터 키 → 값(''=미적용)
}

export interface GridChromeProps {
  columns: GridColumn[];
  rows: GridRow[]; // 현재 페이지 행(검색·정렬·슬라이스 적용 후)
  total: number; // 필터 후 전체 건수(페이저 계산용)
  idField: string; // 행 식별 필드명(row[idField] 가 봉투 serverId)
  searchFilters: SearchFilter[]; // 메타 주도 컬럼별 검색 위젯 명세(비면 검색 바 없음)
  pageSize: number; // 기본 페이지 크기
  pageSizeOptions?: number[];
  buttons?: GridButton[]; // 정규화 액션 버튼(메타 menu_buttons/menu_detail_buttons)
  fixedColumns?: number | null; // 좌측 틀고정 컬럼 수 — null/0=고정 없음
  onActiveRowChange?: (values: RowValues | null) => void; // 활성 행 통지 — master-detail 자식 조회 신호
  writeContract?: WriteContract; // 영속 계약(저장 버튼·이탈 경고 게이트) — 호출측이 데이터 출처에 맞게 만든다
  query: ChromeQuery;
  setQuery(patch: Record<string, string | number | null>): void; // null=키 해제
  isPending: boolean; // 쿼리 변경→새 행 도착 사이(busy 오버레이)
  // 현재 검색조건 전체 행(내보내기) — 마스터=서버 재조회·상세=클라 전체 행.
  fetchAllRows(q: {
    filters: Record<string, string>;
    sort?: string;
    dir?: 'asc' | 'desc';
    total: number;
  }): Promise<GridRow[]>;
  refresh(): void; // 데이터 재조회(refresh 버튼)
  // 헤더 드래그 재정렬의 컬럼 순위 영속(마스터=menu_columns·상세=menu_detail_columns PATCH).
  persistColumnRank(columnId: string, gridRank: number): Promise<unknown>;
  // 재정렬 영속 후 메타 재조회(성공=새 순서·실패=서버 상태 재동기화). 생략하면 낙관 순서가 그대로 진실
  // (상세 그리드 — RSC 재조회가 마스터 선택을 풀기 때문에 재조회 없이 로컬 순서를 유지한다).
  onReorderSettled?(): void;
  onReorderResult?(ok: boolean): void; // 재정렬 결과 통지(토스트는 호출측 — 크롬은 표면만)
  emptyOverride?: { title: string; body: string }; // 외부 상태 안내(마스터 미선택 등) — 골격은 불변
  scrollKey?: string; // 그리드 식별 키 — 정렬·검색·페이지 리마운트를 넘어 가로 스크롤을 잇는다(데이터 출처별 고유)
  // 행 다중선택(읽기 그리드·옵셔널 additive) — 주입 시 선두 체크박스 열·헤더 전체선택이 그려진다(행 식별자=idField
  // 기준). 운영 목록(계정 등)이 하단 액션바로 일괄 처리에 쓴다. 미주입이면 열이 없다(기존 그리드 불변).
  selection?: { selectedIds: Set<string>; onSelectionChange: (ids: Set<string>) => void };
  // 트리 모드(read 그리드·옵셔널) — 주입 시 표를 parentId 계층으로 들여쓰기·토글 렌더한다(DraftGrid 로 통과).
  // 트리는 전체를 한 화면에 펼쳐야 계층이 보존되므로 페이지 슬라이스를 하지 않는다 — 푸터는 총 건수·단일
  // 페이지만 표시하고 페이지 크기 선택칸은 숨긴다(쪽나눔이 없어 죽은 선택칸이 되지 않게). 미주입이면 기존 평면 그리드 그대로.
  treeConfig?: TreeConfig;
}

const DEFAULT_PAGE_SIZE_OPTIONS = [20, 50, 100];
// 헤더 드래그 리사이즈가 줄일 수 있는 최소 칼럼 폭(px) — 너무 좁아 사라지는 칼럼 방지.
const MIN_COL_WIDTH = 60;
// 이만큼 가로로 움직이면 "클릭(정렬)"이 아니라 "재정렬 드래그"로 본다.
const REORDER_PX = 4;

// 행 묶음(rows 참조)별 시드 키 시퀀스 — 재조회로 행이 바뀌면 DraftGrid 를 리마운트해 새로 시드한다.
let seedSeq = 0;

export function GridChrome({
  columns,
  rows,
  total,
  idField,
  searchFilters,
  pageSize,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  buttons = [],
  fixedColumns,
  onActiveRowChange,
  writeContract,
  query,
  setQuery,
  isPending,
  fetchAllRows,
  refresh,
  persistColumnRank,
  onReorderSettled,
  onReorderResult,
  emptyOverride,
  scrollKey,
  selection,
  treeConfig,
}: GridChromeProps) {
  // 헤더 드래그 재정렬의 낙관 순서 — 드롭 즉시 화면에 반영하고, 서버 진실(props 갱신)이 오면 해제한다.
  const [orderOverride, setOrderOverride] = React.useState<string[] | null>(null);
  React.useEffect(() => setOrderOverride(null), [columns]);
  const cols = React.useMemo(() => {
    if (!orderOverride) return columns;
    const byKey = new Map(columns.map((c) => [c.key, c]));
    return orderOverride
      .map((k) => byKey.get(k))
      .filter((c): c is GridColumn => c !== undefined)
      // 영속 성공 시 서버 순위가 1..N 이므로 같은 값으로 맞춘다 — 메타 재조회 없이 연속 드래그해도
      // "바뀐 컬럼만" PATCH 판별(prev 비교)이 어긋나지 않는다.
      .map((c, i) => ({ ...c, gridRank: i + 1 }));
  }, [columns, orderOverride]);

  const filterKeys = React.useMemo(() => searchFilters.flatMap((f) => f.keys), [searchFilters]);
  const sortKey = query.sort;
  const sortDir = query.dir;
  const page = query.page;
  const size = query.size;

  // 미저장 편집(드래프트) 추적 — 쿼리 변경(검색·정렬·페이지)·재정렬은 행을 통째로 교체하므로,
  // dirty 가 있으면 이탈 다이얼로그로 확인받고 진행한다(계속=드래프트 폐기). 새로고침·탭닫기는 beforeunload.
  // 경고는 영속 가능한 그리드(writeContract 有)에서만 — 휘발 편집은 이동을 막을 이유가 없다.
  const dirtyRef = React.useRef(false);
  const { requestLeave, dialog: unsavedDialog } = useUnsavedGuard(() => !!writeContract && dirtyRef.current);
  // '저장 안 하고 이동' 확정 횟수 — 시드 키에 섞어 DraftGrid 를 리마운트한다(쿼리 불변 이탈도 드래프트 폐기 보장).
  const [discardSeq, setDiscardSeq] = React.useState(0);
  // 이탈 공용 래퍼 — dirty 인 채 진행이 확정되면(다이얼로그 '이동') 드래프트를 실제로 폐기하고 동작을 실행한다.
  const leaveDraft = React.useCallback(
    (action: () => void) =>
      requestLeave(() => {
        if (dirtyRef.current) setDiscardSeq((n) => n + 1);
        action();
      }),
    [requestLeave],
  );
  const guardedSetQuery = React.useCallback(
    (patch: Record<string, string | number | null>) => leaveDraft(() => setQuery(patch)),
    [leaveDraft, setQuery],
  );

  const filterValues = React.useMemo(() => {
    const values: Record<string, string> = {};
    for (const key of filterKeys) values[key] = query.filters[key] ?? '';
    return values;
  }, [filterKeys, query.filters]);
  const hasActiveFilter = filterKeys.some((key) => filterValues[key].trim() !== '');

  // 자동 디바운스 검색 — 필터만 반영하고 정렬은 유지한다.
  const applyFilters = React.useCallback(
    (patch: Record<string, string | null>) => guardedSetQuery({ ...patch, page: 1 }),
    [guardedSetQuery],
  );
  // 명시적 조회·리셋 — 필터 반영 + 정렬을 해제(중립)로 되돌리고 1페이지로(초기 로드와 같은 상태).
  const applyFiltersResetSort = React.useCallback(
    (patch: Record<string, string | null>) =>
      guardedSetQuery({ ...patch, page: 1, sort: null, dir: null }),
    [guardedSetQuery],
  );

  // 칼럼 리사이즈 — 로컬 폭(서버/메타 저장 안 함, 새로고침 시 초기화). effective = 리사이즈 > gridWidth > auto.
  const [colWidths, setColWidths] = React.useState<Record<string, number>>({});
  const tableRef = React.useRef<HTMLTableElement>(null);
  const effWidth = (col: GridColumn): number | undefined => colWidths[col.key] ?? col.width ?? undefined;

  // DraftGrid 에 넘길 데이터 컬럼 — 유효폭(리사이즈 > 메타) 반영. 폭이 전부 없으면 auto 레이아웃 유지.
  const effCols = React.useMemo(
    () => cols.map((col) => ({ ...col, width: effWidth(col) ?? null })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cols, colWidths],
  );

  // 한 페이지 → 드래프트 봉투 시드. 행 묶음(참조)마다 키를 발급해 재조회 시 DraftGrid 를 리마운트한다.
  const seedRows = React.useMemo(() => rows.map((r) => toEnvelope(r, idField)), [rows, idField]);
  const seedKeys = React.useRef(new WeakMap<object, number>());
  let seedKey = seedKeys.current.get(rows);
  if (seedKey === undefined) {
    seedSeq += 1;
    seedKey = seedSeq;
    seedKeys.current.set(rows, seedKey);
  }

  // 행 대상 액션(엔티티 적용 등)의 사용자 확인 — 커스텀 다이얼로그(§7.1)를 Promise 로 핸들러에 준다.
  const { confirm, dialog: confirmDialog } = useConfirmDialog();

  // 화면(데이터 출처) 동작 — 버튼 레지스트리(refresh·export)가 소비한다. 재조회도 이탈 경고를 거친다.
  const screen: ScreenApi = {
    refresh: () => leaveDraft(refresh),
    fetchAllRows: () =>
      fetchAllRows({
        filters: filterValues,
        sort: sortKey || undefined,
        dir: sortKey ? sortDir : undefined,
        total,
      }),
    columns: effCols,
    confirm,
  };

  // 헤더 라벨 드래그 재정렬 — 드롭 경계 표시용 상태(렌더)와 판정용 ref(리스너).
  const [dropAt, setDropAt] = React.useState<number | null>(null);
  const dropRef = React.useRef<number | null>(null);
  const [savingOrder, setSavingOrder] = React.useState(false);
  // 임계를 넘겨 실제로 재정렬 드래그가 진행 중인지 — 커서를 grab→grabbing 으로 바꾸는 표시용.
  const [reordering, setReordering] = React.useState(false);

  // 데이터 컬럼 th 만 — 선두 열(행핸들·선택 체크박스)은 키가 __ 로 시작해 측정·드롭 판정에서 제외한다.
  function dataColThs(): HTMLElement[] {
    const ths = tableRef.current?.querySelectorAll<HTMLElement>('thead th[data-colkey]') ?? [];
    return [...ths].filter((th) => !(th.dataset.colkey ?? '').startsWith('__'));
  }

  // 새 순서대로 표시 컬럼에 gridRank 1..N 을 재부여하고, 값이 바뀐 컬럼만 PATCH 로 영속한다.
  // 성공·실패 모두 onReorderSettled 로 메타 진실을 다시 그린다(실패=낙관 순서 원복+통지).
  async function applyReorder(from: number, to: number) {
    const insertAt = to > from ? to - 1 : to;
    if (insertAt === from) return;
    const next = [...cols];
    const [moved] = next.splice(from, 1);
    next.splice(insertAt, 0, moved);
    setOrderOverride(next.map((c) => c.key)); // 드롭 즉시 화면 반영(낙관)
    const changes = next
      .map((c, i) => ({ id: c.id, rank: i + 1, prev: c.gridRank }))
      .filter((ch) => ch.prev !== ch.rank);
    setSavingOrder(true);
    try {
      for (const ch of changes) await persistColumnRank(ch.id, ch.rank);
      onReorderResult?.(true);
    } catch {
      setOrderOverride(null); // 원래 순서로 원복
      onReorderResult?.(false);
    } finally {
      setSavingOrder(false);
      onReorderSettled?.(); // 성공=새 순서, 실패=실제 서버 상태로 재동기화(생략 시 낙관 순서 유지)
    }
  }

  // 헤더 라벨 영역 mousedown — 가로 ≥REORDER_PX 드래그면 재정렬 모드(클릭=정렬 토글 유지).
  function startReorder(event: React.MouseEvent, from: number) {
    if (event.button !== 0 || savingOrder) return;
    const startX = event.clientX;
    let active = false;
    const onMove = (e: MouseEvent) => {
      if (!active && Math.abs(e.clientX - startX) >= REORDER_PX) {
        active = true;
        setReordering(true); // 임계 돌파 → 커서를 grabbing 으로
      }
      if (!active) return;
      // 포인터 x 가 어느 데이터 헤더의 중앙보다 왼쪽이면 그 앞이 드롭 경계, 전부 지나면 맨 뒤.
      const ths = dataColThs();
      let drop = ths.length;
      for (let i = 0; i < ths.length; i++) {
        const r = ths[i].getBoundingClientRect();
        if (e.clientX < r.left + r.width / 2) {
          drop = i;
          break;
        }
      }
      dropRef.current = drop;
      setDropAt(drop);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      const drop = dropRef.current;
      dropRef.current = null;
      setDropAt(null);
      setReordering(false);
      if (!active || drop === null) return;
      // 드래그로 끝난 마우스업 직후의 click 1회 무효화 — 정렬 토글로 새지 않게.
      window.addEventListener(
        'click',
        (e) => {
          e.stopPropagation();
          e.preventDefault();
        },
        { capture: true, once: true },
      );
      // 재정렬도 재조회로 행을 교체한다 — 미저장 편집이 있으면 확인 후 진행(확정 시 드래프트 폐기).
      leaveDraft(() => void applyReorder(from, drop));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  // 트리 모드는 전체를 한 화면에 펼친다(페이지 슬라이스 없음) — 푸터는 총 건수·단일 페이지만 보인다.
  const treeMode = !!treeConfig;
  const totalPages = treeMode ? 1 : Math.max(1, Math.ceil(total / size));
  const safePage = treeMode ? 1 : Math.min(Math.max(1, page), totalPages);

  function onSort(col: GridColumn) {
    // 헤더 클릭 3단계 순환: (다른 열) 기본 방향 → 반대 방향 → 정렬 해제. 정렬이 바뀌면 1페이지로.
    if (sortKey !== col.key) {
      // 비활성 열 → 그 열의 기본 방향으로 정렬 시작
      guardedSetQuery({ sort: col.key, dir: col.defaultSortDir, page: 1 });
    } else if (sortDir === col.defaultSortDir) {
      // 1단계(기본 방향) → 2단계(반대 방향)
      guardedSetQuery({ dir: col.defaultSortDir === 'asc' ? 'desc' : 'asc', page: 1 });
    } else {
      // 2단계(반대 방향) → 정렬 해제: 쿼리 키 제거 → 기본 순서·중립 아이콘
      guardedSetQuery({ sort: null, dir: null, page: 1 });
    }
  }

  // 데이터 컬럼 헤더 내용 — DraftGrid 가 주입받아 그린다(정렬 버튼·재정렬 드래그·리사이즈 핸들·드롭 경계).
  function renderHeaderCell(def: { key: string; width?: number | null }, index: number) {
    const col = cols[index];
    if (!col) return null;
    const active = sortKey === col.key;
    const w = def.width ?? undefined;
    return (
      <>
        {/* 헤더는 메타 정렬과 무관하게 항상 가운데. 고정폭이면 여기서 패딩을 준다.
            라벨 영역 mousedown 후 가로 드래그=컬럼 재정렬, 클릭(<임계)=정렬 토글.
            cursor-grab(드래그 중 grabbing)·hover 시 grip 아이콘으로 "끌 수 있음"을 알린다. */}
        <div
          className={cn(
            'group flex min-w-0 items-center justify-center gap-1',
            w && 'px-4',
            reordering ? 'cursor-grabbing' : 'cursor-grab',
          )}
          onMouseDown={(e) => startReorder(e, index)}
          title={messages.grid.reorderHint}
        >
          {/* 평소 숨김·헤더 hover 시 옅은 회색으로 등장(보조 단서 — 정렬 아이콘과 겹치지 않게 라벨 왼쪽). */}
          <GripVertical
            aria-hidden
            data-grip
            className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 opacity-0 transition-opacity group-hover:opacity-100"
          />
          <button
            type="button"
            onClick={() => onSort(col)}
            // 활성 강조는 배경/색만 바꾼다(박스 크기 불변=정렬 토글해도 레이아웃 안 밀림).
            className={cn(
              'inline-flex min-w-0 items-center gap-1 rounded-md px-2 py-1 transition-colors',
              active ? 'bg-primary/10 text-foreground' : 'hover:bg-muted-foreground/10',
            )}
            aria-label={messages.grid.sortBy(col.header)}
          >
            <span className="truncate">{col.header}</span>
            {active ? (
              sortDir === 'asc' ? (
                <ChevronUp className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              )
            ) : (
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
            )}
          </button>
        </div>
        {/* 재정렬 드롭 경계 표시 — 포인트 컬러 세로 바(맨 뒤 드롭은 마지막 헤더의 우측에). */}
        {dropAt === index && (
          <span aria-hidden data-drop className="absolute left-0 top-0 h-full w-0.5 bg-primary" />
        )}
        {dropAt === cols.length && index === cols.length - 1 && (
          <span aria-hidden data-drop className="absolute right-0 top-0 h-full w-0.5 bg-primary" />
        )}
        {/* 우측 경계 드래그 핸들 — 칼럼 폭 조절(정렬·재정렬로 전파 안 됨). */}
        <div
          onMouseDown={(e) => startResize(e, col)}
          className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize select-none hover:bg-primary/40"
          aria-hidden
        />
      </>
    );
  }

  // 헤더 경계 드래그 시작 — 현재 렌더된 데이터 칼럼 폭을 측정·고정(첫 드래그에 안 튀게)하고 이 칼럼만 dx 로 조절.
  function startResize(event: React.MouseEvent, col: GridColumn) {
    event.preventDefault();
    event.stopPropagation(); // 정렬 토글·재정렬 드래그로 전파 금지
    const startX = event.clientX;
    const measured: Record<string, number> = {};
    for (const th of dataColThs()) {
      measured[th.dataset.colkey!] = th.getBoundingClientRect().width;
    }
    const startW = measured[col.key] ?? MIN_COL_WIDTH;
    setColWidths(measured); // 전 데이터 칼럼 폭 고정 → fixed 레이아웃 전환
    function onMove(e: MouseEvent) {
      const next = Math.max(MIN_COL_WIDTH, startW + (e.clientX - startX));
      setColWidths((prev) => ({ ...prev, [col.key]: next }));
    }
    function onUp() {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  // 본문 빈 안내 — 외부 상태(emptyOverride)가 우선, 아니면 초기 빈/검색 무매칭을 문구로만 구분(골격 불변).
  const empty = emptyOverride ?? (hasActiveFilter ? messages.grid.noMatch : messages.empty);

  return (
    // 그리드 카드 — 검색폼·표·페이저·버튼을 한 표면(bg-card)으로 묶어, 콘텐츠 바닥(background-deep)
    // 위에 테두리·그림자로 떠 보이게 한다. master-detail 은 좌/우 패널이 각각 이 카드가 된다.
    <div className="flex h-full min-h-0 flex-col gap-3 rounded-md border border-border bg-card p-3 shadow-sm">
      {/* 검색 폼 영역(컬럼별 입력칸 + 조회·리셋). 검색칸이 없으면 렌더 안 함 */}
      <SearchFilters
        filters={searchFilters}
        values={filterValues}
        onApply={applyFilters}
        onApplyResetSort={applyFiltersResetSort}
      />

      {/* 표 본체 — 한 페이지를 봉투로 시드한 DraftGrid(읽기 표시·편집 본체 공유). 정렬/리사이즈/재정렬 헤더는
          renderHeaderCell 로, 페이저는 footer 슬롯으로, 버튼은 4분면 바로 들어간다. 쿼리 라운드트립(isPending)
          동안 이 영역 위에만 은은한 dim+스피너 오버레이를 띄우고(§7.5), 해소 시 행 묶음이 바뀌어 시드 키로
          리마운트된다(stuck 없음). */}
      <div className="relative flex min-h-0 flex-1 flex-col" aria-busy={isPending}>
        <DraftGrid
          key={`${seedKey}-${discardSeq}`}
          columns={effCols}
          initialRows={seedRows}
          displayMode="read"
          fixedColumns={fixedColumns ?? 0}
          treeConfig={treeConfig}
          scrollKey={scrollKey}
          scrollPageKey={page}
          tableRef={tableRef}
          renderHeaderCell={renderHeaderCell}
          writeContract={writeContract}
          buttons={buttons}
          screen={screen}
          onDirtyChange={(d) => {
            dirtyRef.current = d;
          }}
          onActiveRowChange={onActiveRowChange}
          rowSelection={
            selection
              ? { selectedIds: selection.selectedIds, onChange: selection.onSelectionChange }
              : undefined
          }
          // 행 0개여도 그리드 골격(검색폼·헤더·페이저)은 그대로 — 본문에만 빈 안내를 띄운다(빈 결과 ≠ 에러).
          emptyTitle={empty.title}
          emptyBody={empty.body}
          // 푸터(고정 높이): 총 건수·페이지 크기·위치·번호 페이저 — 하단 버튼 바는 이 아래에 온다.
          footer={
            <DataGridPagination
              page={safePage}
              totalPages={totalPages}
              total={total}
              pageSize={size}
              pageSizeOptions={pageSizeOptions}
              onPageChange={(p) => guardedSetQuery({ page: p })}
              onPageSizeChange={(s) => guardedSetQuery({ size: s, page: 1 })}
              hidePageSize={treeMode}
            />
          }
        />
        {/* busy 오버레이 — 반투명 dim + 중앙 스피너. 표 위만 덮고(헤더·페이저 클릭 유지) 100ms 내 뜬다.
            §7.3: 옅은 솔리드 dim(과하지 않게) + 포인트 컬러 스피너. 해소 시 자동 제거. */}
        {isPending && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-background/55">
            <span className="flex items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm font-medium text-foreground shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />
              {messages.grid.loading}
            </span>
          </div>
        )}
      </div>

      {/* 미저장 편집 이탈 확인 다이얼로그(검색·정렬·페이지·재정렬·재조회가 dirty 일 때 띄운다) */}
      {unsavedDialog}
      {/* 행 대상 액션 확인 다이얼로그(파괴적 스키마 변경 등 — ScreenApi.confirm 이 띄운다) */}
      {confirmDialog}
    </div>
  );
}
