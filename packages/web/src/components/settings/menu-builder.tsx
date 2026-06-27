'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { Button } from '@metaframe/web/components/ui/button';
import { MenuForm } from '@metaframe/web/components/settings/menu-form';
import { ColumnSetup } from '@metaframe/web/components/settings/column-setup';
import { ButtonSetup } from '@metaframe/web/components/settings/button-setup';
import { DetailSetup } from '@metaframe/web/components/settings/detail-setup';
import { GridChrome, type ChromeQuery } from '@metaframe/web/components/data-grid/grid-chrome';
import { useUnsavedGuard } from '@metaframe/web/components/data-grid/unsaved-guard';
import { useConfirmDialog } from '@metaframe/web/components/data-grid/confirm-dialog';
import { registerCellAction } from '@metaframe/web/lib/grid/cell-actions';
import { treeSearchKeep } from '@metaframe/web/lib/grid/tree';
import type { GridColumn, SearchFilter } from '@metaframe/web/lib/grid/columns';
import {
  createMenu,
  deleteMenu,
  fetchMenuTree,
  setMenuLabel,
  updateMenu,
  type MenuInput,
} from '@metaframe/web/lib/admin-api';
import { registerButtonHandler, toGridButtons, type GridButton } from '@metaframe/web/lib/grid/buttons';
import type { CodeGroup, CodeMap, GridRow, Menu, MenuButton, MenuNode } from '@metaframe/web/lib/api';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 메뉴 관리 빌더 — 트리 grid 목록 + drill-down 전체화면 편집의 손수 코딩 화면(/settings/menus).
 *
 * 역할: 셸과 같은 메뉴 트리를 브라우저에서 받아 표준 그리드 크롬(GridChrome)에 트리 모드로 그린다 — 검색폼·정렬
 *  헤더·페이저·우상 버튼이 한 카드 안에 담겨 공통코드 등 일반 화면과 시각이 같다(MenuListGrid). 행 [컬럼 셋업]/
 *  [메뉴 추가] 로 같은 라우트 안에서 콘텐츠 영역 전체화면 편집(MenuEditor)으로 전환한다(mode state·URL 불변).
 *  저장 시 platform CRUD(POST/PATCH/DELETE /menus) + 라벨 용어 PUT 을 호출하고, 트리를 다시 받고
 *  router.refresh() 로 셸 사이드바를 갱신해 변경을 즉시 반영한다(신규 백엔드 0).
 * 운영: 메타를 편집하는 화면이라 메타에 의존하지 않고 손수 코딩한다(빌더는 코드, 산출물 화면은 config).
 *  목록 로딩/비어있음/에러/검색결과없음 상태를 모두 보인다(§7.5·§7.6). 메뉴 행은 트리 grid 의 표시 전용
 *  렌더(편집은 drill-down 에서)이고, 행 작업 버튼·[메뉴 추가]는 cell-action·버튼 핸들러 확장점으로 붙인다.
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

// 그리드 우상단 [메뉴 추가] 버튼 — 표준 그리드와 같은 GridActionBar 분면에 그려지도록 메타가 아닌 코드 정의
// 버튼(action='menu-add')으로 붙인다. 실제 동작(새 메뉴 drill-down 편집 진입)은 메뉴 트리·편집 상태를
// 들고 있는 MenuBuilder 가 listener 로 주입한다(위 셀 액션과 동형). 부팅 시 한 번 등록해 항상 노출한다.
let menuAddListener: (() => void) | null = null;
registerButtonHandler('menu-add', () => menuAddListener?.(), { visible: () => true });

/** 트리 grid 컬럼(ANYWARE 매핑) — 메뉴(트리 컬럼)·메뉴명칭·아이콘·Routing·컴포넌트·정렬순서·상태·작업.
 *  GridChrome 의 표시 컬럼 모델(columns.GridColumn)을 코드로 직접 정의한다(메뉴 메타가 아니라 손수 화면이라
 *  순위 영속이 없으므로 id=key·gridRank 는 표시 순서로 고정). 정렬은 형제 순서에만 영향한다(트리 계층 불변). */
const LIST_COLUMNS: GridColumn[] = [
  { id: 'label', key: 'label', header: messages.builder.list.columns.menu, align: 'left', width: null, sortable: true, defaultSortDir: 'asc', format: null, editor: null, colType: 'string', gridRank: 1, sortRank: null, defVal: null, ignoreOnSave: false },
  { id: 'name', key: 'name', header: messages.builder.list.columns.name, align: 'left', width: null, sortable: true, defaultSortDir: 'asc', format: null, editor: null, colType: 'string', gridRank: 2, sortRank: null, defVal: null, ignoreOnSave: false },
  { id: 'icon', key: 'icon', header: messages.builder.list.columns.icon, align: 'center', width: 90, sortable: false, defaultSortDir: 'asc', format: null, editor: 'icon-combo', colType: 'string', gridRank: 3, sortRank: null, defVal: null, ignoreOnSave: false },
  { id: 'path', key: 'path', header: messages.builder.list.columns.path, align: 'left', width: null, sortable: true, defaultSortDir: 'asc', format: null, editor: null, colType: 'string', gridRank: 4, sortRank: null, defVal: null, ignoreOnSave: false },
  { id: 'template', key: 'template', header: messages.builder.list.columns.template, align: 'left', width: null, sortable: true, defaultSortDir: 'asc', format: null, editor: null, colType: 'string', gridRank: 5, sortRank: null, defVal: null, ignoreOnSave: false },
  { id: 'rank', key: 'rank', header: messages.builder.list.columns.rank, align: 'right', width: 96, sortable: true, defaultSortDir: 'asc', format: null, editor: null, colType: 'number', gridRank: 6, sortRank: null, defVal: null, ignoreOnSave: false },
  { id: 'visible', key: 'visible', header: messages.builder.list.columns.visible, align: 'center', width: 88, sortable: true, defaultSortDir: 'asc', format: null, editor: 'badge', colType: 'string', gridRank: 7, sortRank: null, defVal: null, ignoreOnSave: false },
  { id: 'edit', key: 'edit', header: messages.builder.list.columns.actions, align: 'center', width: 120, sortable: false, defaultSortDir: 'asc', format: `menu-edit:${messages.builder.list.actionEdit}`, editor: 'button', colType: 'string', gridRank: 8, sortRank: null, defVal: null, ignoreOnSave: false },
  { id: 'delete', key: 'delete', header: '', align: 'center', width: 88, sortable: false, defaultSortDir: 'asc', format: `menu-delete:${messages.builder.list.actionDelete}`, editor: 'button', colType: 'string', gridRank: 9, sortRank: null, defVal: null, ignoreOnSave: false },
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

/** 메뉴 1건 → 트리 grid 행 값(id=식별·parentId 로 계층·상태는 사용/숨김 표시값). GridChrome 이 봉투로 시드한다. */
function toMenuRowValues(menu: Menu): GridRow {
  return {
    label: menu.label,
    name: menu.name,
    icon: menu.icon ?? '',
    path: menu.path,
    template: menu.template ?? '',
    rank: String(menu.rank),
    visible: menu.visible ? messages.builder.list.visibleYes : messages.builder.list.visibleNo,
    parentId: menu.parentId ?? '',
    id: menu.id,
  };
}

// 검색 필터 URL 키 — 이름(부분일치)·상태(사용/숨김 select). 컬럼 키(label·name·visible…)와 겹치지 않게 둔다.
const NAME_FILTER_KEY = 'q';
const STATUS_FILTER_KEY = 'status';

/** 트리 목록 검색 위젯 명세 — 표준 그리드와 같은 SearchFilters 폼으로 그린다(이름 텍스트·상태 드롭다운).
 *  실제 필터링은 트리 계층을 보존하도록 MenuListGrid 가 treeSearchKeep 로 수행한다(여기는 위젯 명세만). */
const MENU_SEARCH_FILTERS: SearchFilter[] = [
  {
    name: NAME_FILTER_KEY,
    label: messages.builder.list.search.name,
    widget: 'text',
    op: 'like',
    keys: [NAME_FILTER_KEY],
    initValue: null,
    refName: null,
  },
  {
    name: STATUS_FILTER_KEY,
    label: messages.builder.list.search.status,
    widget: 'select',
    op: 'eq',
    keys: [STATUS_FILTER_KEY],
    initValue: null,
    refName: null,
    options: [
      { value: 'visible', label: messages.builder.list.search.statusVisible },
      { value: 'hidden', label: messages.builder.list.search.statusHidden },
    ],
  },
];

/** 두 행을 한 컬럼 기준으로 비교한다 — rank 는 수치, 그 외는 한글 사전순(localeCompare). 트리 정렬은 형제 순서에만
 *  영향한다(buildTree 가 부모/자식을 다시 잇고 같은 부모의 자식들 사이에서만 이 순서를 보존하므로 계층은 불변). */
function compareMenuRow(a: GridRow, b: GridRow, key: string, dir: 'asc' | 'desc'): number {
  const sign = dir === 'desc' ? -1 : 1;
  if (key === 'rank') return sign * (Number(a[key]) - Number(b[key]));
  return sign * String(a[key] ?? '').localeCompare(String(b[key] ?? ''));
}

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

  // 트리를 받아 상태에 싣는다(새 allMenus → 목록 grid 가 새 진실로 리마운트). 반환값으로 호출측이 방금 저장한
  // 메뉴를 경로로 다시 찾을 수 있게 평탄 목록을 준다.
  const reload = React.useCallback(async (): Promise<Menu[]> => {
    try {
      const fresh = await fetchMenuTree();
      setTree(fresh);
      setError(false);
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

  // 그리드 우상단 [메뉴 추가] 버튼도 항상 최신 클로저를 쓰도록 ref 로 들고 listener 가 위임한다.
  const menuAddRef = React.useRef<() => void>(() => {});
  menuAddRef.current = openNew;

  // 모듈 레벨 셀 액션·버튼 액션 → 이 인스턴스의 핸들러 연결(마운트 동안만). 등록 자체는 모듈 로드 시 끝났다.
  React.useEffect(() => {
    rowActionListener = (action) => rowActionRef.current(action);
    menuAddListener = () => menuAddRef.current();
    return () => {
      rowActionListener = null;
      menuAddListener = null;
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

  // 목록 grid 의 화면 동작 — 그리드 없는 화면이라 재조회(트리 재조회+셸 갱신)만 제공한다(캐시 초기화 버튼이 쓴다).
  const refreshList = React.useCallback(() => {
    void reload();
    router.refresh();
  }, [reload, router]);

  // 목록 grid 우상단 버튼 — [메뉴 추가](코드 정의·drill-down 진입) + 메타 버튼(캐시 초기화 등). 표준 그리드와 같은
  // GridActionBar 분면에 그려진다(rank 0 으로 메뉴 추가가 메타 버튼보다 앞). 핸들러 없는·노출 조건 미통과 버튼은
  // GridChrome 이 알아서 닫는다(하드코딩 버튼 0).
  const listButtons: GridButton[] = [
    {
      key: 'menu-add',
      text: messages.builder.list.addMenu,
      icon: 'plus',
      style: 'primary',
      action: 'menu-add',
      position: 'top-right',
      rank: 0,
    },
    ...toGridButtons(buttons),
  ];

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

  // 목록 — 표준 그리드와 같은 GridChrome 크롬(검색폼·정렬 헤더·페이저·우상 버튼 한 카드)으로 트리 grid 를 그린다.
  // 페이지 제목·설명은 두지 않는다(현재 위치는 탭바·브레드크럼이 알린다 — 표준 화면 동형). 로딩/에러는 같은
  // 카드 골격으로 안내한다(§7.5·§7.6).
  return (
    // 셸 콘텐츠 패딩(p-6)을 상쇄해 메뉴 목록도 표준 그리드 화면처럼 가장자리까지 꽉 채운다(grid-screen 동형).
    <div className="-m-6 flex h-[calc(100%_+_3rem)] min-h-0 flex-col">
      {confirmDialog}
      {error ? (
        <ListStateCard>
          <p className="text-sm text-muted-foreground">{messages.builder.treeError}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => reload()}>
            {messages.error.retry}
          </Button>
        </ListStateCard>
      ) : tree === null ? (
        <ListStateCard>
          <p className="text-sm text-muted-foreground">{messages.builder.list.loading}</p>
        </ListStateCard>
      ) : (
        <MenuListGrid allMenus={allMenus} buttons={listButtons} onRefresh={refreshList} />
      )}
    </div>
  );
}

/** 목록 로딩/에러 자리 — 표준 그리드 카드와 같은 크롬으로 중앙 안내를 띄운다(빈 화면 금지·§7.5). */
function ListStateCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3 bg-card p-3 text-center">
      {children}
    </div>
  );
}

/**
 * 메뉴 트리 목록 grid — 표준 GridChrome(검색폼·정렬 헤더·페이저·우상 버튼) 위에 트리 모드로 메뉴를 그리는 클라이언트
 * 합성. master-detail 자식 그리드와 같은 패턴(ChromeQuery 로컬 상태 + 받아 둔 행에 클라이언트 쿼리)이되, 트리라서
 * 페이지 슬라이스 없이 전체를 펼치고 필터는 조상을 보존하는 treeSearchKeep 으로 좁힌다. 정렬은 형제 순서에만 영향한다.
 */
function MenuListGrid({
  allMenus,
  buttons,
  onRefresh,
}: {
  allMenus: Menu[];
  buttons: GridButton[]; // 우상단 [메뉴 추가] + 메타 버튼(캐시 초기화)
  onRefresh: () => void; // 캐시 초기화 등 화면 재조회
}) {
  // 검색(이름·상태)·정렬 로컬 쿼리 — URL 비점유. 페이지는 트리라 항상 1(전체 표시)이므로 size 는 표시에만 쓰인다.
  const [query, setQuery] = React.useState<ChromeQuery>({
    sort: '',
    dir: 'asc',
    page: 1,
    size: 20,
    filters: {},
  });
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

  // 검색·정렬 적용 — 매치 + 조상만 남기고(treeSearchKeep) 형제 순서를 정렬한다. 결과 행은 전부 한 화면에 펼친다.
  const rows = React.useMemo<GridRow[]>(() => {
    const needle = (query.filters[NAME_FILTER_KEY] ?? '').trim().toLowerCase();
    const status = query.filters[STATUS_FILTER_KEY] ?? '';
    const active = needle !== '' || status !== '';
    let menus = allMenus;
    if (active) {
      const keep = treeSearchKeep(
        allMenus,
        (m) => m.id,
        (m) => m.parentId,
        (m) => {
          const nameOk =
            needle === '' || m.label.toLowerCase().includes(needle) || m.name.toLowerCase().includes(needle);
          const statusOk = status === '' || (status === 'visible' ? m.visible : !m.visible);
          return nameOk && statusOk;
        },
      );
      menus = allMenus.filter((m) => keep.has(m.id));
    }
    const values = menus.map(toMenuRowValues);
    if (!query.sort) return values;
    return [...values].sort((a, b) => compareMenuRow(a, b, query.sort, query.dir));
  }, [allMenus, query]);

  const active = (query.filters[NAME_FILTER_KEY] ?? '') !== '' || (query.filters[STATUS_FILTER_KEY] ?? '') !== '';
  const emptyOverride =
    rows.length === 0 ? (active ? messages.builder.list.searchEmpty : messages.builder.list.empty) : undefined;

  return (
    <GridChrome
      columns={LIST_COLUMNS}
      rows={rows}
      total={rows.length}
      idField="id"
      searchFilters={MENU_SEARCH_FILTERS}
      pageSize={query.size}
      buttons={buttons}
      query={query}
      setQuery={patchQuery}
      isPending={false}
      // 내보내기 버튼은 이 화면에 없지만 크롬 계약상 필요 — 현재 검색결과 전체를 그대로 돌려준다.
      fetchAllRows={() => Promise.resolve(rows)}
      refresh={onRefresh}
      // 목록 컬럼은 메타가 아니라 코드 정의라 순서 영속이 없다(리사이즈·재정렬은 화면 안에서만, 재조회 시 초기화).
      persistColumnRank={() => Promise.resolve()}
      emptyOverride={emptyOverride}
      scrollKey="menu-tree"
      treeConfig={{ parentIdField: 'parentId', idField: 'id', treeColumnKey: 'label' }}
    />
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

      <div className="min-h-0 flex-1 overflow-auto">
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

