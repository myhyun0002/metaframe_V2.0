'use client';

import * as React from 'react';
import type { ShellCellState } from '@metaframe/web/components/data-grid/grid-shell';

/**
 * 셀 범위 선택 훅 — 단일 Grid 의 server·draft 두 경로가 공유하는 엑셀형 사각 범위 선택 한 벌.
 *
 * 역할: 앵커/포커스 셀 좌표로 선택 상태를 들고, 마우스 드래그(클릭=1셀 선택·드래그=사각 확장)·
 *  화살표=활성(앵커) 셀 이동(영역 밖이면 scroll-into-view)·Shift+클릭/화살표 확장·Esc 해제·드래그 중 에지 자동 스크롤·
 *  Cmd/Ctrl+C 복사(copy 이벤트에 호출측이 만든 TSV 를 싣는다)를 배선한다. 드래그 중 포인터 아래 셀은
 *  GridShell 이 td 에 박은 data-row/col 좌표를 elementFromPoint 로 읽어 판정한다.
 * 운영: 선택 상태는 좌표 2개뿐(행 데이터와 무관). 활성 셀=앵커(1×1 선택) — 편집 그리드는 이를 편집
 *  진입·커밋 후 이동의 커서로 쓴다(select 로 프로그램 이동). 행 집합이 바뀌면(resetKey) 스테일 좌표
 *  방지를 위해 선택을 비운다. 드래그 중에만 컨테이너에 select-none 을 걸어 네이티브 텍스트 선택을 억제한다.
 */

export interface CellPos {
  row: number;
  col: number;
}

/** 정규화된 선택 사각 — top/left ≤ bottom/right 보장(앵커·포커스 순서 무관). */
export interface CellRect {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

// 드래그 중 포인터가 컨테이너 에지에 이만큼 가까우면 그 방향으로 스크롤한다.
const EDGE_PX = 24;
// 자동 스크롤 1회 이동량(px) — mousemove 마다 적용.
const EDGE_STEP = 16;
// 이만큼 움직였으면 "클릭"이 아니라 "드래그"로 본다 — 드래그 종료 직후의 click(링크 이동·체크박스 토글)을 무효화한다.
const MOVED_PX = 4;

const ARROW_DELTA: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

export function useRangeSelection({
  rowCount,
  colCount,
  colOffset = 0,
  tabIndex = 0,
  copyTsv,
  onCopied,
  onCut,
  resetKey,
}: {
  rowCount: number;
  colCount: number; // 선택 가능한 컬럼 수(colOffset 부터)
  colOffset?: number; // 선두의 선택 제외 셸 컬럼 수(편집 그리드의 체크박스 열)
  tabIndex?: number; // 컨테이너 탭 순서(0=키보드 선택 진입점)
  copyTsv: (rect: CellRect) => string; // 호출측이 선택 범위 값을 TSV 로 직렬화
  onCopied?: (cellCount: number) => void; // 복사 완료 피드백(토스트)
  onCut?: (rect: CellRect) => void; // 잘라내기 — 호출측이 복사 후 범위를 비운다(편집 가능할 때만; 읽기는 미지정)
  resetKey?: unknown; // 바뀌면 선택 해제(행 집합 교체 시 스테일 좌표 방지)
}) {
  const [sel, setSel] = React.useState<{ anchor: CellPos; focus: CellPos } | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  // 리스너(window mousemove/up)가 최신 값을 보게 설정·드래그 상태는 ref 로 든다.
  const cfg = React.useRef({ rowCount, colCount, colOffset });
  cfg.current = { rowCount, colCount, colOffset };
  const dragRef = React.useRef<{ moved: boolean; startX: number; startY: number; anchor: CellPos } | null>(null);

  // 행 집합이 바뀌면 선택 해제(마운트 시에도 돌지만 이미 null 이라 무해).
  React.useEffect(() => {
    setSel(null);
  }, [resetKey]);

  // 그리드 바깥을 누르면(pointerdown) 선택을 해제한다 — 셀을 고른 뒤 다른 곳을 클릭하면 활성/범위가
  // 자연스럽게 풀린다(엑셀에서 시트 밖을 클릭하면 선택이 풀리는 것과 동형). 컨테이너 안(셀·헤더·페이저)과
  // 포털로 떠 있는 편집 위젯(드롭다운·룩업/값선택 모달·달력 팝오버)은 유지해, 편집 중 드롭다운을 고를 때
  // 활성 셀이 풀려 편집이 끊기지 않게 한다(포털은 그리드 밖 DOM 이지만 편집 맥락이다).
  React.useEffect(() => {
    function onDocPointerDown(e: PointerEvent) {
      const el = containerRef.current;
      const target = e.target as HTMLElement | null;
      if (!el || !target) return;
      // 포털로 떠 있는 편집 위젯(드롭다운·룩업/값선택 모달·달력 팝오버)은 편집 맥락이라 유지.
      if (target.closest('[data-radix-popper-content-wrapper],[role="dialog"],[role="menu"],[role="listbox"]')) return;
      // 셀(td)·헤더(th)·인터랙티브(버튼·입력·페이저) 클릭만 선택을 유지한다 — 그리드 안이라도 그 사이
      // 빈 영역(행 아래 여백 등)을 누르면 그리드 밖을 누른 것과 똑같이 선택을 해제한다(더 자연스럽게).
      if (target.closest('td[data-row],th,button,a,input,select,textarea,label,[role="button"]')) return;
      setSel(null);
    }
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => document.removeEventListener('pointerdown', onDocPointerDown);
  }, []);

  const clampPos = React.useCallback((pos: CellPos): CellPos => {
    const { rowCount: rc, colCount: cc, colOffset: off } = cfg.current;
    return {
      row: Math.min(Math.max(pos.row, 0), Math.max(rc - 1, 0)),
      col: Math.min(Math.max(pos.col, off), Math.max(off + cc - 1, off)),
    };
  }, []);

  const rect: CellRect | null = sel
    ? {
        top: Math.min(sel.anchor.row, sel.focus.row),
        left: Math.min(sel.anchor.col, sel.focus.col),
        bottom: Math.max(sel.anchor.row, sel.focus.row),
        right: Math.max(sel.anchor.col, sel.focus.col),
      }
    : null;

  function cellState(rowIndex: number, colIndex: number): ShellCellState {
    if (!rect || !sel) return null;
    if (rowIndex < rect.top || rowIndex > rect.bottom || colIndex < rect.left || colIndex > rect.right) return null;
    return rowIndex === sel.anchor.row && colIndex === sel.anchor.col ? 'active' : 'selected';
  }

  const focusContainer = React.useCallback(() => {
    containerRef.current?.focus({ preventScroll: true });
  }, []);

  // 좌표의 셀이 스크롤 영역(sticky 헤더 제외) 밖이면 보이게 컨테이너를 스크롤한다 — 화살표 이동·커밋 후 이동용.
  // 셀 위치는 렌더와 무관하게 고정이라(가상화 없음) 선택 갱신 직후 바로 호출해도 된다.
  const scrollCellIntoView = React.useCallback((pos: CellPos) => {
    const el = containerRef.current;
    const td = el?.querySelector<HTMLElement>(`td[data-row="${pos.row}"][data-col="${pos.col}"]`);
    if (!el || !td) return;
    const box = el.getBoundingClientRect();
    const cell = td.getBoundingClientRect();
    const headerH = el.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    if (cell.top < box.top + headerH) el.scrollTop -= box.top + headerH - cell.top;
    else if (cell.bottom > box.bottom) el.scrollTop += cell.bottom - box.bottom;
    if (cell.left < box.left) el.scrollLeft -= box.left - cell.left;
    else if (cell.right > box.right) el.scrollLeft += cell.right - box.right;
  }, []);

  // 프로그램 선택 이동(1×1) — 편집 그리드의 커밋 후 이동(Enter=아래·Tab=오른쪽)이 쓴다.
  const select = React.useCallback(
    (pos: CellPos) => {
      const cell = clampPos(pos);
      setSel({ anchor: cell, focus: cell });
      focusContainer();
      scrollCellIntoView(cell);
    },
    [clampPos, focusContainer, scrollCellIntoView],
  );

  // 포인터 좌표 → 그 아래 셀(td data-row/col). 컨테이너 밖 좌표는 안쪽으로 클램프(에지 너머 드래그도 확장).
  const hitTest = React.useCallback(
    (x: number, y: number): CellPos | null => {
      const el = containerRef.current;
      if (!el) return null;
      const box = el.getBoundingClientRect();
      const cx = Math.min(Math.max(x, box.left + 1), box.right - 1);
      const cy = Math.min(Math.max(y, box.top + 1), box.bottom - 1);
      const td = document.elementFromPoint(cx, cy)?.closest('td[data-row]') as HTMLElement | null;
      if (!td || !el.contains(td)) return null;
      return clampPos({ row: Number(td.dataset.row), col: Number(td.dataset.col) });
    },
    [clampPos],
  );

  const autoScroll = React.useCallback((e: MouseEvent) => {
    const el = containerRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    if (e.clientY > box.bottom - EDGE_PX) el.scrollTop += EDGE_STEP;
    else if (e.clientY < box.top + EDGE_PX) el.scrollTop -= EDGE_STEP;
    if (e.clientX > box.right - EDGE_PX) el.scrollLeft += EDGE_STEP;
    else if (e.clientX < box.left + EDGE_PX) el.scrollLeft -= EDGE_STEP;
  }, []);

  const endDrag = React.useCallback(() => {
    const moved = dragRef.current?.moved ?? false;
    dragRef.current = null;
    containerRef.current?.classList.remove('select-none');
    window.removeEventListener('mousemove', onWindowMove);
    window.removeEventListener('mouseup', endDrag);
    if (moved) {
      // 드래그로 끝난 마우스업 직후의 click 1회를 무효화 — 범위 드래그가 링크 이동·체크박스 토글로 새지 않게.
      window.addEventListener(
        'click',
        (e) => {
          e.stopPropagation();
          e.preventDefault();
        },
        { capture: true, once: true },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onWindowMove = React.useCallback(
    (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= MOVED_PX) drag.moved = true;
      autoScroll(e);
      const cell = hitTest(e.clientX, e.clientY);
      if (cell) setSel((prev) => (prev ? { anchor: prev.anchor, focus: cell } : { anchor: drag.anchor, focus: cell }));
    },
    [autoScroll, hitTest],
  );

  const beginDrag = React.useCallback(
    (e: React.MouseEvent, anchor: CellPos) => {
      dragRef.current = { moved: false, startX: e.clientX, startY: e.clientY, anchor };
      containerRef.current?.classList.add('select-none');
      window.addEventListener('mousemove', onWindowMove);
      window.addEventListener('mouseup', endDrag);
    },
    [endDrag, onWindowMove],
  );

  // 언마운트 시 드래그 리스너 정리(드래그 중 화면 전환 대비).
  React.useEffect(() => () => endDrag(), [endDrag]);

  function onCellMouseDown(rowIndex: number, colIndex: number, e: React.MouseEvent) {
    if (e.button !== 0) return;
    const cell = clampPos({ row: rowIndex, col: colIndex });
    if (e.shiftKey && sel) {
      // Shift+클릭 = 앵커 유지하고 포커스만 이동(범위 확장)
      e.preventDefault();
      setSel({ anchor: sel.anchor, focus: cell });
      focusContainer();
      beginDrag(e, sel.anchor);
      return;
    }
    // mousedown 즉시 1셀 선택·네이티브 텍스트 선택 억제(텍스트 추출은 복사가 대체). 드래그하면 사각 확장.
    e.preventDefault();
    setSel({ anchor: cell, focus: cell });
    focusContainer();
    beginDrag(e, cell);
  }

  // 좌표를 1×1 활성 선택으로 접고 보이게 스크롤한다(점프·Tab·Home/End 공용).
  const moveActive = React.useCallback(
    (pos: CellPos) => {
      const cell = clampPos(pos);
      setSel({ anchor: cell, focus: cell });
      scrollCellIntoView(cell);
    },
    [clampPos, scrollCellIntoView],
  );

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      setSel(null);
      return;
    }
    const { rowCount: rc, colCount: cc, colOffset: off } = cfg.current;
    const mod = e.metaKey || e.ctrlKey;
    const firstCol = off;
    const lastCol = Math.max(off + cc - 1, off);
    const lastRow = Math.max(rc - 1, 0);

    // Cmd/Ctrl+A = 전체 셀 선택(컨테이너 포커스 시에만 가로채 페이지 전역 select-all 과 충돌 방지).
    if (mod && (e.key === 'a' || e.key === 'A')) {
      if (rc === 0 || cc === 0) return;
      e.preventDefault();
      setSel({ anchor: { row: 0, col: firstCol }, focus: { row: lastRow, col: lastCol } });
      return;
    }

    // Cmd/Ctrl+X = 잘라내기 — onCut 이 주어졌을 때만(편집 가능). 복사+범위 비우기는 호출측이 한다.
    if (mod && (e.key === 'x' || e.key === 'X')) {
      if (!rect || !onCut) return; // 읽기 그리드는 onCut 미지정 → 네이티브
      e.preventDefault();
      onCut(rect);
      return;
    }

    // Tab/Shift+Tab = 활성 셀 좌우 이동. 선택이 없으면 가로채지 않는다(키보드 트랩 방지 — 포커스가 그리드 밖으로).
    if (e.key === 'Tab') {
      if (!sel) return;
      e.preventDefault();
      const step = e.shiftKey ? -1 : 1;
      let col = sel.anchor.col + step;
      let row = sel.anchor.row;
      // 행 끝을 넘으면 다음/이전 행 처음/끝으로 래핑(엑셀 동형).
      if (col > lastCol) {
        col = firstCol;
        row += 1;
      } else if (col < firstCol) {
        col = lastCol;
        row -= 1;
      }
      moveActive({ row, col });
      return;
    }

    // Home/End = 행의 첫/마지막 열. Cmd/Ctrl 동반 = 그리드 전체의 첫/마지막 셀.
    if (e.key === 'Home' || e.key === 'End') {
      if (!sel) return;
      e.preventDefault();
      const toEnd = e.key === 'End';
      if (e.shiftKey) {
        // Shift = 앵커 고정·포커스만 그 끝으로(범위 확장).
        const focus = {
          row: mod ? (toEnd ? lastRow : 0) : sel.focus.row,
          col: toEnd ? lastCol : firstCol,
        };
        setSel({ anchor: sel.anchor, focus });
        scrollCellIntoView(focus);
      } else {
        moveActive({ row: mod ? (toEnd ? lastRow : 0) : sel.anchor.row, col: toEnd ? lastCol : firstCol });
      }
      return;
    }

    const delta = ARROW_DELTA[e.key];
    if (!delta || !sel) return;
    e.preventDefault();

    // Cmd/Ctrl+화살표 = 그 방향 끝(첫/마지막 행 또는 열)으로 점프.
    if (mod) {
      const jumped = {
        row: delta[0] < 0 ? 0 : delta[0] > 0 ? lastRow : (e.shiftKey ? sel.focus.row : sel.anchor.row),
        col: delta[1] < 0 ? firstCol : delta[1] > 0 ? lastCol : (e.shiftKey ? sel.focus.col : sel.anchor.col),
      };
      if (e.shiftKey) {
        // Cmd+Shift+화살표 = 그 끝까지 범위 확장(앵커 고정).
        setSel({ anchor: sel.anchor, focus: clampPos(jumped) });
        scrollCellIntoView(clampPos(jumped));
      } else {
        moveActive(jumped);
      }
      return;
    }

    if (e.shiftKey) {
      // Shift+화살표 = 키보드 범위 확장(앵커 고정·포커스 이동)
      const focus = clampPos({ row: sel.focus.row + delta[0], col: sel.focus.col + delta[1] });
      setSel({ anchor: sel.anchor, focus });
      scrollCellIntoView(focus);
    } else {
      // 화살표 = 활성(앵커) 셀 이동(1×1 선택으로 접는다)
      moveActive({ row: sel.anchor.row + delta[0], col: sel.anchor.col + delta[1] });
    }
  }

  function onCopy(e: React.ClipboardEvent) {
    if (!rect) return; // 선택 없으면 네이티브 복사 그대로
    e.preventDefault();
    e.clipboardData.setData('text/plain', copyTsv(rect));
    onCopied?.((rect.bottom - rect.top + 1) * (rect.right - rect.left + 1));
  }

  return {
    rect,
    // 활성 셀 = 앵커(셸 좌표). 편집 그리드가 편집 진입 대상 판정에 쓴다.
    active: sel?.anchor ?? null,
    cellState,
    onCellMouseDown,
    select,
    clear: () => setSel(null),
    containerRef,
    containerProps: { tabIndex, onKeyDown, onCopy } satisfies React.HTMLAttributes<HTMLDivElement>,
  };
}
