'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { Button } from '@metaframe/web/components/ui/button';
import { MenuForm } from '@metaframe/web/components/settings/menu-form';
import { ColumnSetup } from '@metaframe/web/components/settings/column-setup';
import { ButtonSetup } from '@metaframe/web/components/settings/button-setup';
import { DetailSetup } from '@metaframe/web/components/settings/detail-setup';
import { GridActionBar } from '@metaframe/web/components/data-grid/grid-action-bar';
import { useUnsavedGuard } from '@metaframe/web/components/data-grid/unsaved-guard';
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
 * 메뉴 관리 빌더 — 좌측 메뉴 트리 목록 + 우측 편집 폼의 손수 코딩 화면(/settings/menus).
 *
 * 역할: 셸과 같은 메뉴 트리를 브라우저에서 받아 목록으로 그리고, 고른 메뉴를 폼으로 편집한다. 저장 시
 *  platform CRUD(POST/PATCH/DELETE /menus) + 라벨 용어 PUT 을 호출하고, 트리를 다시 받고 router.refresh()
 *  로 셸 사이드바를 갱신해 변경을 즉시 반영한다(신규 백엔드 0).
 * 운영: 메타를 편집하는 화면이라 메타에 의존하지 않고 손수 코딩한다(빌더는 코드, 산출물 화면은 config).
 *  트리 로딩/비어있음/에러 3상태를 모두 보인다(§7.5). 이번 슬라이스는 메뉴 CRUD 까지만 동작한다.
 */

/** 우측 패널 상태 — 아무것도 안 고름(empty) / 새 메뉴(new) / 기존 편집(edit). */
type PanelMode = 'empty' | 'new' | 'edit';

/** 트리를 깊이우선 평탄화한다(상위 메뉴 선택지·경로 중복 검사·삭제 후 재선택에 쓴다). */
function flatten(tree: MenuNode[]): Menu[] {
  const out: Menu[] = [];
  for (const node of tree) {
    const { children, ...menu } = node;
    out.push(menu);
    out.push(...flatten(children));
  }
  return out;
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
  const [mode, setMode] = React.useState<PanelMode>('empty');
  const [selected, setSelected] = React.useState<Menu | null>(null);
  const [newNonce, setNewNonce] = React.useState(0); // '새 메뉴' 재클릭 시 폼 리셋용
  // 셋업 그리드의 미저장 드래프트 유무 — 트리에서 다른 메뉴로 이동하기 전 경고에 쓴다(렌더와 무관해 ref).
  const dirtyRef = React.useRef(false);
  const handleDirtyChange = React.useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  // 미저장 드래프트가 있으면 커스텀 다이얼로그로 떠날지 확인받는다(취소=머무름·이동=드래프트 폐기).
  // 드래프트가 있는 동안 beforeunload 도 걸어 새로고침·탭닫기 같은 페이지 이탈에도 경고가 뜬다.
  const { requestLeave, dialog: leaveDialog } = useUnsavedGuard(() => dirtyRef.current);

  // 트리를 받아 상태에 싣는다. 반환값으로 호출측이 방금 저장한 메뉴를 경로로 다시 찾을 수 있게 평탄 목록을 준다.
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

  const allMenus = tree ? flatten(tree) : [];
  const existingPaths = new Set(allMenus.map((m) => m.path));

  function startNew() {
    requestLeave(() => {
      dirtyRef.current = false;
      setSelected(null);
      setMode('new');
      setNewNonce((n) => n + 1);
    });
  }

  function pick(menu: Menu) {
    if (mode === 'edit' && selected?.id === menu.id) return; // 같은 메뉴 재클릭 = 이동 아님(드래프트 유지)
    requestLeave(() => {
      dirtyRef.current = false;
      setSelected(menu);
      setMode('edit');
    });
  }

  // 저장(생성/수정) — 메타 CRUD + 라벨 용어 PUT → 트리 재조회 + 셸 갱신 → 방금 메뉴를 다시 선택(편집 모드).
  async function handleSubmit(input: MenuInput, label: string) {
    try {
      if (mode === 'edit' && selected) {
        await updateMenu(selected.id, input);
      } else {
        await createMenu(input);
      }
      await setMenuLabel(input.name, label);
      const fresh = await reload();
      router.refresh(); // RSC 셸(사이드바) 갱신
      const saved = fresh.find((m) => m.path === input.path) ?? null;
      setSelected(saved);
      setMode(saved ? 'edit' : 'empty');
      toast.success(
        mode === 'edit'
          ? messages.builder.toast.updated(label)
          : messages.builder.toast.created(label),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : messages.builder.toast.failed);
    }
  }

  async function handleDelete(menu: Menu) {
    try {
      await deleteMenu(menu.id);
      await reload();
      router.refresh();
      setSelected(null);
      setMode('empty');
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

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      {leaveDialog}
      <header className="flex shrink-0 items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{messages.builder.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{messages.builder.subtitle}</p>
        </div>
        {/* 상단 분면 버튼(메타) — 캐시 초기화 등. 하단 분면까지 필요해지면 그때 바를 늘린다. */}
        <GridActionBar side="top" buttons={screenButtons} ctx={buttonCtx} changeCount={0} />
      </header>

      <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[20rem_1fr]">
        {/* 좌측 — 메뉴 트리 목록(3상태) + 새 메뉴 */}
        <aside aria-label={messages.builder.treeTitle} className="flex min-h-0 flex-col rounded-lg border border-border bg-card shadow-sm">
          <div className="flex shrink-0 items-center justify-between border-b px-4 py-3">
            <span className="text-sm font-semibold">{messages.builder.treeTitle}</span>
            <Button type="button" size="sm" onClick={startNew}>
              <Plus className="h-4 w-4" />
              {messages.builder.newMenu}
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            <TreeList
              tree={tree}
              error={error}
              selectedId={mode === 'edit' ? selected?.id : undefined}
              onPick={pick}
              onRetry={reload}
            />
          </div>
        </aside>

        {/* 우측 — 편집 폼 또는 빈 상태 */}
        <section className="min-h-0 overflow-hidden rounded-lg border border-border bg-card p-5 shadow-sm">
          {mode === 'empty' ? (
            <EmptyPanel />
          ) : (
            <MenuEditor
              key={mode === 'edit' && selected ? selected.id : `new-${newNonce}`}
              selected={mode === 'edit' ? selected : null}
              allMenus={allMenus}
              existingPaths={existingPaths}
              codes={codes}
              codeGroups={codeGroups}
              onSubmit={handleSubmit}
              onDelete={handleDelete}
              onDirtyChange={handleDirtyChange}
            />
          )}
        </section>
      </div>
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

/** 좌측 트리 목록 — 로딩/에러/비어있음/목록의 3+상태(§7.5). 그룹·화면을 들여쓰기로 보인다. */
function TreeList({
  tree,
  error,
  selectedId,
  onPick,
  onRetry,
}: {
  tree: MenuNode[] | null;
  error: boolean;
  selectedId: string | undefined;
  onPick: (menu: Menu) => void;
  onRetry: () => Promise<unknown>;
}) {
  if (error) {
    return (
      <div className="space-y-3 px-2 py-6 text-center">
        <p className="text-sm text-muted-foreground">{messages.builder.treeError}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => onRetry()}>
          {messages.error.retry}
        </Button>
      </div>
    );
  }
  if (tree === null) {
    return (
      <p className="px-3 py-6 text-center text-sm text-muted-foreground">{messages.builder.treeLoading}</p>
    );
  }
  if (tree.length === 0) {
    return (
      <p className="px-3 py-6 text-center text-sm text-muted-foreground">{messages.builder.treeEmpty}</p>
    );
  }
  return (
    <ul className="space-y-0.5">
      {tree.map((node) => (
        <TreeRow key={node.id} node={node} depth={0} selectedId={selectedId} onPick={onPick} />
      ))}
    </ul>
  );
}

/** 트리 한 줄(+자식 재귀) — 라벨·경로·종류 배지. 선택된 행은 강조한다. */
function TreeRow({
  node,
  depth,
  selectedId,
  onPick,
}: {
  node: MenuNode;
  depth: number;
  selectedId: string | undefined;
  onPick: (menu: Menu) => void;
}) {
  const { children, ...menu } = node;
  const active = selectedId === node.id;
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(menu)}
        style={{ paddingLeft: `${depth * 0.75 + 0.5}rem` }}
        aria-current={active ? 'true' : undefined}
        className={cn(
          'flex w-full items-center gap-2 rounded-md py-2 pr-2 text-left text-sm transition-colors',
          active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
        )}
      >
        <span className="truncate font-medium">{node.label}</span>
        <span
          className={cn('truncate text-xs', active ? 'text-primary-foreground/80' : 'text-muted-foreground')}
        >
          {node.path}
        </span>
        <span
          className={cn(
            'ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold',
            active ? 'bg-primary-foreground/20' : 'bg-muted text-muted-foreground',
          )}
        >
          {node.menuType}
        </span>
      </button>
      {children.length > 0 && (
        <ul className="space-y-0.5">
          {children.map((child) => (
            <TreeRow key={child.id} node={child} depth={depth + 1} selectedId={selectedId} onPick={onPick} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** 우측 빈 상태 — 아무 메뉴도 안 골랐을 때(고르거나 새로 만들라고 안내). */
function EmptyPanel() {
  return (
    <div className="flex h-full flex-col items-center justify-center py-20 text-center">
      <p className="text-base font-semibold">{messages.builder.emptyPanel.title}</p>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">{messages.builder.emptyPanel.body}</p>
    </div>
  );
}
