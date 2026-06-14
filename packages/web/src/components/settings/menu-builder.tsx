'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Plus, X } from 'lucide-react';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@metaframe/web/components/ui/select';
import { MenuForm } from '@metaframe/web/components/settings/menu-form';
import { ColumnSetup } from '@metaframe/web/components/settings/column-setup';
import { ButtonSetup } from '@metaframe/web/components/settings/button-setup';
import { DetailSetup } from '@metaframe/web/components/settings/detail-setup';
import { GridActionBar } from '@metaframe/web/components/data-grid/grid-action-bar';
import { Grid, makeRow } from '@metaframe/web/components/data-grid/grid';
import { useUnsavedGuard } from '@metaframe/web/components/data-grid/unsaved-guard';
import { useConfirmDialog } from '@metaframe/web/components/data-grid/confirm-dialog';
import { registerCellAction } from '@metaframe/web/lib/grid/cell-actions';
import { treeSearchKeep } from '@metaframe/web/lib/grid/tree';
import type { GridColumn, GridRowEnvelope } from '@metaframe/web/lib/grid/types';
import {
  createMenu,
  deleteMenu,
  fetchMenuTree,
  setMenuLabel,
  updateMenu,
  type MenuInput,
} from '@metaframe/web/lib/admin-api';
import { toGridButtons, visibleButtons, type ButtonContext } from '@metaframe/web/lib/grid/buttons';
import type { CodeGroup, CodeMap, Menu, MenuButton, MenuNode } from '@metaframe/web/lib/api';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 메뉴 관리 빌더 — 트리 grid 목록 + drill-down 전체화면 편집의 손수 코딩 화면(/settings/menus).
 *
 * 역할: 셸과 같은 메뉴 트리를 브라우저에서 받아 전체폭 들여쓰기 트리 grid 로 그리고(L1 Grid 트리 모드 재사용),
 *  행 [컬럼 셋업]/[메뉴 추가] 로 같은 라우트 안에서 콘텐츠 영역 전체화면 편집(MenuEditor)으로 전환한다(mode
 *  state·URL 불변). 저장 시 platform CRUD(POST/PATCH/DELETE /menus) + 라벨 용어 PUT 을 호출하고, 트리를
 *  다시 받고 router.refresh() 로 셸 사이드바를 갱신해 변경을 즉시 반영한다(신규 백엔드 0).
 * 운영: 메타를 편집하는 화면이라 메타에 의존하지 않고 손수 코딩한다(빌더는 코드, 산출물 화면은 config).
 *  목록 로딩/비어있음/에러/검색결과없음 상태를 모두 보인다(§7.5·§7.6). 메뉴 행은 트리 grid 의 표시 전용
 *  렌더(편집은 drill-down 에서)이고, 행 작업 버튼은 cell-action 확장점으로 붙인다.
 */

/** 콘텐츠 뷰 — 트리 grid 목록(list) / 메뉴 상세 전체화면 편집(edit). */
type ViewMode = 'list' | 'edit';

/** 행 작업 cell-action(트리 grid [컬럼 셋업]·[삭제]) 종류 — 셀 값이 메뉴 id 를 싣는다. */
type RowAction = { kind: 'edit' | 'delete'; menuId: string };

// 트리 grid 의 작업 버튼이 부르는 셀 액션 키 — 부팅(모듈 로드) 시 한 번 등록해 첫 렌더부터 활성이게 한다
// (등록을 useEffect 로 미루면 그 사이 hasCellAction=false 라 버튼이 잠깐 비활성으로 그려진다). 실제 동작은
// 마운트한 MenuBuilder 가 listener 로 주입한다(role-actions 모듈 동형).
let rowActionListener: ((action: RowAction) => void) | null = null;
registerCellAction('menu-edit', (menuId) => rowActionListener?.({ kind: 'edit', menuId }));
registerCellAction('menu-delete', (menuId) => rowActionListener?.({ kind: 'delete', menuId }));

/** 트리 grid 컬럼(ANYWARE 매핑) — 메뉴(트리 컬럼)·메뉴명칭·아이콘·Routing·컴포넌트·정렬순서·상태·작업. */
const LIST_COLUMNS: GridColumn[] = [
  { key: 'label', header: messages.builder.list.columns.menu, align: 'left' },
  { key: 'name', header: messages.builder.list.columns.name, align: 'left' },
  { key: 'icon', header: messages.builder.list.columns.icon, editor: 'icon-combo', align: 'center', width: 90 },
  { key: 'path', header: messages.builder.list.columns.path, align: 'left' },
  { key: 'template', header: messages.builder.list.columns.template, align: 'left' },
  { key: 'rank', header: messages.builder.list.columns.rank, colType: 'number', align: 'right', width: 96 },
  { key: 'visible', header: messages.builder.list.columns.visible, editor: 'badge', align: 'center', width: 88 },
  {
    key: 'edit',
    header: messages.builder.list.columns.actions,
    editor: 'button',
    format: `menu-edit:${messages.builder.list.actionEdit}`,
    align: 'center',
    width: 120,
  },
  {
    key: 'delete',
    header: '',
    editor: 'button',
    format: `menu-delete:${messages.builder.list.actionDelete}`,
    align: 'center',
    width: 88,
  },
];

/** 트리를 깊이우선 평탄화한다(상위 메뉴 선택지·경로 중복 검사·삭제 후 재선택·트리 grid 행에 쓴다). */
function flatten(tree: MenuNode[]): Menu[] {
  const out: Menu[] = [];
  for (const node of tree) {
    const { children, ...menu } = node;
    out.push(menu);
    out.push(...flatten(children));
  }
  return out;
}

/** 메뉴 1건 → 트리 grid 드래프트 봉투(serverId=메뉴 id·parentId 로 계층·상태는 사용/숨김 표시값). */
function toMenuRow(menu: Menu): GridRowEnvelope {
  return makeRow(
    {
      label: menu.label,
      name: menu.name,
      icon: menu.icon ?? '',
      path: menu.path,
      template: menu.template ?? '',
      rank: String(menu.rank),
      visible: menu.visible ? messages.builder.list.visibleYes : messages.builder.list.visibleNo,
      parentId: menu.parentId ?? '',
      id: menu.id,
    },
    menu.id,
  );
}

/** 검색폼 적용값 — 메뉴이름(contains)·상태(전체/사용/숨김). */
interface ListFilter {
  name: string;
  status: 'all' | 'visible' | 'hidden';
}

const EMPTY_FILTER: ListFilter = { name: '', status: 'all' };

export function MenuBuilder({
  codes,
  codeGroups = [],
  buttons = [],
}: {
  codes: CodeMap;
  codeGroups?: CodeGroup[]; // 공통코드 그룹 목록 — 셋업 그리드 CommonCode 바인딩 드롭다운 선택지
  buttons?: MenuButton[]; // 이 화면(/settings/menus)의 menu_buttons 메타 — 캐시 초기화 등 화면 버튼
}) {
  const router = useRouter();
  const [tree, setTree] = React.useState<MenuNode[] | null>(null);
  const [error, setError] = React.useState(false);
  const [view, setView] = React.useState<ViewMode>('list');
  const [selected, setSelected] = React.useState<Menu | null>(null); // edit 뷰에서 null=새 메뉴
  const [newNonce, setNewNonce] = React.useState(0); // '메뉴 추가' 재클릭 시 폼 리셋용
  const [reloadNonce, setReloadNonce] = React.useState(0); // 트리 재조회 시 grid 리마운트(새 서버 진실 시드)
  // 검색폼 입력(미적용) + 적용값(조회/리셋 시 갱신) — 적용값만 트리 필터에 쓴다(인메모리 클라 필터).
  const [draftFilter, setDraftFilter] = React.useState<ListFilter>(EMPTY_FILTER);
  const [filter, setFilter] = React.useState<ListFilter>(EMPTY_FILTER);

  // 셋업 그리드의 미저장 드래프트 유무 — 상세를 닫기(X·Escape) 전 경고에 쓴다(렌더와 무관해 ref).
  const dirtyRef = React.useRef(false);
  const handleDirtyChange = React.useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  // 미저장 드래프트가 있으면 커스텀 다이얼로그로 떠날지 확인받는다(취소=머무름·이동=드래프트 폐기).
  // 드래프트가 있는 동안 beforeunload 도 걸어 새로고침·탭닫기 같은 페이지 이탈에도 경고가 뜬다.
  const { requestLeave, dialog: leaveDialog } = useUnsavedGuard(() => dirtyRef.current);
  // 행 [삭제] 확인 다이얼로그(§7.6) — 공용 확인 뷰 재사용.
  const { confirm, dialog: confirmDialog } = useConfirmDialog();

  // 트리를 받아 상태에 싣고 grid 를 리마운트한다(새 서버 진실 시드). 반환값으로 호출측이 방금 저장한 메뉴를
  // 경로로 다시 찾을 수 있게 평탄 목록을 준다.
  const reload = React.useCallback(async (): Promise<Menu[]> => {
    try {
      const fresh = await fetchMenuTree();
      setTree(fresh);
      setError(false);
      setReloadNonce((n) => n + 1);
      return flatten(fresh);
    } catch {
      setError(true);
      return [];
    }
  }, []);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const allMenus = React.useMemo(() => (tree ? flatten(tree) : []), [tree]);
  const existingPaths = React.useMemo(() => new Set(allMenus.map((m) => m.path)), [allMenus]);

  // 적용된 검색 조건으로 트리 행을 좁힌다 — 매치 + 그 조상(들여쓰기 맥락)만 남긴다(treeSearchKeep). 조건이 없으면
  // 전체. grid 의 buildTree 가 부모/자식을 다시 잇는다(조상이 남아 있으므로 계층 보존).
  const visibleMenus = React.useMemo(() => {
    const active = filter.name.trim() !== '' || filter.status !== 'all';
    if (!active) return allMenus;
    const needle = filter.name.trim().toLowerCase();
    const keep = treeSearchKeep(
      allMenus,
      (m) => m.id,
      (m) => m.parentId,
      (m) => {
        const nameOk = needle === '' || m.label.toLowerCase().includes(needle) || m.name.toLowerCase().includes(needle);
        const statusOk =
          filter.status === 'all' || (filter.status === 'visible' ? m.visible : !m.visible);
        return nameOk && statusOk;
      },
    );
    return allMenus.filter((m) => keep.has(m.id));
  }, [allMenus, filter]);

  const listRows = React.useMemo(() => visibleMenus.map(toMenuRow), [visibleMenus]);

  // [메뉴 추가] — 빈 상세(새 메뉴) 전체화면으로 전환.
  function openNew() {
    dirtyRef.current = false;
    setSelected(null);
    setNewNonce((n) => n + 1);
    setView('edit');
  }

  // 행 [컬럼 셋업] — 그 메뉴 상세 편집 전체화면으로 전환.
  function openEdit(menu: Menu) {
    dirtyRef.current = false;
    setSelected(menu);
    setView('edit');
  }

  // 상세 닫기(X·Escape) — 미저장 드래프트가 있으면 확인받고, 목록으로 복귀.
  const closeEdit = React.useCallback(() => {
    requestLeave(() => {
      dirtyRef.current = false;
      setView('list');
      setSelected(null);
    });
  }, [requestLeave]);

  // 행 작업(cell-action) 처리 — 항상 최신 클로저를 쓰도록 ref 로 들고 listener 가 위임한다.
  const rowActionRef = React.useRef<(action: RowAction) => void>(() => {});
  rowActionRef.current = (action: RowAction) => {
    const menu = allMenus.find((m) => m.id === action.menuId);
    if (!menu) return;
    if (action.kind === 'edit') {
      openEdit(menu);
      return;
    }
    // 삭제 — 확인 후 기존 삭제 흐름. 확인 다이얼로그는 비동기라 then 으로 잇는다.
    void confirm({
      title: messages.builder.list.confirmDelete.title,
      body: messages.builder.list.confirmDelete.body(menu.label),
      impact: [messages.confirm.irreversible],
    }).then((ok) => {
      if (ok) void handleDelete(menu);
    });
  };

  // 모듈 레벨 셀 액션 → 이 인스턴스의 핸들러 연결(마운트 동안만). 등록 자체는 모듈 로드 시 끝났다.
  React.useEffect(() => {
    rowActionListener = (action) => rowActionRef.current(action);
    return () => {
      rowActionListener = null;
    };
  }, []);

  // 상세 편집 중 Escape = 닫기(목록 복귀). 입력칸 안에서도 동작하되 드래프트 가드가 먼저 확인한다.
  React.useEffect(() => {
    if (view !== 'edit') return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') closeEdit();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, closeEdit]);

  // 저장(생성/수정) — 메타 CRUD + 라벨 용어 PUT → 트리 재조회 + 셸 갱신 → 방금 메뉴를 다시 선택(편집 유지).
  async function handleSubmit(input: MenuInput, label: string) {
    try {
      if (selected) {
        await updateMenu(selected.id, input);
      } else {
        await createMenu(input);
      }
      await setMenuLabel(input.name, label);
      const fresh = await reload();
      router.refresh(); // RSC 셸(사이드바) 갱신
      const saved = fresh.find((m) => m.path === input.path) ?? null;
      setSelected(saved);
      toast.success(
        selected
          ? messages.builder.toast.updated(label)
          : messages.builder.toast.created(label),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : messages.builder.toast.failed);
    }
  }

  // 삭제 — 메타 DELETE → 트리 재조회 + 셸 갱신 → 목록으로 복귀. (상세 폼 삭제·행 삭제 공용.)
  async function handleDelete(menu: Menu) {
    try {
      await deleteMenu(menu.id);
      await reload();
      router.refresh();
      setSelected(null);
      setView('list');
      toast.success(messages.builder.toast.deleted);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : messages.builder.toast.failed);
    }
  }

  // 화면 버튼(menu_buttons 메타) — 그리드 없는 화면이라 screen 동작(refresh=트리 재조회+셸 갱신)만 제공한다.
  // 그리드/내보내기 전용 액션은 ACTION_UI 게이트가 알아서 닫는다(하드코딩 버튼 0).
  const buttonCtx: ButtonContext = {
    screen: {
      refresh: () => {
        void reload();
        router.refresh();
      },
    },
  };
  const screenButtons = visibleButtons(toGridButtons(buttons), buttonCtx);

  // 검색 적용(조회) / 초기화(리셋) — 적용값만 트리 필터에 반영하고 grid 를 리마운트해 펼침 상태를 새로 시드한다.
  function applyFilter() {
    setFilter(draftFilter);
    setReloadNonce((n) => n + 1);
  }
  function resetFilter() {
    setDraftFilter(EMPTY_FILTER);
    setFilter(EMPTY_FILTER);
    setReloadNonce((n) => n + 1);
  }

  // 상세 전체화면 — 기존 MenuEditor(6탭) 그대로 재사용, 좌상단 X·Escape 닫기(콘텐츠 영역 "전체화면").
  if (view === 'edit') {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4">
        {leaveDialog}
        <header className="flex shrink-0 items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={closeEdit}
            aria-label={messages.builder.list.close}
            title={messages.builder.list.close}
          >
            <X className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold tracking-tight">
            {selected ? selected.label : messages.builder.list.newTitle}
          </h1>
        </header>
        <section className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-card p-5 shadow-sm">
          <MenuEditor
            key={selected ? selected.id : `new-${newNonce}`}
            selected={selected}
            allMenus={allMenus}
            existingPaths={existingPaths}
            codes={codes}
            codeGroups={codeGroups}
            onSubmit={handleSubmit}
            onDelete={handleDelete}
            onDirtyChange={handleDirtyChange}
          />
        </section>
      </div>
    );
  }

  // 목록 — 전체폭 트리 grid + 경량 검색폼 + 우상단 [메뉴 추가][캐시 초기화].
  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {confirmDialog}
      <header className="flex shrink-0 items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{messages.builder.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{messages.builder.subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" />
            {messages.builder.list.addMenu}
          </Button>
          {/* 화면 버튼(메타) — 캐시 초기화 등. 버튼이 없으면 바 자체가 없다(메타 0=버튼 0). */}
          <GridActionBar side="top" buttons={screenButtons} ctx={buttonCtx} changeCount={0} />
        </div>
      </header>

      <ListSearchForm
        value={draftFilter}
        onChange={setDraftFilter}
        onApply={applyFilter}
        onReset={resetFilter}
      />

      <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        {error ? (
          <ListError onRetry={reload} />
        ) : tree === null ? (
          <p className="flex h-full items-center justify-center py-20 text-center text-sm text-muted-foreground">
            {messages.builder.list.loading}
          </p>
        ) : (
          <Grid
            key={reloadNonce}
            source="draft"
            displayMode="read"
            columns={LIST_COLUMNS}
            initialRows={listRows}
            emptyTitle={
              filter.name || filter.status !== 'all'
                ? messages.builder.list.searchEmpty.title
                : messages.builder.list.empty.title
            }
            emptyBody={
              filter.name || filter.status !== 'all'
                ? messages.builder.list.searchEmpty.body
                : messages.builder.list.empty.body
            }
            treeConfig={{ parentIdField: 'parentId', idField: 'id', treeColumnKey: 'label' }}
          />
        )}
      </div>
    </div>
  );
}

/** 경량 클라 검색폼 — 메뉴이름(contains)·상태 select + [리셋][조회]. 적용은 [조회] 시(인메모리 필터). */
function ListSearchForm({
  value,
  onChange,
  onApply,
  onReset,
}: {
  value: ListFilter;
  onChange: (next: ListFilter) => void;
  onApply: () => void;
  onReset: () => void;
}) {
  const s = messages.builder.list.search;
  return (
    <form
      className="flex shrink-0 flex-wrap items-end gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        onApply();
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">{s.name}</span>
        <Input
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
          placeholder={s.namePlaceholder}
          className="h-9 w-56"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">{s.status}</span>
        <Select
          value={value.status}
          onValueChange={(v) => onChange({ ...value, status: v as ListFilter['status'] })}
        >
          <SelectTrigger className="h-9 w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{s.statusAll}</SelectItem>
            <SelectItem value="visible">{s.statusVisible}</SelectItem>
            <SelectItem value="hidden">{s.statusHidden}</SelectItem>
          </SelectContent>
        </Select>
      </label>
      <div className="ml-auto flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onReset}>
          {s.reset}
        </Button>
        <Button type="submit" size="sm">
          {s.apply}
        </Button>
      </div>
    </form>
  );
}

/** 트리 목록 로딩 실패(§7.6) — 무엇이 왜·재시도. */
function ListError({ onRetry }: { onRetry: () => Promise<unknown> }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 py-20 text-center">
      <p className="text-sm text-muted-foreground">{messages.builder.treeError}</p>
      <Button type="button" variant="outline" size="sm" onClick={() => onRetry()}>
        {messages.error.retry}
      </Button>
    </div>
  );
}

/** 편집 패널 탭 키 — 메뉴 자체 / 컬럼셋업(마스터) / 조회셋업·그리드셋업(파생) / 버튼셋업 / 상세(master-detail). */
type EditorTab = 'menu' | 'columns' | 'search' | 'grid' | 'buttons' | 'details';

/**
 * 우측 편집 패널 — 탭(메뉴/컬럼셋업/조회셋업/그리드셋업/버튼셋업) + 각 탭 본문.
 *
 * '메뉴' 탭은 MenuForm(메뉴 자체 CRUD), 나머지 탭은 선택한 화면(SCREEN)의 컬럼·버튼을 인라인 편집 그리드로 다룬다.
 * 컬럼셋업=마스터(모든 컬럼), 조회셋업·그리드셋업=같은 컬럼의 검색·그리드 측면 파생 뷰, 버튼셋업=menu_buttons.
 * 셋업은 화면이 저장돼 있어야(id 필요) 의미가 있으므로, 새(미저장) 메뉴거나 그룹(MENU)이면 안내만 보인다.
 */
function MenuEditor({
  selected,
  allMenus,
  existingPaths,
  codes,
  codeGroups,
  onSubmit,
  onDelete,
  onDirtyChange,
}: {
  selected: Menu | null;
  allMenus: Menu[];
  existingPaths: Set<string>;
  codes: CodeMap; // 셋업 그리드 드롭다운 선택지(공통코드) — ColumnSetup 으로 그대로 내린다
  codeGroups: CodeGroup[]; // 공통코드 그룹 목록 — CommonCode 바인딩(선택지 세트) 드롭다운
  onSubmit: (input: MenuInput, label: string) => Promise<void>;
  onDelete: (menu: Menu) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void; // 셋업 그리드 드래프트 유무를 빌더(트리 이동 경고)로 올린다
}) {
  const [tab, setTab] = React.useState<EditorTab>('menu');
  // 현재 탭 그리드의 미저장 드래프트 유무 — 탭 전환 전 경고에 쓰고, 상위(트리 경고)에도 그대로 올린다.
  const dirtyRef = React.useRef(false);
  const handleDirty = React.useCallback(
    (dirty: boolean) => {
      dirtyRef.current = dirty;
      onDirtyChange?.(dirty);
    },
    [onDirtyChange],
  );
  // 탭 전환 시 미저장 드래프트가 있으면 커스텀 다이얼로그로 확인받는다(상위 트리 가드와 같은 UX).
  const { requestLeave, dialog: leaveDialog } = useUnsavedGuard(() => dirtyRef.current);

  // 탭 전환 — 미저장 드래프트가 있으면 확인받는다(취소=머무름·이동=드래프트 폐기[remount]).
  function switchTab(next: EditorTab) {
    if (next === tab) return;
    requestLeave(() => {
      handleDirty(false);
      setTab(next);
    });
  }
  const t = messages.builder.tabs;
  const tabs: { key: EditorTab; label: string }[] = [
    { key: 'menu', label: t.menu },
    { key: 'columns', label: t.columns },
    { key: 'search', label: t.search },
    { key: 'grid', label: t.grid },
    { key: 'buttons', label: t.buttons },
    { key: 'details', label: t.details },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {leaveDialog}
      <div className="mb-4 flex shrink-0 gap-1 border-b">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => switchTab(key)}
            aria-current={tab === key ? 'page' : undefined}
            className={cn(
              'border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              tab === key
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1">
        {tab === 'menu' && (
          <MenuForm
            selected={selected}
            allMenus={allMenus}
            existingPaths={existingPaths}
            codes={codes}
            onSubmit={onSubmit}
            onDelete={onDelete}
          />
        )}
        {/* 셋업 탭(컬럼/조회/그리드/버튼) — 미저장·그룹이면 안내(§7.6), SCREEN 이면 편집 그리드. 탭마다 key 로 remount(서버 진실 1회 조회). */}
        {tab !== 'menu' &&
          (!selected ? (
            <MetaGuide kind="needSaved" />
          ) : selected.menuType !== 'SCREEN' ? (
            <MetaGuide kind="needScreen" />
          ) : tab === 'columns' ? (
            <ColumnSetup key={`setup-${selected.id}-master`} menu={selected} mode="master" codes={codes} codeGroups={codeGroups} onDirtyChange={handleDirty} />
          ) : tab === 'search' ? (
            <ColumnSetup key={`setup-${selected.id}-search`} menu={selected} mode="search" codes={codes} codeGroups={codeGroups} onDirtyChange={handleDirty} />
          ) : tab === 'grid' ? (
            <ColumnSetup key={`setup-${selected.id}-grid`} menu={selected} mode="grid" codes={codes} codeGroups={codeGroups} onDirtyChange={handleDirty} />
          ) : tab === 'details' ? (
            <DetailSetup key={`setup-${selected.id}-details`} menu={selected} codes={codes} codeGroups={codeGroups} onDirtyChange={handleDirty} />
          ) : (
            <ButtonSetup key={`setup-${selected.id}-buttons`} menu={selected} codes={codes} onDirtyChange={handleDirty} />
          ))}
      </div>
    </div>
  );
}

/** 컬럼·버튼 탭이 의미 없는 상태 안내(미저장 메뉴 / 그룹 메뉴) — 깡통 대신 무엇이 왜·다음 행동(§7.6). */
function MetaGuide({ kind }: { kind: 'needSaved' | 'needScreen' }) {
  const g = messages.builder[kind];
  return (
    <div className="flex h-full flex-col items-center justify-center py-20 text-center">
      <p className="text-base font-semibold">{g.title}</p>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{g.body}</p>
    </div>
  );
}

