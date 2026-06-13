'use client';

import * as React from 'react';
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  FoldHorizontal,
  Maximize2,
  Pin,
  PinOff,
  RotateCw,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@metaframe/web/components/ui/dropdown-menu';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';
import { useTabs } from '@metaframe/web/lib/tabs';
import { tabDisableState } from '@metaframe/web/lib/tabs';
import type { TabItem } from '@metaframe/web/lib/tabs';
import { useLayout } from '@metaframe/web/lib/layout';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 탭바 — 열어 둔 화면들을 chrome 스타일 탭으로 늘어놓는 셸 조각(vben tabs-ui chrome 이식).
 *
 * 역할: 헤더 아래 한 줄(38px)에 활성 화면 탭을 그린다. 곡선 코너·겹침(-mr-3)·활성 강조는 vben chrome
 * 동형. 탭 클릭=이동, X=닫기, 우클릭=9 컨텍스트 메뉴(닫기/고정/최대화/새로고침/새창/좌우/기타/전체),
 * 휠=가로 스크롤, 넘치면 좌우 chevron, 드래그=재정렬(고정/비고정 섞임 차단·네이티브 DnD). 우측 툴바에
 * 전체 탭 드롭다운·새로고침·최대화. 상태는 useTabs(탭 스토어)가 단일 출처다(死메타0 실동작).
 * 운영: AppShell 이 TabsProvider 안에서 헤더 아래 한 번 마운트한다(full-content 모드 제외).
 */

const GAP = 7; // vben --gap: 탭 좌우 여백·코너 반경의 기준(px).

export function TabBar() {
  const tabs = useTabs();
  const { setLayout } = useLayout();
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = React.useState(false);
  const [menu, setMenu] = React.useState<{ x: number; y: number; key: string } | null>(null);
  const dragIndex = React.useRef<number | null>(null);

  const ordered = tabs.ordered;

  // 넘침 여부를 재서 좌우 chevron 노출을 정한다.
  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => setOverflow(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ordered.length]);

  // 휠 세로 → 가로 스크롤(vben: deltaY*3).
  function onWheel(e: React.WheelEvent) {
    if (scrollRef.current) scrollRef.current.scrollBy({ left: e.deltaY * 3 });
  }

  function scrollBy(dir: 'left' | 'right') {
    scrollRef.current?.scrollBy({ left: dir === 'left' ? -150 : 150, behavior: 'smooth' });
  }

  // 드래그 재정렬 — 고정/비고정 섞임 차단(같은 고정 상태끼리만).
  function onDrop(targetIndex: number) {
    const from = dragIndex.current;
    dragIndex.current = null;
    if (from === null || from === targetIndex) return;
    const a = ordered[from];
    const b = ordered[targetIndex];
    if (!a || !b || a.affixTab !== b.affixTab) return;
    tabs.sortTabs(from, targetIndex);
  }

  return (
    <div
      className="flex h-[38px] shrink-0 items-stretch border-b border-border bg-background"
      style={{ '--gap': `${GAP}px` } as React.CSSProperties}
    >
      {/* 왼쪽 스크롤 버튼 — 넘칠 때만 */}
      {overflow && (
        <button
          type="button"
          onClick={() => scrollBy('left')}
          className="flex w-8 shrink-0 items-center justify-center border-r border-border text-muted-foreground transition-colors hover:bg-muted"
          aria-label={messages.tabbar.scrollLeft}
        >
          <ChevronsLeft className="size-4" />
        </button>
      )}

      {/* 탭 스크롤 영역 */}
      <div ref={scrollRef} onWheel={onWheel} className="flex flex-1 items-stretch overflow-x-auto overflow-y-hidden pt-0.5 [scrollbar-width:none]">
        <div className="flex h-full w-max items-stretch pr-4">
          {ordered.map((tab, i) => (
            <TabItemView
              key={tab.key}
              tab={tab}
              index={i}
              active={tab.key === tabs.activeKey}
              prevActive={ordered[i - 1]?.key === tabs.activeKey}
              onClick={() => tabs.openTab(tab.key)}
              onClose={() => tabs.closeTab(tab.key)}
              onUnpin={() => tabs.togglePin(tab.key)}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ x: e.clientX, y: e.clientY, key: tab.key });
              }}
              draggable={!tab.affixTab}
              onDragStart={() => (dragIndex.current = i)}
              onDragOver={(e) => {
                // 같은 고정 상태끼리만 드롭 허용(섞임 차단).
                const from = dragIndex.current;
                if (from !== null && ordered[from]?.affixTab === tab.affixTab) e.preventDefault();
              }}
              onDrop={() => onDrop(i)}
            />
          ))}
        </div>
      </div>

      {/* 오른쪽 스크롤 버튼 — 넘칠 때만 */}
      {overflow && (
        <button
          type="button"
          onClick={() => scrollBy('right')}
          className="flex w-8 shrink-0 items-center justify-center border-l border-border text-muted-foreground transition-colors hover:bg-muted"
          aria-label={messages.tabbar.scrollRight}
        >
          <ChevronsRight className="size-4" />
        </button>
      )}

      {/* 우측 툴바 — 전체 탭 드롭다운·새로고침·최대화 */}
      <div className="flex shrink-0 items-stretch">
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex w-9 items-center justify-center border-l border-border text-muted-foreground transition-colors hover:bg-muted"
            aria-label={messages.tabbar.more}
          >
            <ChevronDown className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {ordered.map((tab) => (
              <DropdownMenuItem key={tab.key} onSelect={() => tabs.openTab(tab.key)}>
                <DynamicIcon name={tab.icon} className="size-4 shrink-0" />
                <span className={cn('truncate', tab.key === tabs.activeKey && 'text-primary')}>{tab.title}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="button"
          onClick={() => tabs.refresh(tabs.activeKey)}
          className="flex w-9 items-center justify-center border-l border-border text-muted-foreground transition-colors hover:bg-muted"
          aria-label={messages.tabbar.reload}
        >
          <RotateCw className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => setLayout({ layout: 'full-content' })}
          className="flex w-9 items-center justify-center border-l border-border text-muted-foreground transition-colors hover:bg-muted"
          aria-label={messages.tabbar.maximize}
        >
          <Maximize2 className="size-4" />
        </button>
      </div>

      {menu && (
        <TabContextMenu
          x={menu.x}
          y={menu.y}
          tabKey={menu.key}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

/** chrome 스타일 탭 한 개 — 곡선 코너 SVG·겹침·활성 강조(vben 동형). */
function TabItemView({
  tab,
  index,
  active,
  prevActive,
  onClick,
  onClose,
  onUnpin,
  onContextMenu,
  draggable,
  onDragStart,
  onDragOver,
  onDrop,
}: {
  tab: TabItem;
  index: number;
  active: boolean;
  prevActive: boolean;
  onClick: () => void;
  onClose: () => void;
  onUnpin: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  draggable: boolean;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: () => void;
}) {
  // 활성 탭 배경(연한 포인트 틴트)·코너 채움. 비활성은 hover 시 accent.
  const fill = active ? 'fill-primary/15' : 'fill-transparent';
  return (
    <div
      className={cn(
        'group relative -mr-3 flex h-full select-none items-center',
        active ? 'z-[2]' : 'z-[1]',
      )}
      onClick={onClick}
      onContextMenu={onContextMenu}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="relative size-full px-1">
        {/* 비활성 탭 사이 구분선 — 첫 탭·활성·활성 직후엔 숨김 */}
        {index !== 0 && !active && !prevActive && (
          <div className="absolute left-[var(--gap)] top-1/2 z-0 h-4 w-px -translate-y-1/2 bg-border" />
        )}
        {/* 배경 + 곡선 코너 2개 */}
        <div className="absolute inset-0 z-[-1] px-[calc(var(--gap)-1px)] transition-opacity duration-150">
          <div
            className={cn(
              'h-full rounded-t-[var(--gap)] duration-150',
              active ? 'bg-primary/15' : 'group-hover:mx-0.5 group-hover:rounded-md group-hover:bg-accent',
            )}
          />
          <svg className={cn('absolute -left-px bottom-0 transition-all duration-150', fill)} height="7" width="7">
            <path d="M 0 7 A 7 7 0 0 0 7 0 L 7 7 Z" />
          </svg>
          <svg className={cn('absolute -right-px bottom-0 transition-all duration-150', fill)} height="7" width="7">
            <path d="M 0 0 A 7 7 0 0 0 7 7 L 0 7 Z" />
          </svg>
        </div>

        {/* 닫기/고정 아이콘 — 우측 */}
        <div className="absolute right-[var(--gap)] top-1/2 z-[3] size-4 -translate-y-1/2">
          {tab.affixTab ? (
            <Pin
              className="mt-px size-3.5 cursor-pointer text-foreground/70 hover:text-foreground"
              onClick={(e) => {
                e.stopPropagation();
                onUnpin();
              }}
            />
          ) : (
            <X
              className="mt-0.5 size-3 cursor-pointer rounded-full text-foreground/70 hover:bg-accent hover:text-foreground"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
            />
          )}
        </div>

        {/* 본문 — 아이콘 + 라벨 */}
        <div
          className={cn(
            'z-[2] mx-[calc(var(--gap)*2)] flex h-full items-center overflow-hidden rounded-t-[5px] pl-2 pr-4 text-sm duration-150',
            active ? 'text-primary' : 'text-foreground/80',
          )}
        >
          <DynamicIcon name={tab.icon} className="mr-1 size-4 shrink-0" />
          <span className="flex-1 overflow-hidden whitespace-nowrap">{tab.title}</span>
        </div>
      </div>
    </div>
  );
}

/** 탭 우클릭 컨텍스트 메뉴 — 커서 위치에 9 항목 팝업(외부 클릭·Esc 닫힘). */
function TabContextMenu({
  x,
  y,
  tabKey,
  onClose,
}: {
  x: number;
  y: number;
  tabKey: string;
  onClose: () => void;
}) {
  const tabs = useTabs();
  const { setLayout } = useLayout();
  const ref = React.useRef<HTMLDivElement>(null);
  const tab = tabs.tabs.find((t) => t.key === tabKey);
  const d = tabDisableState(tabs.tabs, tabKey, tabs.activeKey);

  React.useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  if (!tab) return null;
  const m = messages.tabbar;
  const items: ({ key: string; label: string; icon: typeof X; disabled?: boolean; onClick: () => void; separator?: boolean })[] = [
    { key: 'close', label: m.close, icon: X, disabled: d.disabledClose, onClick: () => tabs.closeTab(tabKey) },
    { key: 'affix', label: tab.affixTab ? m.unpin : m.pin, icon: tab.affixTab ? PinOff : Pin, onClick: () => tabs.togglePin(tabKey) },
    { key: 'maximize', label: m.maximize, icon: Maximize2, onClick: () => { tabs.openTab(tabKey); setLayout({ layout: 'full-content' }); } },
    { key: 'reload', label: m.reload, icon: RotateCw, disabled: d.disabledRefresh, onClick: () => tabs.refresh(tabKey), separator: true },
    { key: 'close-left', label: m.closeLeft, icon: ArrowLeftToLine, disabled: d.disabledCloseLeft, onClick: () => tabs.closeLeft(tabKey) },
    { key: 'close-right', label: m.closeRight, icon: ArrowRightToLine, disabled: d.disabledCloseRight, onClick: () => tabs.closeRight(tabKey), separator: true },
    { key: 'close-other', label: m.closeOther, icon: FoldHorizontal, disabled: d.disabledCloseOther, onClick: () => tabs.closeOther(tabKey) },
    { key: 'close-all', label: m.closeAll, icon: FoldHorizontal, disabled: d.disabledCloseAll, onClick: () => tabs.closeAll() },
  ];

  return (
    <div
      ref={ref}
      className="fixed z-[300] min-w-44 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
      style={{ left: x, top: y }}
    >
      {items.map((it) => (
        <React.Fragment key={it.key}>
          <button
            type="button"
            disabled={it.disabled}
            onClick={() => {
              it.onClick();
              onClose();
            }}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50"
          >
            <it.icon className="size-4 shrink-0" />
            {it.label}
          </button>
          {it.separator && <div className="-mx-1 my-1 h-px bg-border" />}
        </React.Fragment>
      ))}
    </div>
  );
}
