'use client';

import * as React from 'react';
import { ChevronDown, ChevronRight, Inbox } from 'lucide-react';
import { toast } from 'sonner';
import { GridActionBar } from '@metaframe/web/components/data-grid/grid-action-bar';
import { GridShell } from '@metaframe/web/components/data-grid/grid-shell';
import {
  visibleButtons,
  type ButtonContext,
  type GridApi,
  type GridButton,
  type ScreenApi,
} from '@metaframe/web/lib/grid/buttons';
import { useRangeSelection, type CellPos, type CellRect } from '@metaframe/web/components/data-grid/use-range-selection';
import { cellStateClass, type CellFill } from '@metaframe/web/lib/grid/cell-state';
import { parseTsv, rawCellValue, toTsv } from '@metaframe/web/lib/grid/clipboard';
import { refDisplay } from '@metaframe/web/lib/grid/display-ref';
import { applyDefVal } from '@metaframe/web/lib/grid/initial-values';
import { isExternalAllSelected } from '@metaframe/web/lib/grid/selection';
import { fieldType, type CellValue } from '@metaframe/web/lib/grid/field-types';
import { typeKey } from '@metaframe/web/lib/grid/columns';
import { applyExclusiveToggle } from '@metaframe/web/lib/grid/exclusive';
import { buildTree, visibleTreeRows, type TreeRow } from '@metaframe/web/lib/grid/tree';
import {
  type GridColumn,
  type GridRowEnvelope,
  type RowValues,
  type TreeConfig,
  type WriteContract,
} from '@metaframe/web/lib/grid/types';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 드래프트 그리드 — 모든 그리드의 단일 표 본체(셀 표시·선택·복붙·편집·행 CRUD·undo).
 *
 * 역할: 행을 드래프트 봉투로 들고 셀 편집·붙여넣기·fill·undo 등 그리드 기본기를 항상 제공한다
 *  (편집 가능 여부는 그 셀의 편집기 타입만 판단 — 쓰기 계약과 무관). 버튼은 전부 buttons(메타 menu_buttons
 *  또는 손수 화면의 코드 정의 스펙)에서 와 4분면 바(상/하 × 좌/우)에 그려진다 — 내장 버튼 0. 행추가/삭제/복제
 *  가능 여부도 buttons 의 action 유무에서 파생된다(버튼 없으면 그 능력도 닫힘 = 읽기 전용 그리드가 데이터로
 *  표현됨). writeContract(영속 계약)가 있어야 save 버튼이 실제로 그려지고, 없으면 편집은 메모리에서만(휘발).
 *  호출 형태가 둘이다:
 *  ① 드래프트 소스(빌더): 통합 컬럼+초기 봉투를 직접 받는다(표시=원시 문자열).
 *  ② 서버 소스(GridChrome 합성): 서버 한 페이지를 봉투로 시드받고 displayMode='read'(포맷·배지 표시)
 *     + renderHeaderCell(정렬/리사이즈/재정렬 헤더 주입) + footer(페이저 슬롯)로 읽기 그리드 룩을 유지한 채
 *     편집 본체를 공유한다(하단 버튼 바는 페이저 아래).
 * 운영: 서버 소스는 RSC 재조회 때 호출측이 key 로 리마운트해 새 서버 진실로 시드한다(미저장 드래프트는 폐기 —
 *  호출측이 이탈 경고로 확인). 드래프트 소스의 저장은 변경분 분류→writeContract.commit(호출측 영속·재조회).
 */

// 한 번에 붙여넣는 행 수 상한 — 실수로 거대한 표를 부어 넣는 폭주 방지(UI 상수).
const PASTE_MAX_ROWS = 200;

// undo 스택 깊이 상한 — 초과 시 가장 오래된 스냅샷부터 버린다(메모리 폭주 방지·UI 상수).
const UNDO_DEPTH = 50;

// 클라 행 식별자 시퀀스 — 드래프트 행의 안정 키(React key·셀 좌표 추적, 브라우저 세션 한정).
let clientSeq = 0;
function nextClientId(): string {
  clientSeq += 1;
  return `row-${clientSeq}`;
}

/** 값(+서버 id)으로 드래프트 행 봉투를 만든다. 서버 id 가 있으면 그 값을 원본으로 박아 dirty 기준으로 삼는다. */
export function makeRow(values: RowValues, serverId?: string): GridRowEnvelope {
  return { clientId: nextClientId(), serverId, values, origin: serverId ? { ...values } : undefined };
}

/** 셀 값 동등성 — 편집은 문자열을 쓰고 서버 원본은 원시 타입(숫자 등)이라 문자열 표현으로 비교한다(4와 '4'=같음). */
function sameCellValue(a: CellValue | undefined, b: CellValue | undefined): boolean {
  return String(a ?? '') === String(b ?? '');
}

/** 신규(시드 원본 없음)거나 원본과 한 칸이라도 다르면 dirty. 시드 행은 serverId 유무와 무관하게 기존 행이다. */
export function isDirty(row: GridRowEnvelope): boolean {
  if (!row.origin) return true;
  return Object.keys(row.values).some((k) => !sameCellValue(row.values[k], row.origin![k]));
}

/** 봉투의 clientId 보장 — 서버 봉투(toEnvelope)는 clientId 가 없을 수 있어 드래프트 진입 시 박는다. */
function ensureClientId(row: GridRowEnvelope): GridRowEnvelope & { clientId: string } {
  return row.clientId ? (row as GridRowEnvelope & { clientId: string }) : { ...row, clientId: nextClientId() };
}

/** 붙여넣기 결과 통계 — 토스트 요약(된 것·안 된 것 구분)에 쓴다. */
interface PasteStats {
  rows: number; // 값이 적용된 행 수
  cols: number; // 적용된 최대 열 수
  added: number; // 자동 추가된 행 수
  noAdd: number; // 행 추가 불가로 버린 클립보드 행 수
  maxClipped: number; // 상한 초과로 잘린 행 수
  typeSkipped: number; // 타입 강제 불일치(선택지에 없는 값 등)라 건너뛴 셀 수
  lockedSkipped: number; // 잠긴 칸이라 건너뛴 셀 수
}

/** 셀 잠금 — editor 키의 필드 타입 def 가 정한다('readonly'=항상 잠금, 'key'=서버 id 있는 행만 잠금). */
function lockedCell(def: GridColumn, serverId: string | undefined): boolean {
  const lock = fieldType(typeKey(def)).lock;
  return lock === 'always' || (lock === 'savedRow' && !!serverId);
}

/** 신규 행의 셀 기본값 — 메타 def_val 적용(applyDefVal 단일 규칙)에 타입의 빈 값을 폴백으로 넘긴다. */
function defaultCellValue(def: GridColumn): CellValue {
  const empty = fieldType(typeKey(def)).edit?.emptyValue ?? '';
  return applyDefVal(def.defVal, empty);
}

/** 신규 행 한 벌의 기본값 — 행 추가·삽입이 공유한다(writeContract.newRow 가 없을 때의 메타 주도 기본). */
function defaultRowValues(columns: GridColumn[]): RowValues {
  return Object.fromEntries(columns.map((c) => [c.key, defaultCellValue(c)]));
}

/** 셀 선택지 — 같은 행 값에 따라 갈리는 셀(optionsFor)이 있으면 그걸, 없으면 정적 options 를 쓴다. */
function cellOptions(def: GridColumn, values: RowValues) {
  return def.optionsFor ? def.optionsFor(values) : def.options;
}

/**
 * 한 셀에 클립보드/소스 문자열을 타입 강제해 쓴다(붙여넣기·fill 공용 단일 출처). 잠긴 칸(readonly·저장 행 키)은
 * 건너뛰고('locked'), 타입 def 의 paste 가 null 이면 불일치라 건너뛴다('typeSkipped'). 성공하면 'ok' +
 * 강제된 값. paste 가 없는 표시 전용 타입은 문자열 그대로 쓴다.
 */
function coerceCellWrite(
  def: GridColumn,
  raw: string,
  target: Pick<GridRowEnvelope, 'serverId' | 'values'>,
): { status: 'ok'; value: CellValue } | { status: 'locked' } | { status: 'typeSkipped' } {
  if (lockedCell(def, target.serverId)) return { status: 'locked' };
  const ft = fieldType(typeKey(def));
  const coerced = ft.paste ? ft.paste(raw, { options: cellOptions(def, target.values) }) : raw;
  if (coerced === null) return { status: 'typeSkipped' };
  return { status: 'ok', value: coerced };
}

type DraftRow = GridRowEnvelope & { clientId: string };

/**
 * 클립보드 행렬을 앵커 셀부터 드래프트에 채운다(순수 — 상태 변경 없음). 행이 모자라면 newRow 기본값으로
 * 자동 추가하고(allowAdd 일 때만·상한 PASTE_MAX_ROWS), 셀 값은 그 컬럼 타입 def 의 paste 가 강제한다
 * (null 반환=불일치 셀 — 건너뛰고 카운트). 잠긴 칸(저장 행 키)은 덮지 않는다.
 */
function applyPaste({
  rows,
  columns,
  anchor,
  matrix,
  allowAdd,
  newRow,
}: {
  rows: DraftRow[];
  columns: GridColumn[];
  anchor: CellPos; // 편집 컬럼 좌표(체크박스 선택열 제외) 기준
  matrix: string[][];
  allowAdd: boolean;
  newRow?: () => RowValues;
}): { rows: DraftRow[]; stats: PasteStats } {
  const stats: PasteStats = { rows: 0, cols: 0, added: 0, noAdd: 0, maxClipped: 0, typeSkipped: 0, lockedSkipped: 0 };
  let usable = matrix;
  if (matrix.length > PASTE_MAX_ROWS) {
    stats.maxClipped = matrix.length - PASTE_MAX_ROWS;
    usable = matrix.slice(0, PASTE_MAX_ROWS);
  }

  const next = [...rows];
  // 선택 좌표는 보이는 행 기준이라, 삭제 표시 행을 건너뛴 위치 매핑을 만든다.
  const visibleAt: number[] = [];
  rows.forEach((r, i) => {
    if (!r.deleted) visibleAt.push(i);
  });
  const appended: DraftRow[] = [];

  for (const [i, cells] of usable.entries()) {
    const vRow = anchor.row + i;
    let target: DraftRow;
    let targetAt: number | null = null;
    if (vRow < visibleAt.length) {
      targetAt = visibleAt[vRow];
      target = next[targetAt];
    } else if (allowAdd && newRow) {
      // 남은 행보다 클립보드가 길면 기본값 새 행을 만들어 이어 채운다(드래프트).
      target = { clientId: nextClientId(), values: newRow() };
      appended.push(target);
      stats.added += 1;
    } else {
      stats.noAdd += 1;
      continue;
    }

    const values = { ...target.values };
    let applied = 0;
    cells.forEach((cell, j) => {
      const def = columns[anchor.col + j];
      if (!def) return; // 그리드 끝을 넘는 열은 버린다
      const write = coerceCellWrite(def, cell, target);
      if (write.status === 'locked') {
        stats.lockedSkipped += 1;
        return;
      }
      if (write.status === 'typeSkipped') {
        stats.typeSkipped += 1;
        return;
      }
      values[def.key] = write.value;
      applied += 1;
    });

    if (applied > 0) {
      stats.rows += 1;
      stats.cols = Math.max(stats.cols, Math.min(cells.length, columns.length - anchor.col));
    }
    if (targetAt !== null) next[targetAt] = { ...target, values };
    else target.values = values; // 방금 만든 새 행은 로컬 객체라 직접 채운다
  }

  return { rows: [...next, ...appended], stats };
}

// 편집 진입 방식 — 타이핑=값 대체, Enter/F2=값 유지+전체 선택, 더블클릭=값 유지+캐럿 끝.
type EditEntry = 'replace' | 'selectAll' | 'caretEnd';

/** 편집 중인 셀 1개 — 보이는 행 index + 컬럼 key + 원복용 원본 값 + 진입 방식. */
interface EditingCell {
  row: number;
  key: string;
  original: CellValue;
  entry: EditEntry;
}

/** 드래프트 그리드 props — 통합 컬럼·초기 행 봉투·편집 표면 토글·(옵셔널) 영속 계약과 서버 합성 주입점. */
export interface DraftGridProps {
  columns: GridColumn[];
  emptyTitle: string;
  emptyBody: string;
  initialRows?: GridRowEnvelope[];
  writeContract?: WriteContract; // 영속 계약 — 있어야 save 버튼이 그려지고 commit 이 켜진다(편집 자체는 항상)
  // 액션 버튼(메타 또는 코드 정의 스펙) — 4분면 바에 그려지고, add/delete/duplicate 능력도 여기서 파생된다.
  buttons?: GridButton[];
  // 화면(데이터 출처) 동작 — 크롬이 주입(재조회·내보내기 전체 행). 없으면 그 액션 버튼은 그려지지 않는다.
  screen?: ScreenApi;
  // 표와 하단 버튼 바 사이 슬롯 — 서버 크롬이 페이저를 꽂는다(하단 버튼=페이저 아래).
  footer?: React.ReactNode;
  // 비편집 셀 표시 — draft(기본)=드래프트 원시 문자열, read=읽기 포맷(천단위·배지·링크. 서버 소스 합성용).
  displayMode?: 'read' | 'draft';
  // 데이터 컬럼 헤더 내용 주입 — 서버 소스가 정렬 버튼·리사이즈 핸들·재정렬 드래그를 꽂는다(미지정=평이한 라벨).
  renderHeaderCell?: (col: GridColumn, dataIndex: number) => React.ReactNode;
  tableRef?: React.Ref<HTMLTableElement>; // 헤더 측정(리사이즈·재정렬)용 테이블 ref 패스스루
  onDirtyChange?: (dirty: boolean) => void; // 미저장 변경 유무 통지 — 호출측이 탭/메뉴 이탈 경고에 쓴다
  // 활성(앵커) 셀이 놓인 행의 값 통지(행 이동 시·해제 시 null) — master-detail 이 마스터 행 선택→자식 조회에 쓴다
  onActiveRowChange?: (values: RowValues | null) => void;
  fixedColumns?: number; // 좌측 틀고정 데이터 컬럼 수(메뉴 메타 fixed_columns) — 가로 스크롤에 고정. 0/미지정=없음
  scrollKey?: string; // 그리드 식별 키 — 정렬·검색·페이지 리마운트를 넘어 가로 스크롤을 잇는다(서버 소스만)
  scrollPageKey?: string | number; // 현재 페이지 — 세로 스크롤 보존 단위(페이지가 바뀌면 맨 위)
  // 읽기 그리드의 외부 행 다중선택(서버 식별자 기준) — 주입 시 선두 체크박스 열·헤더 전체선택을 그려 하단
  // 액션바가 선택을 소비한다. 편집 모드의 행 삭제/복제 선택(selected)과 별개이며, 미주입이면 열이 없다(비파괴).
  rowSelection?: { selectedIds: Set<string>; onChange: (ids: Set<string>) => void };
  // 트리 모드(read displayMode 전용·옵셔널) — 주입 시 행을 parentId 계층으로 들여쓰기·토글 렌더한다.
  // 미주입이면 기존 평면 렌더 그대로(비파괴). treeColumnKey 한 컬럼에만 토글·들여쓰기가 붙는다.
  treeConfig?: TreeConfig;
}

/**
 * 단일 표 본체 — 셀 표시·범위선택·복사·편집·붙여넣기·undo 는 항상 켜져 있다.
 * 버튼·행 CRUD 능력은 buttons(메타/스펙)에서, 영속(save)은 writeContract 에서 파생된다.
 */
export function DraftGrid({
  columns,
  initialRows = [],
  writeContract,
  buttons = [],
  screen,
  footer,
  displayMode = 'draft',
  renderHeaderCell,
  tableRef,
  emptyTitle,
  emptyBody,
  onDirtyChange,
  onActiveRowChange,
  fixedColumns = 0,
  scrollKey,
  scrollPageKey,
  rowSelection,
  treeConfig,
}: DraftGridProps) {
  const newRow = writeContract?.newRow;
  const reorder = writeContract?.reorder;
  // 행 CRUD 능력은 버튼 메타에서 파생된다 — add 버튼이 없으면 행추가(붙여넣기 자동 추가·Cmd+Enter 포함)도 닫힌다.
  const actionSet = React.useMemo(() => new Set(buttons.map((b) => b.action)), [buttons]);
  const allowAdd = actionSet.has('add');
  const allowDelete = actionSet.has('delete');
  const allowDuplicate = actionSet.has('duplicate');

  // initialRows 를 마운트 시 1회만 가져온다(호출측이 탭/메뉴 전환·RSC 재조회 시 key 로 remount → 새 서버 진실).
  // 서버 봉투(clientId 없음)도 들어올 수 있어 진입 시 clientId 를 보장한다.
  const [rows, setRows] = React.useState<DraftRow[]>(() => initialRows.map(ensureClientId));
  const [errors, setErrors] = React.useState<Record<string, Record<string, string>>>({});
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [saving, setSaving] = React.useState(false);
  // 편집 모드인 셀(1개). 평시 셀은 값만 표시한다.
  const [editing, setEditing] = React.useState<EditingCell | null>(null);
  const t = messages.builder.grid;

  // 트리 모드 — 행 자체/부모 식별자 추출(serverId 우선·값 idField 폴백). 부모 식별자는 행 id 와 같은 값 공간.
  const treeIdField = treeConfig?.idField ?? 'id';
  const treeIdOf = (row: GridRowEnvelope) => row.serverId ?? (row.values[treeIdField] as CellValue | undefined);
  const treeParentOf = (row: GridRowEnvelope) =>
    treeConfig ? (row.values[treeConfig.parentIdField] as CellValue | undefined) : undefined;
  // 펼친 노드 id 집합 — 토글로 갱신. 기본 전부 펼침(defaultExpanded=false 면 전부 접힘).
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(() => {
    if (!treeConfig || treeConfig.defaultExpanded === false) return new Set();
    const all = new Set<string>();
    for (const r of initialRows) {
      const id = treeIdOf(r);
      if (id != null) all.add(String(id));
    }
    return all;
  });
  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // undo/redo = 드래프트 스냅샷 스택. 한 변이 직전의 (rows·errors)를 undo 에 push 하고, Cmd+Z 로 되돌린다.
  // 커맨드/역연산이 아니라 불변 스냅샷 — 드래프트는 소규모라 비용이 무시 가능하고 누락 없이 단순하다.
  type Snapshot = { rows: DraftRow[]; errors: Record<string, Record<string, string>> };
  const undoStack = React.useRef<Snapshot[]>([]);
  const redoStack = React.useRef<Snapshot[]>([]);
  // 현재 rows·errors 를 ref 로 들어, 클로저 없이도 변이 직전 스냅샷을 정확히 찍는다.
  const current = React.useRef<Snapshot>({ rows, errors });
  current.current = { rows, errors };

  // 변이 직전 상태를 undo 스택에 쌓는다(redo 비움·깊이 50 cap). 모든 드래프트 변이 지점이 호출한다.
  // 기본은 현재 상태(변이를 곧 적용하는 지점), 편집 커밋만 진입 직전 스냅샷을 넘긴다(타이핑 묶기).
  function pushUndo(snap: Snapshot = current.current) {
    undoStack.current.push(snap);
    if (undoStack.current.length > UNDO_DEPTH) undoStack.current.shift();
    redoStack.current = [];
  }

  // 스냅샷을 그리드에 복원하고 편집·선택을 정리한다(undo/redo 공용).
  function restore(snap: Snapshot) {
    setRows(snap.rows);
    setErrors(snap.errors);
    setEditing(null);
    selection.clear();
  }

  function undo() {
    const snap = undoStack.current.pop();
    if (!snap) return;
    redoStack.current.push(current.current);
    restore(snap);
  }

  function redo() {
    const snap = redoStack.current.pop();
    if (!snap) return;
    undoStack.current.push(current.current);
    restore(snap);
  }

  const colByKey = React.useMemo(() => new Map(columns.map((c) => [c.key, c])), [columns]);
  const selectable = allowDelete || allowDuplicate;
  // 삭제 표시 행은 즉시 숨긴다(커밋 때 DELETE). 트리 모드면 이 평면 집합을 부모→자식 DFS 로 정렬하고
  // 접힌 노드의 자손을 숨긴 것이 곧 "보이는 행"이 된다(선택·복사 좌표도 이 표시 순서를 따른다).
  const baseVisibleRows = rows.filter((r) => !r.deleted);
  const treeNodes: TreeRow<DraftRow>[] | null = treeConfig
    ? visibleTreeRows(buildTree(baseVisibleRows, treeIdOf, treeParentOf), expandedIds, treeIdOf)
    : null;
  const visibleRows = treeNodes ? treeNodes.map((n) => n.row) : baseVisibleRows;
  // 보이는 행 clientId → 트리 메타(깊이·자식 유무) — 트리 컬럼 셀의 들여쓰기·토글 렌더에 쓴다.
  const treeMetaByClient = new Map<string, TreeRow<DraftRow>>(treeNodes?.map((n) => [n.row.clientId, n]));
  // 트리 토글·들여쓰기를 그릴 컬럼(미지정=첫 컬럼). 트리 모드일 때만.
  const treeColumnKey = treeConfig ? (treeConfig.treeColumnKey ?? columns[0]?.key) : undefined;
  // 미저장 변경 행 수(신규·수정·삭제) — 툴바 "변경 N건" 표시이자 저장 버튼 활성 기준.
  const changeCount = rows.filter((r) => (r.deleted && r.serverId) || (!r.deleted && isDirty(r))).length;
  const pendingChanges = changeCount > 0;

  // 미저장 변경 유무가 바뀔 때 호출측에 알린다(탭/메뉴 이탈 경고용).
  React.useEffect(() => {
    onDirtyChange?.(pendingChanges);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingChanges]);

  // 외부 행 다중선택(읽기 그리드) 활성 여부 — 주입 시 선두 체크박스 열 1개를 더한다(편집 selectable 과 별개).
  const externalSelect = !!rowSelection;
  // 셀 범위 선택 + 클립보드 — 셸 좌표는 드래그 핸들·선택 체크박스 열을 포함하므로 colOffset 으로 건너뛴다.
  const selOffset = (reorder ? 1 : 0) + (selectable ? 1 : 0) + (externalSelect ? 1 : 0);
  const clip = messages.grid.clipboard;
  // 선택 범위 값을 TSV 로 직렬화(복사·잘라내기 공용). 복사 값은 def.copy(있으면)·기본=원시 값(포맷 금지).
  function buildTsv(rect: CellRect): string {
    const cells: string[][] = [];
    for (let r = rect.top; r <= rect.bottom; r++) {
      const line: string[] = [];
      for (let c = rect.left; c <= rect.right; c++) {
        const def = columns[c - selOffset];
        const value = visibleRows[r]?.values[def?.key];
        line.push(def ? (fieldType(typeKey(def)).copy?.(value) ?? rawCellValue(value)) : rawCellValue(value));
      }
      cells.push(line);
    }
    return toTsv(cells);
  }
  const selection = useRangeSelection({
    rowCount: visibleRows.length,
    colCount: columns.length,
    colOffset: selOffset,
    copyTsv: buildTsv,
    onCopied: (n) => toast.success(clip.copied(n)),
    // 잘라내기 = 범위 값을 클립보드에 복사한 뒤 그 범위를 비운다(잠금 셀 제외 — clearRange 가 처리).
    // 복사가 성공해야만 비운다 — 클립보드 실패 시 데이터를 잃지 않게.
    onCut: (rect: CellRect) => {
      const cellCount = (rect.bottom - rect.top + 1) * (rect.right - rect.left + 1);
      void navigator.clipboard.writeText(buildTsv(rect)).then(
        () => {
          clearRange(rect);
          toast.success(clip.cut(cellCount));
        },
        () => toast.error(clip.cutFailed),
      );
    },
    resetKey: visibleRows.length, // 행 추가/삭제/붙여넣기로 행 수가 바뀌면 선택 해제
  });

  // 행 집합이 바뀌면 편집도 종료(선택 해제와 같은 시점 — 스테일 좌표 방지).
  React.useEffect(() => {
    setEditing(null);
  }, [visibleRows.length]);

  // 활성 셀의 행이 바뀔 때 그 행 값을 호출측에 알린다(해제=null) — 마스터 그리드의 행 선택 신호.
  const activeRowIndex = selection.active?.row ?? null;
  React.useEffect(() => {
    onActiveRowChange?.(activeRowIndex === null ? null : (visibleRows[activeRowIndex]?.values ?? null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRowIndex]);

  function setCell(clientId: string, key: string, value: CellValue) {
    setRows((prev) =>
      prev.map((r) => (r.clientId === clientId ? { ...r, values: { ...r.values, [key]: value } } : r)),
    );
    // 그 셀의 에러는 입력 즉시 지운다(다시 저장할 때 재검증).
    setErrors((prev) => {
      const rowErr = prev[clientId];
      if (!rowErr || !(key in rowErr)) return prev;
      const { [key]: _drop, ...rest } = rowErr;
      return { ...prev, [clientId]: rest };
    });
  }

  // 편집 진입 직전 드래프트 스냅샷 — 타이핑은 매 글자 setCell 로 드래프트를 바꾸지만 undo 는 그걸 1동작으로 묶어야
  // 한다. 진입 시점 상태를 여기 담아 두고, 커밋 때 값이 실제로 바뀌었으면 1개만 undo 스택에 올린다.
  const preEditSnapshot = React.useRef<Snapshot | null>(null);

  // 편집 진입 — 그 셀의 편집기 타입만 판단한다(쓰기 계약 무관). 잠금 셀·편집 불가/모드리스(토글) 타입은 진입하지 않는다.
  // 타이핑 진입은 기존 값을 대체한다.
  function startEdit(rowIndex: number, key: string, entry: EditEntry, replaceChar?: string) {
    const def = colByKey.get(key);
    const row = visibleRows[rowIndex];
    if (!def || !row) return;
    const edit = fieldType(typeKey(def)).edit;
    if (!edit || edit.modeless) return;
    if (lockedCell(def, row.serverId)) return;
    const original = row.values[key];
    // 타이핑/피커 입력 전 상태를 기억해 둔다(커밋 때 변경분 1개로 push). 'replace' 진입은 이미 첫 글자를 쓰므로 그 전 상태.
    preEditSnapshot.current = current.current;
    if (entry === 'replace' && replaceChar !== undefined) setCell(row.clientId, key, replaceChar);
    setEditing({ row: rowIndex, key, original, entry });
  }

  // 커밋 = 편집 종료(값은 입력마다 드래프트에 이미 반영됨) + 방향이 있으면 활성 셀 이동(Enter=아래·Tab=좌우).
  function commitEdit(move: 'down' | 'right' | 'left' | null) {
    if (!editing) return;
    // 진입~커밋 사이 값이 실제로 바뀌었으면 진입 직전 스냅샷을 1개만 undo 스택에 올린다(타이핑 글자마다 X).
    const snap = preEditSnapshot.current;
    preEditSnapshot.current = null;
    const row = visibleRows[editing.row];
    if (snap && row && !sameCellValue(snap.rows.find((r) => r.clientId === row.clientId)?.values[editing.key], row.values[editing.key])) {
      pushUndo(snap);
    }
    const colIdx = columns.findIndex((c) => c.key === editing.key);
    setEditing(null);
    if (!move) return;
    const d = move === 'down' ? [1, 0] : move === 'right' ? [0, 1] : [0, -1];
    selection.select({ row: editing.row + d[0], col: colIdx + selOffset + d[1] });
  }

  // 취소(Esc) = 편집 전 값으로 원복 + 표시 복귀. 셀 선택을 유지하고 컨테이너 포커스를 되살려
  // 키보드 흐름(화살표·Enter 재진입)이 끊기지 않게 한다.
  function cancelEdit() {
    if (!editing) return;
    preEditSnapshot.current = null; // 원복하므로 undo 에 올릴 변경분 없음
    const row = visibleRows[editing.row];
    if (row) setCell(row.clientId, editing.key, editing.original);
    const colIdx = columns.findIndex((c) => c.key === editing.key);
    setEditing(null);
    selection.select({ row: editing.row, col: colIdx + selOffset });
  }

  // 토글 1동작 적용 — exclusiveSelection(radio) 컬럼을 true 로 켜면 같은 컬럼 타 행을 모두 해제(단일선택),
  // 그 외(끄기·일반 boolean)는 그 셀만 바꾼다. 분기는 타입 def 의 exclusiveSelection 만 본다(데이터 주도).
  function applyToggle(clientId: string, key: string, value: CellValue) {
    const exclusive = fieldType(typeKey(colByKey.get(key) ?? {})).edit?.exclusiveSelection === true;
    if (exclusive && value === true) setRows((prev) => applyExclusiveToggle(prev, clientId, key));
    else setCell(clientId, key, value);
  }

  // 모드리스(토글) 셀의 직접 토글 — 키보드(Space/Enter) 경로가 쓴다(클릭은 위젯 자체 onChange).
  // 토글은 진입/커밋 없는 1동작 변이라 직전 상태를 바로 undo 에 쌓는다.
  function toggleCell(rowIndex: number, key: string) {
    const row = visibleRows[rowIndex];
    if (!row) return;
    pushUndo();
    applyToggle(row.clientId, key, row.values[key] !== true);
  }

  // 선택 범위의 셀 값을 비운다(Delete/Backspace) — 빈 값은 타입 def 의 emptyValue. 잠긴 칸은 건너뛴다.
  function clearRange(rect: CellRect) {
    const targets = new Map<string, string[]>(); // clientId → 비울 컬럼 키들
    for (let r = rect.top; r <= rect.bottom; r++) {
      const row = visibleRows[r];
      if (!row) continue;
      const keys: string[] = [];
      for (let c = rect.left; c <= rect.right; c++) {
        const def = columns[c - selOffset];
        if (!def) continue;
        if (lockedCell(def, row.serverId)) continue;
        keys.push(def.key);
      }
      if (keys.length > 0) targets.set(row.clientId, keys);
    }
    if (targets.size === 0) return;
    pushUndo(); // 비우기 직전 상태 1동작
    setRows((prev) =>
      prev.map((row) => {
        const keys = targets.get(row.clientId);
        if (!keys) return row;
        const values = { ...row.values };
        for (const k of keys) values[k] = fieldType(typeKey(colByKey.get(k) ?? {})).edit?.emptyValue ?? '';
        return { ...row, values };
      }),
    );
    // 비운 셀에 남아 있던 에러는 지운다(저장 때 일괄 재검증).
    setErrors((prev) => {
      const next = { ...prev };
      for (const [id, keys] of targets) {
        const rowErr = next[id];
        if (!rowErr) continue;
        const rest = { ...rowErr };
        for (const k of keys) delete rest[k];
        next[id] = rest;
      }
      return next;
    });
  }

  // 선택 범위를 한 방향으로 채운다(엑셀 Ctrl+D=아래·Ctrl+R=오른쪽) — 'down'=맨 윗 행 값을 그 아래 모든 행에
  // 열별 복사, 'right'=맨 왼쪽 열 값을 그 행 오른쪽으로 복사. 소스 셀의 원시 문자열을 붙여넣기와 같은 타입 강제
  // 경로(coerceCellWrite)로 대상에 쓴다 — 잠긴 칸·타입 불일치는 건너뛴다. 비운 것 없으면 undo 도 안 쌓는다.
  function fillRange(rect: CellRect, dir: 'down' | 'right') {
    // 소스 셀의 원시 문자열(복사 규칙과 동일 — 포맷 금지)을 읽는다.
    function sourceRaw(r: number, c: number): string {
      const def = columns[c - selOffset];
      const value = visibleRows[r]?.values[def?.key];
      return def ? (fieldType(typeKey(def)).copy?.(value) ?? rawCellValue(value)) : rawCellValue(value);
    }
    const targets = new Map<string, Record<string, CellValue>>(); // clientId → 쓸 값들
    for (let r = rect.top; r <= rect.bottom; r++) {
      const row = visibleRows[r];
      if (!row) continue;
      for (let c = rect.left; c <= rect.right; c++) {
        const def = columns[c - selOffset];
        if (!def) continue;
        // down=윗 행이 소스(같은 열 r=top), right=왼쪽 열이 소스(같은 행 c=left). 소스 셀 자신은 건너뛴다.
        const isSource = dir === 'down' ? r === rect.top : c === rect.left;
        if (isSource) continue;
        const raw = dir === 'down' ? sourceRaw(rect.top, c) : sourceRaw(r, rect.left);
        const write = coerceCellWrite(def, raw, row);
        if (write.status !== 'ok') continue;
        const acc = targets.get(row.clientId) ?? {};
        acc[def.key] = write.value;
        targets.set(row.clientId, acc);
      }
    }
    if (targets.size === 0) return;
    pushUndo(); // 채우기 직전 상태 1동작
    setRows((prev) =>
      prev.map((row) => {
        const writes = targets.get(row.clientId);
        if (!writes) return row;
        return { ...row, values: { ...row.values, ...writes } };
      }),
    );
    setErrors({}); // 채운 값은 [저장] 때 일괄 재검증
  }

  // 활성 행 위치에 빈 새 행을 삽입한다(Cmd/Ctrl+Enter) — addRow 의 맨 끝 append 와 달리 활성 행 위로 끼워 아래로
  // 민다. allowAdd 일 때만·newRow 기본값. 삭제 표시 행을 건너뛴 보이는 좌표를 실제 rows 인덱스로 환산해 그 앞에 넣는다.
  function insertRowAt(visibleIndex: number) {
    if (!allowAdd) return;
    const target = visibleRows[visibleIndex];
    const values = newRow ? newRow() : defaultRowValues(columns);
    const fresh: DraftRow = { clientId: nextClientId(), values };
    pushUndo(); // 삽입 직전 상태 → undo 로 새 행 제거
    setRows((prev) => {
      // 보이는 행의 실제 인덱스 앞에 끼운다(대상이 없으면 맨 끝).
      const at = target ? prev.findIndex((r) => r.clientId === target.clientId) : prev.length;
      if (at < 0) return [...prev, fresh];
      return [...prev.slice(0, at), fresh, ...prev.slice(at)];
    });
  }

  // "재클릭" 판정 — mousedown 시점에 이 셀이 이미 활성(앵커)이었는지(클릭이 끝나면 항상 활성이 되므로 미리 기록).
  const reclickRef = React.useRef(false);

  // 셀 mousedown — 클릭=셀 선택·드래그=범위 확장. 편집 중인 입력칸 안은 네이티브(캐럿·텍스트 선택),
  // 편집 중 다른 셀 클릭은 커밋 후 선택, checkbox 토글 클릭은 네이티브 유지(선택만 따라간다).
  function onCellMouseDown(rowIndex: number, colIndex: number, e: React.MouseEvent) {
    if (colIndex < selOffset) return;
    const el = e.target as HTMLElement;
    // 편집 위젯의 드롭다운(radix Select)·모달(radix Dialog — 파일/lookup 팝업)은 포털이라 DOM 은
    // body 에 있지만 React 이벤트는 셀로 버블한다. 그 안에서 일어난 mousedown 은 셀 선택/커밋으로
    // 가로채지 않는다 — 항목 선택이 유실되거나(드롭다운), 커밋이 모달을 즉시 언마운트(모달)하지 않게.
    // 단 "이 그리드 자기 컨테이너 밖" 포털만 무시한다 — lookup 팝업은 자기 그리드를 다이얼로그 안에
    // 두므로, 자기 셀 mousedown 까지 막으면 그 팝업 그리드의 행 선택이 죽는다.
    if (
      el.closest('[data-radix-popper-content-wrapper],[role="listbox"],[role="dialog"]') &&
      !selection.containerRef.current?.contains(el)
    )
      return;
    if ((el.tagName === 'INPUT' || el.tagName === 'SELECT') && el === document.activeElement) return;
    const a = selection.active;
    reclickRef.current = !editing && !!a && a.row === rowIndex && a.col === colIndex;
    if (editing) commitEdit(null);
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      selection.select({ row: rowIndex, col: colIndex });
      return;
    }
    selection.onCellMouseDown(rowIndex, colIndex, e);
  }

  // 더블클릭=편집 진입(값 유지·캐럿 끝). 좌표는 셸이 td 에 박은 data-row/col 로 판정한다.
  function handleDoubleClick(e: React.MouseEvent) {
    if (editing) return;
    const td = (e.target as HTMLElement).closest?.('td[data-row]') as HTMLElement | null;
    if (!td) return;
    const col = Number(td.dataset.col) - selOffset;
    if (col < 0) return;
    startEdit(Number(td.dataset.row), columns[col]?.key ?? '', 'caretEnd');
  }

  // 엑셀식 2단계 — 첫 클릭=선택만, "이미 활성이던 셀"을 다시 클릭하면 편집 진입(피커 류는 이때 자동 열림).
  // 드래그(≥4px)로 끝난 클릭은 선택 훅이 window 캡처에서 무효화하므로 여기 안 온다(범위선택 유지).
  function handleClick(e: React.MouseEvent) {
    if (editing || e.shiftKey || !reclickRef.current) return;
    reclickRef.current = false;
    const td = (e.target as HTMLElement).closest?.('td[data-row]') as HTMLElement | null;
    if (!td) return;
    const col = Number(td.dataset.col) - selOffset;
    if (col < 0) return;
    startEdit(Number(td.dataset.row), columns[col]?.key ?? '', 'caretEnd');
  }

  // 표시 모드의 그리드 키 — 활성 셀에서 Enter/F2=진입, 문자=대체 진입, 모드리스(토글)=토글, undo/fill/행삽입/비우기.
  // 나머지(화살표 이동·Shift 확장·Esc 해제)는 선택 훅에 위임. 입력칸에 포커스가 있으면 입력칸 소관.
  function handleKeyDown(e: React.KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (editing || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
    // Cmd/Ctrl+Z = undo, +Shift = redo(셀 선택 상태에서만 — 편집 중은 위에서 빠져 네이티브 텍스트 undo 유지).
    if ((e.metaKey || e.ctrlKey) && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    // Delete/Backspace = 선택 범위 셀 비우기(편집 중 입력칸 안은 위에서 네이티브로 빠진다).
    if ((e.key === 'Delete' || e.key === 'Backspace') && selection.rect) {
      e.preventDefault();
      clearRange(selection.rect);
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    // Ctrl+D = fill down, Ctrl+R = fill right(선택 범위에서 윗/왼쪽 셀 값을 복사). Ctrl 전용 —
    // Cmd+R(새로고침)·Cmd+D(북마크)는 브라우저 예약 키라 가로채지 않고 그대로 넘긴다.
    if (e.ctrlKey && !e.metaKey && (e.key === 'd' || e.key === 'D' || e.key === 'r' || e.key === 'R')) {
      if (!selection.rect) return;
      e.preventDefault();
      fillRange(selection.rect, e.key === 'd' || e.key === 'D' ? 'down' : 'right');
      return;
    }
    // Cmd/Ctrl+Enter = 활성 행 위치에 빈 새 행 삽입(allowAdd 일 때만). 위에서 fill/undo 가 먼저 처리됨.
    if (mod && e.key === 'Enter' && allowAdd && selection.active) {
      e.preventDefault();
      insertRowAt(selection.active.row);
      return;
    }
    const active = selection.active;
    if (active) {
      const def = columns[active.col - selOffset];
      const row = visibleRows[active.row];
      if (def && row) {
        const edit = fieldType(typeKey(def)).edit;
        const locked = lockedCell(def, row.serverId);
        if (e.key === 'Enter' || e.key === 'F2' || (e.key === ' ' && edit?.modeless)) {
          e.preventDefault();
          if (edit?.modeless) {
            if (e.key !== 'F2' && !locked) toggleCell(active.row, def.key);
          } else {
            startEdit(active.row, def.key, 'selectAll');
          }
          return;
        }
        // 문자 타이핑=그 글자로 대체하며 편집 시작(엑셀 동형). 피커 류는 진입(자동 오픈)까지만.
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (edit?.picker) {
            e.preventDefault();
            startEdit(active.row, def.key, 'selectAll');
          } else if (edit && !edit.modeless && !locked) {
            e.preventDefault();
            startEdit(active.row, def.key, 'replace', e.key);
          }
          return;
        }
      }
    }
    selection.containerProps.onKeyDown?.(e);
  }

  // 복사 — 편집 중·입력칸 포커스면 네이티브(입력 텍스트 복사), 아니면 선택 범위 TSV.
  function handleCopy(e: React.ClipboardEvent) {
    const el = e.target as HTMLElement;
    if (editing || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
    selection.containerProps.onCopy?.(e);
  }

  // 붙여넣기 — 셀 선택(비편집) 상태면 단일 값·다중 셀(TSV) 모두 앵커 셀부터 채운다.
  // 편집 중인 입력칸은 네이티브 붙여넣기 그대로 둔다(입력 텍스트에 붙는다).
  function handlePaste(e: React.ClipboardEvent) {
    const el = e.target as HTMLElement;
    if (editing || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;
    // 앵커 = 선택 범위의 좌상단, 없으면 붙여넣은 대상의 셀(편집 컬럼 좌표로 변환)
    let anchor: CellPos | null = null;
    if (selection.rect) {
      anchor = { row: selection.rect.top, col: selection.rect.left - selOffset };
    } else {
      const td = (e.target as HTMLElement).closest?.('td[data-row]') as HTMLElement | null;
      if (td) {
        const col = Number(td.dataset.col) - selOffset;
        if (col >= 0) anchor = { row: Number(td.dataset.row), col };
      }
    }
    if (!anchor) return; // 어디에 붙일지 모르면 가로채지 않는다
    e.preventDefault();
    pushUndo(); // 붙여넣기 직전 상태 1동작
    const { rows: nextRows, stats } = applyPaste({
      rows,
      columns,
      anchor,
      matrix: parseTsv(text),
      allowAdd: allowAdd && !!newRow,
      newRow,
    });
    setRows(nextRows);
    setErrors({}); // 붙여넣은 값은 [저장] 때 일괄 재검증한다
    selection.clear();
    if (stats.rows > 0 || stats.added > 0) toast.success(clip.pasted(stats.rows, stats.cols, stats.added));
    // 못 붙인 것은 침묵하지 않고 사유·다음 행동을 알린다(된 것·안 된 것 구분).
    const warns: string[] = [];
    if (stats.noAdd > 0) warns.push(clip.pasteNoAdd(stats.noAdd));
    if (stats.maxClipped > 0) warns.push(clip.pasteMaxRows(PASTE_MAX_ROWS, stats.maxClipped));
    if (stats.typeSkipped > 0) warns.push(clip.pasteTypeSkipped(stats.typeSkipped));
    if (stats.lockedSkipped > 0) warns.push(clip.pasteLockedSkipped(stats.lockedSkipped));
    if (warns.length > 0) toast.warning(warns.join(' '));
  }

  // [행 추가] = 맨 위(첫 행)에 끼운다 — 추가 직후 스크롤 없이 바로 보이고 입력을 시작할 수 있게.
  function addRow() {
    pushUndo(); // 행 추가 직전 상태 → undo 로 새 행 제거
    const values = newRow ? newRow() : defaultRowValues(columns);
    setRows((prev) => [{ clientId: nextClientId(), values }, ...prev]);
    pendingSelectTop.current = true; // 렌더 후 새 행의 첫 편집 셀을 활성화한다
  }

  // 행 추가 직후 새 행(첫 행)의 첫 편집 셀 활성화 — 행 수 변경이 선택을 비운(resetKey) 뒤에 돌아야 해서 effect 로 미룬다.
  const pendingSelectTop = React.useRef(false);
  React.useEffect(() => {
    if (!pendingSelectTop.current) return;
    pendingSelectTop.current = false;
    // 신규 행(서버 id 없음)에서 편집 가능한 첫 컬럼 — 항상 잠금(readonly)만 빼면 키('key') 컬럼도 입력 가능.
    const at = columns.findIndex((c) => {
      const ft = fieldType(typeKey(c));
      return !!ft.edit && ft.lock !== 'always';
    });
    selection.select({ row: 0, col: Math.max(at, 0) + selOffset });
  });

  function duplicateSelected() {
    if (selected.size === 0) return;
    pushUndo(); // 복제 직전 상태
    const lockKeys = columns.filter((c) => fieldType(typeKey(c)).lock === 'savedRow').map((c) => c.key);
    setRows((prev) => {
      const copies: DraftRow[] = [];
      for (const r of prev) {
        if (!selected.has(r.clientId) || r.deleted) continue;
        // 복제는 키(name) 칸을 비워 새 유일 키를 받게 한다.
        const values = { ...r.values };
        for (const k of lockKeys) values[k] = '';
        copies.push({ clientId: nextClientId(), values });
      }
      return [...prev, ...copies];
    });
    setSelected(new Set());
  }

  function deleteSelected() {
    if (selected.size === 0) return;
    pushUndo(); // 삭제 직전 상태 → undo 로 삭제 표시/제거 복원
    setRows((prev) =>
      prev
        // 신규(서버 id 없음) 선택 행은 즉시 제거, 기존 선택 행은 삭제 표시(커밋 때 DELETE)
        .filter((r) => !(selected.has(r.clientId) && !r.serverId))
        .map((r) => (selected.has(r.clientId) && r.serverId ? { ...r, deleted: true } : r)),
    );
    setSelected(new Set());
  }

  // 행 드래그 재정렬 — 드롭 경계 행 표시(렌더)와 판정(리스너).
  const [dropRow, setDropRow] = React.useState<number | null>(null);

  // 드롭 시 보이는 행 순서를 바꾸고, reorder 필드 드래프트에 1..N 을 재부여한다(dirty 표시·저장=기존 경로).
  function applyRowReorder(from: number, to: number) {
    if (!reorder) return;
    const insertAt = to > from ? to - 1 : to;
    if (insertAt === from) return;
    pushUndo(); // 재정렬 직전 상태 → undo 로 행 순서·rank 복원
    const vis = [...visibleRows];
    const [moved] = vis.splice(from, 1);
    vis.splice(insertAt, 0, moved);
    const renumbered = vis.map((r, i) => ({ ...r, values: { ...r.values, [reorder.field]: String(i + 1) } }));
    setRows([...renumbered, ...rows.filter((r) => r.deleted)]);
    setErrors({}); // 좌표가 바뀐 셀 에러는 저장 때 일괄 재검증
    selection.clear(); // 행 순서가 바뀌어 선택 좌표가 무의미
  }

  // 행 핸들(⠿) mousedown — 포인터 아래 행의 위/아래 절반으로 드롭 경계를 정한다.
  function startRowDrag(e: React.MouseEvent, from: number) {
    if (e.button !== 0) return;
    e.preventDefault(); // 네이티브 텍스트 선택 방지
    let last: number | null = null;
    const container = selection.containerRef.current;
    const onMove = (ev: MouseEvent) => {
      const td = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('td[data-row]') as HTMLElement | null;
      if (!td || !container?.contains(td)) return;
      const rect = td.getBoundingClientRect();
      const idx = Number(td.dataset.row) + (ev.clientY < rect.top + rect.height / 2 ? 0 : 1);
      last = idx;
      setDropRow(idx);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDropRow(null);
      if (last !== null) applyRowReorder(from, last);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  // 셀 배경(fill) 상태 — error > dirty > locked 우선순위(표현 클래스는 cell-state 단일 출처가 만든다).
  function cellFill(rowIndex: number, colIndex: number): CellFill {
    const def = columns[colIndex - selOffset];
    const row = visibleRows[rowIndex];
    if (!def || !row) return null;
    if (errors[row.clientId]?.[def.key]) return 'error';
    // dirty = 서버 원본이 있는 행에서 값이 원본과 다름(원복·저장 시 자동 해제).
    if (row.origin && !sameCellValue(row.values[def.key], row.origin[def.key])) return 'dirty';
    if (lockedCell(def, row.serverId)) return 'locked';
    return null;
  }

  // 한 행의 모든 편집 셀을 검증해 위반 메시지 맵을 만든다(없으면 빈 객체).
  function validateRow(row: DraftRow, siblings: DraftRow[]): Record<string, string> {
    const rowErr: Record<string, string> = {};
    for (const col of columns) {
      if (!col.validate) continue;
      const msg = col.validate(row.values[col.key], row, siblings);
      if (msg) rowErr[col.key] = msg;
    }
    return rowErr;
  }

  async function save() {
    if (!writeContract) return;
    const siblings = rows.filter((r) => !r.deleted);
    // 신규/변경 행만 검증 대상(삭제 행은 보내기만 함).
    const candidates = siblings.filter((r) => isDirty(r));
    const nextErrors: Record<string, Record<string, string>> = {};
    const invalidIds = new Set<string>();
    for (const r of candidates) {
      const rowErr = validateRow(r, siblings);
      if (Object.keys(rowErr).length > 0) {
        nextErrors[r.clientId] = rowErr;
        invalidIds.add(r.clientId);
      }
    }
    setErrors(nextErrors);

    const created = candidates.filter((r) => !r.serverId && !invalidIds.has(r.clientId));
    const updated = candidates.filter((r) => r.serverId && !invalidIds.has(r.clientId));
    const deleted = rows.filter((r) => r.deleted && r.serverId);

    if (created.length === 0 && updated.length === 0 && deleted.length === 0) {
      // 보낼 게 없음 — 검증 위반만 있으면 그 사실을 알린다(침묵 금지).
      if (invalidIds.size > 0) toast.error(t.toast.invalid);
      return;
    }

    setSaving(true);
    try {
      const fresh = (await writeContract.commit({ created, updated, deleted })).map(ensureClientId);
      // 서버 진실로 갱신하되, 보류(검증 위반)된 행은 드래프트로 유지한다(§7.6 그 행 보류).
      const held = rows.filter((r) => invalidIds.has(r.clientId));
      const heldServerIds = new Set(held.map((r) => r.serverId).filter(Boolean) as string[]);
      setRows([...fresh.filter((r) => !(r.serverId && heldServerIds.has(r.serverId))), ...held]);
      setSelected(new Set());
      // 저장 성공 → 드래프트가 서버 진실로 교체되니 undo/redo 이력은 의미를 잃는다(양 스택 초기화).
      undoStack.current = [];
      redoStack.current = [];
    } catch (error) {
      // commit 이 던지면 침묵하지 않고 알린다(드래프트는 그대로 유지) — 백엔드가 보낸 원인 문구(§7.6
      // 단일 출처)가 있으면 generic 문구로 덮지 않고 그대로 보인다.
      const message = error instanceof Error && error.message ? error.message : t.toast.failed;
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  // 셸에 넘길 컬럼(+행 드래그 핸들·선택 체크박스 열). 드래프트 표시는 메타 고정폭(기본 200)으로 두고,
  // 읽기 표시는 메타 폭 없는 컬럼을 auto 로 둔다(읽기 그리드의 기존 자동 배분 레이아웃 보존). auto 레이아웃일 땐
  // 선두 열도 폭을 비워 표 전체가 fixed 로 바뀌지 않게 한다(체크박스 열은 내용이 작아 자연히 좁다).
  const anyDataWidth = displayMode === 'draft' || columns.some((c) => c.width != null);
  const leadWidth = (w: number) => (anyDataWidth ? w : null);
  const shellColumns = [
    ...(reorder ? [{ key: '__drag__', width: leadWidth(36), align: 'center' as const }] : []),
    ...(selectable ? [{ key: '__sel__', width: leadWidth(56), align: 'center' as const }] : []),
    ...(externalSelect ? [{ key: '__rowsel__', width: leadWidth(56), align: 'center' as const }] : []),
    ...columns.map((c) => ({
      key: c.key,
      width: c.width ?? (displayMode === 'read' ? null : 200),
      align: (c.align ?? 'left') as 'left' | 'center' | 'right',
    })),
  ];

  // 틀고정은 데이터 컬럼 기준(메뉴 메타) — 선두 열(행핸들·체크박스)은 그 앞이라 함께 고정해야 sticky 가 이어진다.
  const shellFixed = fixedColumns > 0 ? selOffset + Math.min(fixedColumns, columns.length) : 0;

  const allSelected = visibleRows.length > 0 && visibleRows.every((r) => selected.has(r.clientId));

  // 외부 선택(읽기 그리드) — 행 식별자(serverId) 기준. 헤더 전체선택은 현재 페이지의 식별 가능한 행만 본다.
  // 선택 기능이 꺼진 그리드(rowSelection 미전달)에서도 이 줄을 거치므로, 미전달을 가드하는 순수 계산을 쓴다.
  const externalIds = visibleRows.map((r) => r.serverId).filter((id): id is string => id != null);
  const externalAllSelected = isExternalAllSelected(externalIds, rowSelection);
  function toggleExternalAll(checked: boolean) {
    const next = new Set(rowSelection!.selectedIds);
    for (const id of externalIds) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    rowSelection!.onChange(next);
  }
  function toggleExternalRow(id: string, checked: boolean) {
    const next = new Set(rowSelection!.selectedIds);
    if (checked) next.add(id);
    else next.delete(id);
    rowSelection!.onChange(next);
  }

  // 버튼 동작·상태 판정 컨텍스트 — 그리드 내부 동작(GridApi) + 크롬 주입 화면 동작(screen).
  const gridApi: GridApi = {
    addRow,
    deleteSelected,
    duplicateSelected,
    save,
    selectedCount: selected.size,
    pendingChanges,
    saving,
    canSave: !!writeContract,
    // 활성 셀 행의 값 — 행 대상 버튼(엔티티 적용/동기화 등)이 어느 행인지 여기서 집는다.
    activeRow: activeRowIndex === null ? null : (visibleRows[activeRowIndex]?.values ?? null),
  };
  const buttonCtx: ButtonContext = { grid: gridApi, screen };
  // 실제로 그릴 버튼만(핸들러 등록 + 액션별 노출 조건 — save 는 영속 계약, 화면 동작은 크롬이 있을 때만).
  const actionButtons = visibleButtons(buttons, buttonCtx);

  // 트리 컬럼 셀 — depth 비례 들여쓰기 + 자식 있는 행에만 expand/collapse 토글(리프는 토글 자리만 비운다).
  // 토글 클릭은 셀 선택/편집과 분리한다(mousedown·click stopPropagation). read displayMode 전용.
  function renderTreeCell(content: React.ReactNode, row: DraftRow) {
    const node = treeMetaByClient.get(row.clientId);
    const depth = node?.depth ?? 0;
    const hasChildren = node?.hasChildren ?? false;
    const id = treeIdOf(row);
    const expanded = id != null && expandedIds.has(String(id));
    return (
      <div className="flex items-center gap-0.5" style={{ paddingLeft: depth * 16 }}>
        {hasChildren ? (
          <button
            type="button"
            aria-label={expanded ? t.collapseRow : t.expandRow}
            title={expanded ? t.collapseRow : t.expandRow}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (id != null) toggleExpand(String(id));
            }}
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        ) : (
          <span className="h-5 w-5 shrink-0" />
        )}
        <div className="min-w-0 flex-1">{content}</div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* 상단 버튼 바(top-left/top-right) — 버튼이 없으면 줄 자체가 없다(메타 0=버튼 0). */}
      <GridActionBar side="top" buttons={actionButtons} ctx={buttonCtx} changeCount={changeCount} />

      <GridShell
        columns={shellColumns}
        rows={visibleRows}
        rowKey={(row) => row.clientId}
        fixedColumns={shellFixed}
        scrollKey={scrollKey}
        scrollPageKey={scrollPageKey}
        tableRef={tableRef}
        containerRef={selection.containerRef}
        containerProps={{
          tabIndex: 0,
          onKeyDown: handleKeyDown,
          onCopy: handleCopy,
          onPaste: handlePaste,
          onClick: handleClick,
          onDoubleClick: handleDoubleClick,
        }}
        onCellMouseDown={onCellMouseDown}
        cellStateClass={(r, c) => cellStateClass(cellFill(r, c), selection.cellState(r, c))}
        // 읽기 표시 헤더 title — 컬럼 설명(description→hint)이 있으면 도움말 툴팁으로 보이고, 없으면
        // 고정폭 컬럼의 헤더 넘침 원문을 보인다(읽기 그리드 기존 동작).
        headerTitle={
          displayMode === 'read'
            ? (col) => {
                const def = colByKey.get(col.key);
                return def?.hint ?? (col.width != null ? def?.header : undefined);
              }
            : undefined
        }
        cellTitle={
          displayMode === 'read'
            ? (col, row) => {
                const def = colByKey.get(col.key);
                if (!def || col.width == null) return undefined;
                // 참조 컬럼은 표시명 기준 — 넘침 원문 툴팁도 사람이 읽는 값으로(원본 식별자 툴팁은 셀 안 span 이 단다).
                return fieldType(typeKey(def)).displayText(refDisplay(row.values, def.key).value, {
                  mode: 'read',
                  format: def.format,
                  options: cellOptions(def, row.values),
                });
              }
            : undefined
        }
        cellClassName={
          displayMode === 'read'
            ? (col) => {
                const def = colByKey.get(col.key);
                return def ? cn(fieldType(typeKey(def)).cellClass) : '';
              }
            : undefined
        }
        // 신규(미저장·시드 원본 없음) 행 = 좌측 포인트 컬러 세로 바(inset — 레이아웃 불변). 행 드래그 중엔 드롭 경계 행에 포인트 가로 바.
        rowClassName={(row, rowIndex) =>
          cn(
            !row.origin && '[&>td:first-child]:shadow-[inset_3px_0_0_0_var(--primary)]',
            dropRow === rowIndex && '[&>td]:shadow-[inset_0_2px_0_0_var(--primary)]',
            dropRow === visibleRows.length &&
              rowIndex === visibleRows.length - 1 &&
              '[&>td]:shadow-[inset_0_-2px_0_0_var(--primary)]',
          ) || undefined
        }
        renderHeader={(col, index) => {
          if (col.key === '__drag__') return null; // 행 드래그 핸들 열 — 헤더 없음
          if (col.key === '__sel__') {
            return (
              <div className="flex items-center justify-center">
                <input
                  type="checkbox"
                  aria-label={t.selectAll}
                  className="h-5 w-5 rounded-md border-field-line accent-primary"
                  checked={allSelected}
                  onChange={(ev) =>
                    setSelected(ev.target.checked ? new Set(visibleRows.map((r) => r.clientId)) : new Set())
                  }
                />
              </div>
            );
          }
          if (col.key === '__rowsel__') {
            // 외부 선택 전체선택 — 현재 페이지의 식별 가능한 행을 한 번에 켜고 끈다.
            return (
              <div className="flex items-center justify-center">
                <input
                  type="checkbox"
                  aria-label={t.selectAll}
                  className="h-5 w-5 rounded-md border-field-line accent-primary"
                  checked={externalAllSelected}
                  onChange={(ev) => toggleExternalAll(ev.target.checked)}
                />
              </div>
            );
          }
          const def = colByKey.get(col.key);
          if (!def) return null;
          // 서버 소스가 정렬/리사이즈/재정렬 헤더를 주입한다(데이터 컬럼 좌표로 — 선두 열 제외).
          if (renderHeaderCell) return renderHeaderCell(def, index - selOffset);
          return (
            <div className="flex flex-col items-center justify-center px-2 leading-tight">
              <span className="truncate type-header text-ink-2">{def.header}</span>
              {def.hint && <span className="truncate text-[10px] font-normal text-muted-foreground">{def.hint}</span>}
            </div>
          );
        }}
        renderCell={(col, row, rowIndex) => {
          if (col.key === '__drag__') {
            // 행 드래그 핸들(⠿) — mousedown 으로 재정렬 시작(셀 선택과 무관한 선두 열).
            return (
              <div
                className="flex h-9 cursor-grab select-none items-center justify-center text-muted-foreground"
                onMouseDown={(e) => startRowDrag(e, rowIndex)}
                aria-label={t.dragRow}
                title={t.dragRow}
              >
                ⠿
              </div>
            );
          }
          if (col.key === '__sel__') {
            return (
              <div className="flex items-center justify-center">
                <input
                  type="checkbox"
                  aria-label={t.selectRow}
                  className="h-5 w-5 rounded-md border-field-line accent-primary"
                  checked={selected.has(row.clientId)}
                  onChange={(ev) =>
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (ev.target.checked) next.add(row.clientId);
                      else next.delete(row.clientId);
                      return next;
                    })
                  }
                />
              </div>
            );
          }
          if (col.key === '__rowsel__') {
            // 외부 선택 행 체크박스 — 행 식별자(serverId)로 외부 selectedIds 를 토글한다.
            const id = row.serverId;
            return (
              <div className="flex items-center justify-center">
                <input
                  type="checkbox"
                  aria-label={t.selectRow}
                  className="h-5 w-5 rounded-md border-field-line accent-primary"
                  disabled={id == null}
                  checked={id != null && rowSelection!.selectedIds.has(id)}
                  onChange={(ev) => id != null && toggleExternalRow(id, ev.target.checked)}
                />
              </div>
            );
          }
          const def = colByKey.get(col.key);
          if (!def) return null;
          const ft = fieldType(typeKey(def));
          const err = errors[row.clientId]?.[col.key];
          const warn = !err && def.warn ? def.warn(row.values[def.key], row, visibleRows) : null;
          const locked = lockedCell(def, row.serverId);
          const isEditing = editing !== null && editing.row === rowIndex && editing.key === def.key;

          // 읽기 표시 모드의 평시 셀 — 읽기 그리드의 마크업 그대로(포맷·배지·링크, 래퍼 없음 = 룩 보존).
          // 참조 컬럼(행에 __display 동반 키)은 표시명 우선·미매칭은 원본 폴백, 원본 식별자는 툴팁으로.
          if (displayMode === 'read' && !ft.edit?.modeless && !isEditing) {
            const display = refDisplay(row.values, def.key);
            const node = ft.display(display.value, {
              mode: 'read',
              format: def.format,
              options: cellOptions(def, row.values),
              rowId: row.serverId,
            });
            const content = display.title === undefined ? node : <span title={display.title}>{node}</span>;
            const inner = col.width != null ? <div className="truncate px-4">{content}</div> : content;
            // 트리 컬럼이면 들여쓰기 + expand/collapse 토글로 감싼다(다른 컬럼은 평소대로).
            return treeConfig && def.key === treeColumnKey ? renderTreeCell(inner, row) : inner;
          }

          let content: React.ReactNode;
          if (ft.edit?.modeless) {
            // 모드리스(토글) 타입 — 위젯이 곧 표시이고 클릭으로 바로 조작한다(진입/커밋 없음).
            content = ft.edit.render({
              value: row.values[def.key] as CellValue,
              // 모드리스 클릭 1회 = 1 변이 → 직전 상태를 undo 에 쌓고 적용(키보드 토글은 toggleCell).
              // radio 컬럼이면 applyToggle 이 같은 컬럼 타 행을 자동 해제한다(단일선택).
              onChange: (v) => {
                pushUndo();
                applyToggle(row.clientId, def.key, v);
              },
              onCommit: () => {},
              onCancel: () => {},
              invalid: !!err,
              entry: 'selectAll',
              options: cellOptions(def, row.values),
              ariaLabel: def.header,
              disabled: locked,
              title: locked ? t.lockedCell : undefined,
            });
          } else if (isEditing && ft.edit) {
            content = ft.edit.render({
              value: row.values[def.key] as CellValue,
              onChange: (v) => setCell(row.clientId, def.key, v),
              onCommit: commitEdit,
              onCancel: cancelEdit,
              invalid: !!err,
              entry: editing.entry,
              options: cellOptions(def, row.values),
              ariaLabel: def.header,
              // 피커 류(select·date)는 어떤 진입이든 즉시 피커를 연다(목록/달력까지 1동작).
              autoFocusOpen: ft.edit.picker,
              lookup: def.lookup, // lookup 위젯이 팝업 그리드를 띄울 참조 소스
              // lookup 선택 행을 현재 행 동명 컬럼(+명시 매핑)에 한 번에 채운다 — setCell 다중은 커밋 시 undo 1동작.
              mergeRow: (values) => {
                for (const [k, v] of Object.entries(values)) setCell(row.clientId, k, v);
              },
              gridColumnKeys: columns.map((c) => c.key),
              refFieldMap: def.refFieldMap,
            });
          } else {
            // 평시=값만 표시(드래프트 원시 문자열). 배경·텍스트 색은 td(fill)가 칠하고,
            // 잠금 셀은 커서+title 로 readonly 임을 알린다.
            content = (
              <div
                className={cn('h-9 truncate px-2 leading-9 type-cell-sub', locked && 'cursor-not-allowed')}
                title={locked ? t.lockedCell : undefined}
              >
                {ft.displayText(row.values[def.key], { mode: 'draft', options: cellOptions(def, row.values) })}
              </div>
            );
          }

          // 읽기 표시 모드의 편집/토글 셀 — auto 폭 td 가 자체 패딩(px-4)을 가져 래퍼 패딩을 뺀다.
          const wrapPad = displayMode === 'read' && col.width == null ? undefined : 'px-2';
          // h-full: 편집 컨트롤이 셀 높이를 꽉 채우게(읽기↔편집 행 높이 동일·in-place 룩의 단일 출처).
          return (
            <div className={cn('flex h-full flex-col justify-center gap-0.5', wrapPad)}>
              {content}
              {/* 에러 줄 — 셀(td)이 error fill 로 이미 위험색 글자를 깔아 그대로 따른다 */}
              {err && (
                <span className="truncate text-[10px] leading-tight" title={err}>
                  {err}
                </span>
              )}
              {warn && (
                <span className="truncate text-[10px] leading-tight text-warning" title={warn}>
                  {warn}
                </span>
              )}
            </div>
          );
        }}
        emptyRow={
          <tr>
            <td colSpan={shellColumns.length} className="py-14 text-center">
              {/* 104 원형 + 위아래로 부드럽게 떠오르는 아이콘(시안 §4.7) — 빈 결과를 또렷이(빈 결과 ≠ 에러). */}
              <div className="flex flex-col items-center gap-3">
                <span className="flex h-[104px] w-[104px] items-center justify-center rounded-full bg-line-soft">
                  <Inbox
                    className="h-11 w-11 text-ink-4 animate-[floatY_3s_ease-in-out_infinite]"
                    strokeWidth={1.5}
                    aria-hidden
                  />
                </span>
                <p className="type-title text-foreground">{emptyTitle}</p>
                <p className="type-meta text-muted-foreground">{emptyBody}</p>
              </div>
            </td>
          </tr>
        }
      />

      {/* 크롬 슬롯(서버 소스의 페이저) — 하단 버튼 바는 그 아래에 온다. */}
      {footer}

      {/* 하단 버튼 바(bottom-left/bottom-right) */}
      <GridActionBar side="bottom" buttons={actionButtons} ctx={buttonCtx} changeCount={changeCount} />
    </div>
  );
}
