import { toast } from 'sonner';
import type { GridColumn } from './columns';
import { rawCellValue } from './clipboard';
import { registerCellAction, requestCellGridRefresh } from './cell-actions';
import type { RowValues } from './types';
import { applyEntityDdl, clearPlatformCache, dispatchServerAction, syncEntityScreen } from '@metaframe/web/lib/admin-api';
import type { ButtonPosition, GridRow, MenuButton, MenuDetailButton } from '@metaframe/web/lib/api';
import { messages } from '@metaframe/web/lib/messages';

// 잡 스케줄러(L1) 수동 실행 — 서버 실행 액션(POST /actions/job.run)을 디스패치해 결과를 토스트로 보이고,
// 성공하면 그리드를 재조회해 카운터·최근결과를 즉시 반영한다(§7.5). 셀이 행 식별자(잡 id)를 싣는다.
// 화이트리스트 밖/잡 없음은 서버가 400 으로 거부하고 그 안내가 catch 로 흘러 토스트된다(§7.6).
registerCellAction('job.run', (jobId) => {
  void dispatchServerAction('job.run', null, { id: jobId })
    .then((result) => {
      if (result.ok) {
        toast.success(result.message ?? messages.grid.serverAction.done('실행'));
        requestCellGridRefresh(); // ok_count·last_result 를 새 값으로 갱신
      } else {
        toast.error(result.message ?? messages.grid.serverAction.failed);
      }
    })
    .catch((error) =>
      toast.error(error instanceof Error && error.message ? error.message : messages.grid.serverAction.failed),
    );
});

// 잡 활성 토글 — 맨 앞 [실행/중지] 버튼(toggle-action 필드타입·gridFormat='job.toggle')이 부르는 내장
// cell-action. 셀이 행 식별자(잡 id)를 싣고, 서버 토글 액션(POST /actions/job.toggle)을 디스패치해 is_active 를
// 뒤집고 스케줄러를 재동기화한다. 성공하면 그리드를 재조회해 버튼(▶↔■)과 결과를 즉시 반영한다(§7.5).
// 잡 없음은 서버가 400 으로 거부하고 그 안내가 catch 로 흘러 토스트된다(§7.6).
registerCellAction('job.toggle', (jobId) => {
  void dispatchServerAction('job.toggle', null, { id: jobId })
    .then((result) => {
      if (result.ok) {
        toast.success(result.message ?? messages.grid.serverAction.done('토글'));
        requestCellGridRefresh(); // 버튼 상태(▶↔■)와 last_result 를 새 값으로 갱신
      } else {
        toast.error(result.message ?? messages.grid.serverAction.failed);
      }
    })
    .catch((error) =>
      toast.error(error instanceof Error && error.message ? error.message : messages.grid.serverAction.failed),
    );
});

/**
 * 그리드 버튼 액션 레지스트리 — 메타(menu_buttons/menu_detail_buttons)의 action 키를 실제 동작에
 * 매핑한다(코드 한 곳).
 *
 * 역할: 버튼은 전부 메타(또는 손수 화면의 코드 정의 스펙)에서 오고, 그 action 키가 "무엇을 하는지"는
 *  여기서 한 번 정의해 모든 그리드가 재사용한다(§3.5). 핸들러가 등록된 action 만 화면에 그려 "눌러도
 *  아무것도 안 하는 버튼"을 원천 차단하고, 노출/비활성/로딩 같은 버튼 상태도 액션별 룩업(ACTION_UI)으로
 *  데이터 주도로 정한다(분기 사다리 없음).
 * 운영: 그리드 내부 동작(행추가·삭제·저장·복제)은 DraftGrid 가 GridApi 로 묶어 넘기고, 화면(데이터 출처)
 *  동작(재조회·전체 행 내보내기)은 크롬이 ScreenApi 로 주입한다. 새 액션 종류는 여기 한 줄 추가로 늘린다.
 *  (조회·리셋은 메타 액션이 아니라 검색 폼 영역에 내장된 기능이라 여기 없다 — 모든 그리드가 자동 제공.)
 */

/** 정규화된 그리드 버튼 1개 — 메타 버튼·코드 정의 버튼이 같은 형상으로 4분면 바에 그려진다. */
export interface GridButton {
  key: string; // React key(메타 id 또는 action 이름)
  text: string; // 표시 문구(용어 해석 결과 또는 메시지 단일 출처)
  icon: string | null; // lucide 아이콘 키(icons 레지스트리)
  style: string; // 스타일 키(코드그룹 BUTTON_STYLE) — variant 매핑은 grid-action-bar 코드
  action: string; // 핸들러 레지스트리 키
  // 서버 액션 키(자식 버튼 메타 logic) — custom 액션이 POST /actions/{logic} 으로 디스패치한다. 없으면 null.
  logic?: string | null;
  position: ButtonPosition;
  rank: number; // 같은 위치(분면) 안에서의 순서
}

/** 그리드 내부 동작 API — DraftGrid 가 자기 상태로 만들어 버튼 핸들러·상태 판정에 넘긴다. */
export interface GridApi {
  addRow(): void;
  deleteSelected(): void;
  duplicateSelected(): void;
  save(): void | Promise<void>;
  selectedCount: number; // 체크된 행 수(삭제·복제 활성 기준)
  pendingChanges: boolean; // 미저장 변경 유무(저장 활성 기준)
  saving: boolean; // 저장 라운드트립 중(저장 버튼 로딩)
  canSave: boolean; // 영속 계약(writeContract) 유무 — 없으면 저장 버튼을 그리지 않는다
  activeRow: RowValues | null; // 활성 셀 행의 값(없으면 null) — 행 대상 액션(엔티티 적용 등)이 쓴다
}

/** 확인 다이얼로그 요청 — 무슨 일(title·body)·영향(impact)·무엇이 바뀌나(summary)·원문(detail). */
export interface ConfirmRequest {
  title: string;
  body: string; // 한 줄 핵심 + 원인(서버 안내가 단일 출처)
  severity?: 'danger' | 'info'; // 기본 danger(파괴적 확인) — info 는 일반 확인 톤
  impact?: string[]; // 또렷한 영향 배지 문구(데이터 N건·되돌릴 수 없음 등)
  summary?: string[]; // 평이한 변경 요약(한 줄씩) — 사용자가 읽는 본문 리스트
  detail?: string[]; // 개발자용 원문(계획 SQL 등) — '자세히 보기' 접힘(기본 닫힘)
  confirmText?: string;
  cancelText?: string;
}

/** 화면(데이터 출처) 동작 API — 크롬(서버/디테일)이 자기 데이터 출처에 맞게 구현해 주입한다.
 *  그리드 없는 화면(메뉴 관리 빌더 등)은 refresh 만 구현한다 — 내보내기 능력은 그때 자동으로 닫힌다. */
export interface ScreenApi {
  refresh(): void; // 서버 재조회(마스터=RSC refresh·디테일=자식 재조회·빌더=트리 재조회)
  // 현재 검색조건의 전체 행(페이지 무관) — 내보내기가 쓴다. 실패는 throw. 없으면 내보내기 버튼이 안 그려진다.
  fetchAllRows?(): Promise<GridRow[]>;
  columns?: GridColumn[]; // 내보내기 CSV 헤더·값 추출 기준(표시 컬럼 순서)
  // 커스텀 확인 다이얼로그(§7.1 — 네이티브 confirm 금지). true=사용자가 실행을 확인.
  confirm?(req: ConfirmRequest): Promise<boolean>;
}

/** 버튼 핸들러·상태 판정에 넘기는 컨텍스트 — grid 는 그리드 없는 화면(빌더 헤더 버튼)이면,
 *  screen 은 크롬 없는 드래프트 그리드(빌더 셋업)면 비어 있다. 빠진 쪽 능력은 ACTION_UI 가 닫는다. */
export interface ButtonContext {
  grid?: GridApi;
  screen?: ScreenApi;
}

// 클릭된 버튼 자신(button)을 함께 받을 수 있다 — 버튼 메타(logic 등)를 읽는 핸들러(custom)용. 대부분은 ctx 만 쓴다.
export type ButtonHandler = (ctx: ButtonContext, button?: GridButton) => void | Promise<void>;

/** action 키 → 동작. 등록된 키만 화면에 그려진다(동작 없는 버튼 금지). */
export const buttonHandlers: Record<string, ButtonHandler> = {
  add: ({ grid }) => grid?.addRow(),
  delete: ({ grid }) => grid?.deleteSelected(),
  duplicate: ({ grid }) => grid?.duplicateSelected(),
  save: ({ grid }) => grid?.save(),
  refresh: ({ screen }) => screen?.refresh(),
  export: async ({ screen }) => {
    if (!screen?.fetchAllRows || !screen.columns) return;
    // 현재 검색조건(필터·정렬) 그대로 전체 결과를 받아 CSV 다운로드 — 결과·실패를 토스트로 알린다(§7.5).
    try {
      const rows = await screen.fetchAllRows();
      downloadCsv(screen.columns, rows);
      toast.success(messages.grid.exportDone(rows.length));
    } catch {
      toast.error(messages.grid.exportFailed);
    }
  },
  // platform 캐시 초기화 — DB 직접 변경(DBeaver 등)을 다음 읽기에 반영시키고 화면을 재조회한다(§7.5 토스트).
  'cache-clear': async ({ screen }) => {
    try {
      await clearPlatformCache();
      screen?.refresh();
      toast.success(messages.grid.cacheCleared);
    } catch {
      toast.error(messages.grid.cacheClearFailed);
    }
  },
  // 엔티티 생성/적용 — 활성 행 엔티티의 DDL 게이트 실행. 파괴적 변경은 계획 SQL·영향 행 수를
  // 확인 다이얼로그로 보여 주고, 사용자가 확인하면 confirm=true 로 다시 부른다(2단계).
  'entity-apply': async ({ grid, screen }) => {
    const id = activeEntityId(grid);
    if (!id) return;
    try {
      const first = await applyEntityDdl(id);
      if (first.applied) {
        toast.success(messages.entity.applied(first.plan.length));
        screen?.refresh();
        return;
      }
      // 미실행 + 비파괴 = "변경 없음" 류 — 서버 안내를 그대로 보인다(§7.6 단일 출처).
      if (!first.destructive) {
        toast.info(first.guidance ?? messages.entity.applyFailed);
        return;
      }
      const ok = await screen?.confirm?.({
        title: messages.entity.confirmTitle,
        body: first.guidance ?? messages.entity.confirmBody,
        // 영향을 또렷한 배지로 — 영향 행 수(있을 때만) + 되돌릴 수 없음.
        impact: [
          ...(first.lossEstimate != null ? [messages.confirm.affectedRows(first.lossEstimate)] : []),
          messages.confirm.irreversible,
        ],
        summary: first.summary, // 평이한 변경 요약(서버 단일 출처)
        detail: first.plan, // 원문 SQL — '자세히 보기' 접힘
        confirmText: messages.entity.confirmRun,
      });
      if (!ok) return;
      const second = await applyEntityDdl(id, true);
      if (second.applied) {
        toast.success(messages.entity.applied(second.plan.length));
        screen?.refresh();
      } else {
        // confirm 으로도 실행 불가(복수 rename 등) — 서버의 절차 안내를 보인다.
        toast.error(second.guidance ?? messages.entity.applyFailed);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : messages.entity.applyFailed);
    }
  },
  // 서버 커스텀 동작 — 버튼 logic 키를 POST /actions/{logic} 으로 디스패치한다(서버 ActionRegistry 가
  // 핸들러를 실행). 결과 메시지는 서버가 단일 출처(§7.6) — 성공/실패를 토스트로 보인다.
  custom: async ({ grid }, button) => {
    if (!button?.logic) {
      // logic 미설정 버튼은 침묵 대신 어디서 설정하면 되는지 안내한다(§7.6).
      toast.info(messages.grid.serverAction.needLogic);
      return;
    }
    try {
      // 활성 행 값을 입력으로 동봉한다(행 대상 동작 대비 — 없으면 null·핸들러가 해석).
      const result = await dispatchServerAction(button.logic, button.logic, { row: grid?.activeRow ?? null });
      if (result.ok) toast.success(result.message ?? messages.grid.serverAction.done(button.text));
      else toast.error(result.message ?? messages.grid.serverAction.failed);
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : messages.grid.serverAction.failed);
    }
  },
  // 화면 동기화 — 활성 행 엔티티의 관리 화면(menus/menu_columns 행)을 만든다. 성공하면 사이드바에
  // 새 화면이 보이도록 셸을 재조회한다.
  'entity-sync': async ({ grid, screen }) => {
    const id = activeEntityId(grid);
    if (!id) return;
    try {
      const result = await syncEntityScreen(id);
      toast.success(messages.entity.synced(result.path, result.createdColumns + result.createdButtons));
      screen?.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : messages.entity.syncFailed);
    }
  },
};

/** 활성 행의 엔티티 id — 행 미선택·미저장 새 행이면 무엇을 하면 되는지 안내하고 null(§7.6). */
function activeEntityId(grid?: GridApi): string | null {
  if (!grid?.activeRow) {
    toast.info(messages.entity.pickRow);
    return null;
  }
  const id = grid.activeRow['id'];
  if (typeof id !== 'string' || !id) {
    toast.info(messages.entity.needSavedRow);
    return null;
  }
  return id;
}

/** 핸들러가 등록된 action 인지 — 미등록(custom 등)은 렌더하지 않는다(동작 없는 버튼 금지). */
export function hasHandler(action: string): boolean {
  return action in buttonHandlers;
}

/**
 * 클라이언트 버튼 핸들러 확장점 — 소비 서비스(L2)가 자기 화면의 커스텀 버튼 동작을 분기 추가 없이 등록한다.
 *
 * 역할: 내장 핸들러(add·save·refresh·custom 등)로 표현 못 하는 동작(예: 운영 화면의 계정 활성화·비번 변경
 *       모달)을 메타 버튼의 action 키로 붙인다 — `registerOptionSource` 와 같은 등록형(레지스트리 1곳·분기 0).
 *       메타 버튼의 action 이 등록 키면 그리드가 그 버튼을 그리고 클릭 시 이 핸들러를 부른다. 선택적 ui 로
 *       노출/비활성/로딩 조건을 데이터로 준다(예: 활성 행이 있어야 활성화). 핸들러는 ctx(grid·screen)와
 *       클릭된 버튼 메타를 받는다 — 모달이 필요한 동작은 ctx 밖(소비측 모달 호스트)을 열어 입력을 받는다.
 * 운영: 부팅(클라 모듈 로드) 시 한 번 등록한다 — `registerOptionSource` 처럼 화면 렌더 전에 import 되어야 한다.
 */
export function registerButtonHandler(action: string, handler: ButtonHandler, ui?: ActionUi): void {
  buttonHandlers[action] = handler;
  if (ui) ACTION_UI[action] = ui;
}

/** 액션별 버튼 상태 판정 — 노출/비활성/로딩을 데이터로 정한다(미지정=항상 노출·활성). */
export interface ActionUi {
  visible?: (ctx: ButtonContext) => boolean;
  disabled?: (ctx: ButtonContext) => boolean;
  busy?: (ctx: ButtonContext) => boolean;
}

export const ACTION_UI: Record<string, ActionUi> = {
  // 그리드 내부 동작은 그리드가 있을 때만 — 그리드 없는 화면(빌더 헤더 버튼 바)에선 그리지 않는다.
  add: { visible: (c) => !!c.grid },
  delete: { visible: (c) => !!c.grid, disabled: (c) => !c.grid || c.grid.selectedCount === 0 },
  duplicate: { visible: (c) => !!c.grid, disabled: (c) => !c.grid || c.grid.selectedCount === 0 },
  // 저장은 영속 계약이 있는 그리드에서만 — 계약 없는 화면의 save 메타는 그리지 않는다(눌러도 영속 불가).
  save: {
    visible: (c) => c.grid?.canSave ?? false,
    disabled: (c) => !c.grid || (!c.grid.pendingChanges && !c.grid.saving),
    busy: (c) => c.grid?.saving ?? false,
  },
  // 화면 동작은 크롬(ScreenApi)이 있을 때만 — 내보내기는 전체 행 조회 능력(fetchAllRows)까지 있어야 그린다.
  export: { visible: (c) => !!c.screen?.fetchAllRows },
  refresh: { visible: (c) => !!c.screen },
  // 캐시 초기화는 화면 재조회(refresh) 대상이 있을 때만 — 비우고 나서 새 값을 바로 보여 준다.
  'cache-clear': { visible: (c) => !!c.screen },
  // 엔티티 액션은 행 대상 — 활성 행이 있어야 활성화된다(삭제 버튼의 선택 게이트와 같은 관례).
  'entity-apply': { visible: (c) => !!c.grid && !!c.screen, disabled: (c) => !c.grid?.activeRow },
  'entity-sync': { visible: (c) => !!c.grid && !!c.screen, disabled: (c) => !c.grid?.activeRow },
};

/** 화면에 그릴 버튼만 추린다 — 핸들러 등록 + 액션별 노출 조건 통과. */
export function visibleButtons(buttons: GridButton[], ctx: ButtonContext): GridButton[] {
  return buttons.filter((b) => hasHandler(b.action) && (ACTION_UI[b.action]?.visible?.(ctx) ?? true));
}

/** 메타 버튼(마스터/상세 동형) → 정규화 버튼. 표시 순서·위치는 메타가 정한다(logic 은 자식 버튼만 가진다). */
export function toGridButtons(buttons: Array<MenuButton | MenuDetailButton>): GridButton[] {
  return buttons.map((b) => ({
    key: b.id,
    text: b.text,
    icon: b.icon,
    style: b.style,
    action: b.action,
    logic: 'logic' in b ? b.logic : null,
    position: b.position,
    rank: b.rank,
  }));
}

// 손수 화면(빌더 셋업 등)의 표준 버튼 정의 — 메타 없는 드래프트 그리드가 같은 4분면 체계로 버튼을 단다.
const DRAFT_BUTTONS: Record<string, GridButton> = {
  add: { key: 'add', text: messages.builder.grid.add, icon: 'plus', style: 'primary', action: 'add', position: 'top-left', rank: 1 },
  duplicate: { key: 'duplicate', text: messages.builder.grid.duplicate, icon: 'copy', style: 'default', action: 'duplicate', position: 'top-left', rank: 2 },
  delete: { key: 'delete', text: messages.builder.grid.delete, icon: 'trash', style: 'danger', action: 'delete', position: 'top-left', rank: 3 },
  save: { key: 'save', text: messages.builder.grid.save, icon: 'save', style: 'primary', action: 'save', position: 'top-right', rank: 1 },
};

/** 표준 버튼 묶음을 골라 받는다(손수 화면용) — 예: draftGridButtons('add', 'delete', 'save'). */
export function draftGridButtons(...actions: Array<keyof typeof DRAFT_BUTTONS>): GridButton[] {
  return actions.map((a) => DRAFT_BUTTONS[a]);
}

/**
 * 표시 컬럼 순서대로 행들을 CSV 로 만들어 다운로드한다(내보내기 공용).
 * 값 추출은 클립보드 복사와 같은 원시 값 규칙을 공유한다(천단위 포맷 없이 데이터 그대로).
 */
function downloadCsv(columns: GridColumn[], rows: GridRow[]): void {
  const header = columns.map((c) => csvCell(c.header)).join(',');
  const body = rows.map((row) => columns.map((c) => csvCell(rawCellValue(row[c.key]))).join(','));
  // 한글 엑셀에서 깨지지 않도록 UTF-8 BOM 을 앞에 붙인다.
  const csv = '﻿' + [header, ...body].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, 'export.csv');
}

/** RFC 4180 — 쉼표·따옴표·줄바꿈이 있으면 따옴표로 감싸고 내부 따옴표는 두 번 쓴다. */
function csvCell(text: string): string {
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Blob 을 임시 링크로 클릭해 파일 저장 다이얼로그를 띄운다(브라우저에서만 호출). */
function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
