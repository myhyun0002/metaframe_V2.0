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
import type SortableLib from 'sortablejs';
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
 * 휠=가로 스크롤, 넘치면 좌우 chevron, 드래그=재정렬(SortableJS 라이브 프리뷰·끄는 동안 형제 탭이 비켜남·
 * 고정/비고정 섞임 차단). 우측 툴바에
 * 전체 탭 드롭다운·새로고침·최대화. 상태는 useTabs(탭 스토어)가 단일 출처다(死메타0 실동작).
 * 운영: AppShell 이 TabsProvider 안에서 헤더 아래 한 번 마운트한다(full-content 모드 제외).
 */

export function TabBar() {
  const tabs = useTabs();
  const { setLayout } = useLayout();
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = React.useState(false);
  const [menu, setMenu] = React.useState<{ x: number; y: number; key: string } | null>(null);
  // 최신 sortTabs 를 effect 안에서 참조하기 위한 ref(드래그 인스턴스는 마운트 시 한 번만 만든다).
  const sortTabsRef = React.useRef(tabs.sortTabs);
  sortTabsRef.current = tabs.sortTabs;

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

  // 활성 탭이 바뀌거나 탭이 늘어 넘치면 그 탭이 보이도록 스크롤한다 — 오른쪽 끝에 있는 활성 탭도
  // 왼쪽 탭들을 밀어 항상 화면에 들어온다(넘쳐서 잘려 안 보이던 문제 해소).
  React.useEffect(() => {
    const el = scrollRef.current?.querySelector<HTMLElement>('[data-active-tab="true"]');
    el?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [tabs.activeKey, ordered.length]);

  // 휠 세로 → 가로 스크롤(vben: deltaY*3).
  function onWheel(e: React.WheelEvent) {
    if (scrollRef.current) scrollRef.current.scrollBy({ left: e.deltaY * 3 });
  }

  function scrollBy(dir: 'left' | 'right') {
    scrollRef.current?.scrollBy({ left: dir === 'left' ? -150 : 150, behavior: 'smooth' });
  }

  // 드래그 재정렬 — SortableJS 로 끄는 동안 형제 탭이 애니로 비켜나는 라이브 프리뷰(vben 동형).
  // 고정 탭은 드래그 불가(filter)·고정/비고정 영역 경계를 넘지 못한다(onMove). 드래그 라이브러리는
  // 클라에서만 동적 import 해 초기 번들 밖에 둔다.
  React.useEffect(() => {
    if (!listRef.current) return;
    let sortable: SortableLib | null = null;
    let cancelled = false;
    import('sortablejs').then(({ default: Sortable }) => {
      if (cancelled || !listRef.current) return;
      sortable = Sortable.create(listRef.current, {
        animation: 300, // 형제 탭이 자리를 비켜나는 전환 시간(vben 동일)
        delay: 400, // 의도치 않은 드래그 방지 지연
        delayOnTouchOnly: true, // 마우스는 즉시 드래그, 터치만 지연(vben 동일)
        draggable: '.tab-item',
        filter: '.affix-tab', // 고정 탭은 드래그 시작 불가
        ghostClass: 'opacity-40', // 드래그 중 원위치 placeholder 를 흐리게
        onMove: (evt) => !evt.related.classList.contains('affix-tab'), // 고정 영역으로 못 넘어감
        onEnd: (evt) => {
          const { oldIndex, newIndex, item, from } = evt;
          if (oldIndex == null || newIndex == null || oldIndex === newIndex) return;
          // SortableJS 가 옮긴 DOM 을 원래대로 되돌려 React 가 순서의 단일 출처가 되게 한다.
          from.removeChild(item);
          from.insertBefore(item, from.children[oldIndex] ?? null);
          sortTabsRef.current(oldIndex, newIndex);
        },
      });
    });
    return () => {
      cancelled = true;
      sortable?.destroy();
    };
  }, []);

  return (
    <div className="flex h-[46px] shrink-0 items-end gap-1 bg-tab-bar px-2">
      {/* 왼쪽 스크롤 버튼 — 넘칠 때만 */}
      {overflow && (
        <button
          type="button"
          onClick={() => scrollBy('left')}
          className="mb-2 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-border/60"
          aria-label={messages.tabbar.scrollLeft}
        >
          <ChevronsLeft className="size-4" />
        </button>
      )}

      {/* 탭 스크롤 영역 — 탭은 바 바닥에 정렬(active탭이 콘텐츠와 이어진 흰 카드처럼 떠 보이게) */}
      <div ref={scrollRef} onWheel={onWheel} className="flex flex-1 items-end overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
        <div ref={listRef} className="flex w-max items-end">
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
            />
          ))}
        </div>
      </div>

      {/* 오른쪽 스크롤 버튼 — 넘칠 때만 */}
      {overflow && (
        <button
          type="button"
          onClick={() => scrollBy('right')}
          className="mb-2 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-border/60"
          aria-label={messages.tabbar.scrollRight}
        >
          <ChevronsRight className="size-4" />
        </button>
      )}

      {/* 우측 툴바 — 전체 탭 드롭다운·새로고침·최대화(30px 둥근 타일·세로 가운데) */}
      <div className="mb-2 flex shrink-0 items-center gap-1">
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex h-[30px] w-[30px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-border/60"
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
          className="flex h-[30px] w-[30px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-border/60"
          aria-label={messages.tabbar.reload}
        >
          <RotateCw className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => setLayout({ layout: 'full-content' })}
          className="flex h-[30px] w-[30px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-border/60"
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

/** 크롬 스타일 탭 한 개 — 회색 바 위에 떠 있는 카드. 활성=흰 배경·상단 둥근 모서리·양쪽 하단 곡선으로 바닥과 연결·포인트 700, 비활성=투명. */
function TabItemView({
  tab,
  active,
  onClick,
  onClose,
  onUnpin,
  onContextMenu,
}: {
  tab: TabItem;
  index: number;
  active: boolean;
  prevActive: boolean;
  onClick: () => void;
  onClose: () => void;
  onUnpin: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      data-active-tab={active ? 'true' : undefined}
      className={cn(
        // tab-item/affix-tab = SortableJS 드래그 단위·고정 탭 식별 클래스(드래그 로직이 셀렉터로 쓴다).
        'tab-item group relative flex select-none items-end',
        // 새 탭이 열릴 때 왼쪽에서 페이드+슬라이드로 등장 — 부드러운 착지 곡선으로 미끄러져 들어온다.
        'ease-soft animate-in fade-in slide-in-from-left-2 duration-(--duration-base)',
        tab.affixTab && 'affix-tab',
      )}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      <div
        className={cn(
          'relative flex h-9 items-center gap-2 rounded-t-[10px] pl-3.5 pr-2.5 transition-colors',
          // 활성=흰 카드가 위로 떠오르고 양쪽 하단 곡선(chrome-tab-active)으로 탭바 바닥과 이어진다(크롬 탭 동형).
          // 아래로 1px 내려(-mb-px) 탭바 하단 보더를 덮어 콘텐츠와 끊김 없이 연결하고, 포인트색 700 으로 강조한다.
          active
            ? 'chrome-tab-active z-[1] -mb-px bg-background text-primary font-bold'
            : 'text-muted-foreground hover:bg-background/50',
        )}
      >
        <DynamicIcon name={tab.icon} className="size-[15px] shrink-0" />
        <span className="overflow-hidden whitespace-nowrap text-[13px]">{tab.title}</span>
        {tab.affixTab ? (
          <Pin
            className="size-3.5 shrink-0 cursor-pointer text-foreground/60 hover:text-foreground"
            onClick={(e) => {
              e.stopPropagation();
              onUnpin();
            }}
          />
        ) : (
          <X
            className="size-[15px] shrink-0 cursor-pointer rounded-full p-px text-foreground/50 hover:bg-border hover:text-foreground"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          />
        )}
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
