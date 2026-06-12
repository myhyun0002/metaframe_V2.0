'use client';

import * as React from 'react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 재사용 표 셸(순수 표현) — 단일 Grid 의 server·draft 두 경로가 공유하는 표 골격 한 벌.
 *
 * 역할: 그리드 내부 스크롤 컨테이너 + sticky 헤더 + table-layout(고정폭 있으면 fixed) + 컬럼별 너비/정렬/넘침을
 *  소유한다. 헤더 셀과 본문 셀의 "내용"은 호출측 렌더 프롭(renderHeader/renderCell)이 정한다 — 읽기는 정렬
 *  버튼·리사이즈 핸들·포맷 셀을, 편집은 평이한 라벨·입력칸을 넣는다. 표 마크업을 두 번 만들지 않게(§3.5) 한 곳에 둔다.
 *  셀 범위 선택(클립보드 복사/붙여넣기)을 위한 배선은 전부 선택적(optional) — 안 주면 현행 표 그대로다.
 * 운영: 상태 없는 표현 컴포넌트. 행이 0개면 호출측이 준 emptyRow(<tr>)를 본문에 그린다(3상태 판단은 호출측 책임).
 */

/** 셸이 한 컬럼을 배치하는 데 필요한 최소 정보 — 키·유효폭(px)·본문 셀 정렬. */
export interface ShellColumn {
  key: string;
  width?: number | null; // px 유효폭(리사이즈/메타). null/undefined = 자동
  align?: 'left' | 'center' | 'right'; // 본문 셀 가로 정렬(헤더는 항상 가운데)
}

/** 범위 선택 시 셀 표시 상태 — selected=범위 안, active=앵커 셀(범위 시작점). */
export type ShellCellState = 'selected' | 'active' | null;

// 그리드 스크롤 위치 보존 — 서버 소스 그리드는 정렬·검색·페이지 변경 시 새 행으로 셸을 리마운트하므로
// (데이터 교체) 스크롤 컨테이너가 0 으로 튄다. 리마운트를 넘겨 위치를 잇기 위해 모듈 스코프(브라우저 세션
// 한정)에 보관한다. 가로(scrollLeft)는 그리드 식별 키로 — 정렬·검색·페이지와 무관하게 유지한다. 세로
// (scrollTop)는 그 키+페이지로 — 같은 페이지(정렬·검색)면 유지되고 페이지가 바뀌면 새 키라 맨 위에서 시작한다.
const horizontalByGrid = new Map<string, number>();
const verticalByPage = new Map<string, number>();

export function GridShell<Col extends ShellColumn, Row>({
  columns,
  rows,
  rowKey,
  tableRef,
  containerRef,
  containerProps,
  renderHeader,
  renderCell,
  cellClassName,
  cellTitle,
  headerTitle,
  emptyRow,
  onCellMouseDown,
  cellStateClass,
  rowClassName,
  fixedColumns = 0,
  scrollKey,
  scrollPageKey,
}: {
  columns: Col[];
  rows: Row[];
  rowKey: (row: Row, index: number) => string;
  tableRef?: React.Ref<HTMLTableElement>;
  containerRef?: React.Ref<HTMLDivElement>; // 스크롤 컨테이너 ref(범위선택 훅이 포커스·자동 스크롤에 쓴다)
  containerProps?: React.HTMLAttributes<HTMLDivElement>; // 컨테이너에 펼칠 핸들러(tabIndex·onKeyDown·onCopy·onPaste 등)
  renderHeader: (col: Col, index: number) => React.ReactNode; // <th> 안 내용
  renderCell: (col: Col, row: Row, rowIndex: number) => React.ReactNode; // <td> 안 내용
  cellClassName?: (col: Col) => string; // 본문 셀 추가 클래스(예: 숫자 등폭)
  cellTitle?: (col: Col, row: Row) => string | undefined; // 본문 셀 title(넘침 툴팁)
  headerTitle?: (col: Col) => string | undefined; // 헤더 셀 title
  emptyRow?: React.ReactNode; // rows 가 0개일 때 본문에 그릴 <tr>
  onCellMouseDown?: (rowIndex: number, colIndex: number, e: React.MouseEvent) => void; // 본문 셀 mousedown(범위선택 시작). 주면 td 에 data-row/col 좌표도 박힌다
  cellStateClass?: (rowIndex: number, colIndex: number) => string | undefined; // 셀 상태색(선택·dirty·에러 등) 클래스 — 호스트가 단일 출처(cell-state)로 계산
  rowClassName?: (row: Row, rowIndex: number) => string | undefined; // 행(tr) 추가 클래스(예: 신규 행 강조)
  fixedColumns?: number; // 좌측 틀고정 컬럼 수(셸 좌표 — 선두 열 포함). 가로 스크롤에 sticky 고정. 0=고정 없음
  scrollKey?: string; // 그리드 식별 키(화면별 데이터 출처) — 가로 스크롤 보존 단위. 미지정=보존 안 함(드래프트 빌더)
  scrollPageKey?: string | number; // 현재 페이지 식별 — 세로 스크롤 보존 단위(페이지가 바뀌면 맨 위에서 시작)
}) {
  // 고정폭(메타/리사이즈)이 하나라도 있으면 table-layout:fixed 로 폭을 권위화(넘침 truncate)·없으면 auto.
  const hasFixedWidth = columns.some((col) => col.width != null);

  // 틀고정 — 좌측 fixedCount개 th/td 를 position:sticky 로 고정한다. 각 컬럼의 left = 앞 고정 컬럼 폭의
  // 누적합인데, auto 폭 컬럼도 고정할 수 있도록 렌더된 헤더 셀을 실측한다(폭 변화는 ResizeObserver 가 따라감).
  const fixedCount = Math.min(Math.max(fixedColumns, 0), columns.length);
  const [fixedLefts, setFixedLefts] = React.useState<number[]>([]);
  const innerTableRef = React.useRef<HTMLTableElement | null>(null);
  // 외부 tableRef(호출측의 헤더 측정용)와 내부 실측 ref 를 한 콜백으로 합쳐 단다.
  const setTableRef = React.useCallback(
    (el: HTMLTableElement | null) => {
      innerTableRef.current = el;
      if (typeof tableRef === 'function') tableRef(el);
      else if (tableRef) (tableRef as React.MutableRefObject<HTMLTableElement | null>).current = el;
    },
    [tableRef],
  );
  React.useLayoutEffect(() => {
    if (fixedCount === 0) return;
    const table = innerTableRef.current;
    if (!table) return;
    const measure = () => {
      const ths = table.querySelectorAll<HTMLElement>('thead th');
      const lefts: number[] = [];
      let acc = 0;
      for (let i = 0; i < fixedCount; i++) {
        lefts.push(acc);
        acc += ths[i]?.offsetWidth ?? 0;
      }
      // 같은 값이면 상태를 안 바꿔 재렌더 루프를 막는다.
      setFixedLefts((prev) =>
        prev.length === lefts.length && prev.every((v, i) => v === lefts[i]) ? prev : lefts,
      );
    };
    measure();
    // 컬럼 폭이 바뀌는 모든 경우(리사이즈·데이터 변화·뷰포트)를 헤더 셀 관찰로 따라간다.
    const observer = new ResizeObserver(measure);
    table.querySelectorAll<HTMLElement>('thead th').forEach((th) => observer.observe(th));
    return () => observer.disconnect();
  }, [fixedCount, columns.length]);

  // 고정 셀의 sticky 스타일 — 실측 left. 측정 전(첫 페인트)엔 0 으로 시작해 layout effect 가 곧바로 보정한다.
  const fixedStyle = (index: number): React.CSSProperties | undefined =>
    index < fixedCount ? { position: 'sticky', left: fixedLefts[index] ?? 0 } : undefined;

  // 스크롤 컨테이너 DOM 을 직접 잡는 내부 ref — 외부 containerRef(범위선택 훅)와 한 콜백으로 합쳐 단다.
  const innerContainerRef = React.useRef<HTMLDivElement | null>(null);
  const setContainerRef = React.useCallback(
    (el: HTMLDivElement | null) => {
      innerContainerRef.current = el;
      if (typeof containerRef === 'function') containerRef(el);
      else if (containerRef) (containerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
    },
    [containerRef],
  );

  // 세로 보존 키 = 그리드 키 + 페이지. 둘 다 있을 때만 세로를 보존한다(가로는 그리드 키만으로).
  const verticalKey = scrollKey != null && scrollPageKey != null ? `${scrollKey}::${scrollPageKey}` : undefined;

  // 스크롤할 때마다 현재 위치를 모듈 스코프에 저장한다 — 다음 리마운트가 이 값을 잇는다.
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (scrollKey != null) horizontalByGrid.set(scrollKey, el.scrollLeft);
    if (verticalKey != null) verticalByPage.set(verticalKey, el.scrollTop);
    containerProps?.onScroll?.(e);
  };

  // 마운트 1회 — 직전 인스턴스가 저장한 위치로 스크롤을 복원한다(리마운트로 데이터만 바뀌고 위치는 잇게).
  // 첫 진입(저장값 없음)은 0 그대로. 페이지가 바뀌면 세로 키가 새로워 저장값이 없어 맨 위에서 시작한다.
  React.useLayoutEffect(() => {
    if (scrollKey == null) return;
    const el = innerContainerRef.current;
    if (!el) return;
    const left = horizontalByGrid.get(scrollKey);
    if (left != null) el.scrollLeft = left;
    const top = verticalKey != null ? verticalByPage.get(verticalKey) : undefined;
    if (top != null) el.scrollTop = top;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={setContainerRef}
      {...containerProps}
      onScroll={handleScroll}
      // outline-none: 컨테이너가 키 네비용 포커스(tabIndex)를 받을 때 표 전체에 뜨는 브라우저 기본
      // 파란 아웃라인을 끈다 — 포커스 표시는 활성 셀 링(cell-state)이 담당한다.
      className={cn(
        'min-h-0 flex-1 overflow-auto rounded-lg border outline-none focus:outline-none focus-visible:outline-none',
        containerProps?.className,
      )}
    >
      {/* min-w-full: 좁으면 가로를 채우고, 고정폭 합이 컨테이너를 넘으면 테이블이 커져 가로 스크롤이 생긴다. */}
      <table
        ref={setTableRef}
        className="min-w-full caption-bottom border-separate border-spacing-0 text-sm"
        style={{ tableLayout: hasFixedWidth ? 'fixed' : 'auto' }}
      >
        <thead className="sticky top-0 z-10 bg-muted">
          <tr>
            {columns.map((col, index) => {
              const w = col.width ?? undefined;
              const isLast = index === columns.length - 1;
              return (
                <th
                  key={col.key}
                  // 컬럼 키 좌표 — 헤더 측정(리사이즈)·드롭 경계 판정이 인덱스 대신 키로 th 를 찾게 한다.
                  data-colkey={col.key}
                  // 고정폭이면 그 px 로 고정(width+minWidth)·넘치면 안쪽에서 잘린다. 패딩은 안쪽 내용이 갖는다.
                  // 틀고정 컬럼이면 sticky+left 가 합쳐진다.
                  style={{ ...(w ? { width: w, minWidth: w } : undefined), ...fixedStyle(index) }}
                  title={headerTitle?.(col)}
                  className={cn(
                    'relative h-11 border-b align-middle font-medium text-muted-foreground',
                    !isLast && 'border-r',
                    w ? 'overflow-hidden' : 'px-4',
                    // 틀고정 헤더 — 가로 스크롤로 밀려드는 일반 헤더 위에 불투명하게 떠야 한다(자체 배경+z).
                    index < fixedCount && 'z-[1] bg-muted',
                  )}
                >
                  {renderHeader(col, index)}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0
            ? emptyRow
            : rows.map((row, rowIndex) => (
                <tr
                  key={rowKey(row, rowIndex)}
                  // group: 틀고정 셀(자체 불투명 배경)이 행 hover 틴트를 group-hover 로 따라가게 한다.
                  className={cn('group transition-colors hover:bg-muted/50', rowClassName?.(row, rowIndex))}
                >
                  {columns.map((col, colIndex) => {
                    const w = col.width ?? undefined;
                    const isLast = colIndex === columns.length - 1;
                    return (
                      <td
                        key={col.key}
                        // 범위선택 배선이 있을 때만 좌표를 박는다(드래그 중 포인터 아래 셀 판정용).
                        data-row={onCellMouseDown ? rowIndex : undefined}
                        data-col={onCellMouseDown ? colIndex : undefined}
                        onMouseDown={onCellMouseDown ? (e) => onCellMouseDown(rowIndex, colIndex, e) : undefined}
                        // 고정폭이면 그 너비로 고정·넘침/패딩은 안쪽 내용이 처리(폭 권위화).
                        // 틀고정 컬럼이면 sticky+left 가 합쳐진다.
                        style={{ ...(w ? { width: w, minWidth: w } : undefined), ...fixedStyle(colIndex) }}
                        title={cellTitle?.(col, row)}
                        className={cn(
                          'h-12 border-b align-middle',
                          !isLast && 'border-r',
                          col.align === 'left' && 'text-left',
                          col.align === 'right' && 'text-right',
                          col.align === 'center' && 'text-center',
                          w ? 'overflow-hidden' : 'px-4',
                          // 틀고정 셀 — 밀려드는 일반 셀 위에 불투명하게 뜨고, 행 hover 틴트는 group-hover 로 따른다.
                          colIndex < fixedCount && 'z-[1] bg-background group-hover:bg-muted',
                          cellClassName?.(col),
                          // 상태색(선택 틴트·dirty·에러·활성 링)은 호스트가 단일 출처로 계산해 준다
                          cellStateClass?.(rowIndex, colIndex),
                        )}
                      >
                        {renderCell(col, row, rowIndex)}
                      </td>
                    );
                  })}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
}
