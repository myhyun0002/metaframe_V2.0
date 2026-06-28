'use client';

import * as React from 'react';
import { ChevronsLeft, ChevronsRight, Menu, Pin, PinOff } from 'lucide-react';
import { SidebarNav } from '@metaframe/web/components/layout/sidebar-nav';
import { HeaderMenu, MixedIconColumn, entryContainsActive } from '@metaframe/web/components/layout/shell-menu';
import { usePathname } from 'next/navigation';
import { Minimize2 } from 'lucide-react';
import { useSidebarDrag } from '@metaframe/web/components/layout/use-sidebar-drag';
import { TabBar } from '@metaframe/web/components/layout/tab-bar';
import { TabsProvider, useTabs } from '@metaframe/web/lib/tabs';
import { useLayout } from '@metaframe/web/lib/layout';
import {
  CONTENT_COMPACT_WIDTH,
  HEADER_HEIGHT,
  HEADER_TRIGGER_DISTANCE,
  SIDEBAR_COLLAPSE_WIDTH,
  SIDEBAR_DRAG_MAX,
  SIDEBAR_DRAG_MIN,
  SIDEBAR_MIXED_WIDTH,
  Z_INDEX_BASE,
} from '@metaframe/web/lib/layout';
import type { HeaderMode, LayoutMode } from '@metaframe/web/lib/layout';
import type { NavEntry, NavItem } from '@metaframe/web/lib/nav';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 앱 셸 — vben 7 레이아웃 모드를 그대로 옮긴 어드민 셸(껍데기=vben·알맹이=metaframe 기능).
 *
 * 역할: 모든 대시보드 화면이 공유하는 셸. 레이아웃 프리퍼런스(모드·헤더 동작·콘텐츠 폭·사이드바 접힘/
 * 고정/폭)를 읽어 사이드바·헤더·콘텐츠의 배치·폭·z-index·트랜지션을 계산하고, 같은 메뉴 트리(DB)를 모드별
 * 형태로 렌더한다. 사이드바는 접기·hover 펼침·드래그 리사이즈를 지원하고, 좁은 화면(md768 미만)에선
 * 드로어+마스크로 바뀐다. 헤더는 fixed/static/auto/auto-scroll 로 동작한다. 브레드크럼·검색·테마·계정 같은
 * 위젯은 슬롯(breadcrumb·headerActions)으로 받아 그대로 둔다(기능 보존). 고정 뷰포트(h-dvh)라 바깥은
 * 스크롤하지 않고 콘텐츠만 내부 스크롤한다(그리드 가로 스크롤 보존과 정합).
 * 운영: 셸 RSC 레이아웃이 메뉴 트리·위젯을 주입해 한 번 마운트한다. LayoutProvider 안에서만 동작한다.
 */
export function AppShell({
  navTree,
  navItems,
  affixPaths,
  logo,
  breadcrumb,
  headerActions,
  children,
}: {
  // 사이드바·헤더·믹스드 메뉴가 공통으로 쓰는 그룹 트리(DB 메뉴).
  navTree: NavEntry[];
  // 평면 화면 목록 — 탭 라벨·아이콘 해석에 쓴다(DB 메뉴).
  navItems: NavItem[];
  // 항상 열려 있는 고정 탭 경로(보통 홈 /dashboard) — 없으면 빈 배열.
  affixPaths?: string[];
  // 브랜드 마크(로고+상호명) — 모드에 따라 사이드바 상단 또는 헤더 좌측에 놓인다.
  logo: React.ReactNode;
  // 현재 위치 표시(평면 화면 목록 기반) — 사이드바형 모드의 헤더 좌측.
  breadcrumb: React.ReactNode;
  // 헤더 우측 위젯 묶음(검색·테마·계정·도메인 선택기 등).
  headerActions: React.ReactNode;
  children: React.ReactNode;
}) {
  // 탭 스토어를 셸 전체에 깔아 탭바·콘텐츠 새로고침 key 가 같은 출처를 본다.
  return (
    <TabsProvider navItems={navItems} affixPaths={affixPaths}>
      <AppShellBody navTree={navTree} logo={logo} breadcrumb={breadcrumb} headerActions={headerActions}>
        {children}
      </AppShellBody>
    </TabsProvider>
  );
}

function AppShellBody({
  navTree,
  logo,
  breadcrumb,
  headerActions,
  children,
}: {
  navTree: NavEntry[];
  logo: React.ReactNode;
  breadcrumb: React.ReactNode;
  headerActions: React.ReactNode;
  children: React.ReactNode;
}) {
  const { preferences, isMobile, setLayout } = useLayout();
  const { refreshKey } = useTabs();
  // 모바일은 vben 동형으로 항상 sidebar-nav 로 강제한다(드로어 동작).
  const mode: LayoutMode = isMobile ? 'sidebar-nav' : preferences.layout;

  const scrollRef = React.useRef<HTMLElement>(null);
  const headerHidden = useHeaderAutoHide(preferences.headerMode, scrollRef);
  // 최대화(full-content) 해제 시 돌아갈 직전 모드를 기억한다.
  const lastNonFull = React.useRef<LayoutMode>('sidebar-nav');

  const isFullContent = mode === 'full-content';
  const isHeaderNav = mode === 'header-nav';
  const isMixedNav = mode === 'mixed-nav';
  const isHeaderMixedNav = mode === 'header-mixed-nav';
  if (!isFullContent) lastNonFull.current = mode;
  // 사이드바를 가진 모드(헤더 전용·풀콘텐츠 제외).
  const hasSidebar = !isFullContent && !isHeaderNav;
  // 헤더가 위에 가로로 걸치는 모드(헤더 메뉴/믹스드) — 구조 분기.
  const headerOnTop = isHeaderNav || isMixedNav;

  // 새로고침 시 화면 컴포넌트를 재마운트(재요청)하려고 본문을 refreshKey 로 감싼다(keep-alive=상태 외부화·ADR 0077).
  const keyedChildren = <React.Fragment key={refreshKey}>{children}</React.Fragment>;

  // 콘텐츠 본문 — 일반 모드와 full-content(최대화) 모드가 같은 래퍼(ShellContent·p-6·내부 스크롤)를 공유한다.
  // 그래야 grid 화면의 -m-6(셸 패딩 상쇄)이 두 모드에서 똑같이 동작한다. full-content 가 이 래퍼를 안 쓰면
  // 패딩이 없어 grid 의 음수 마진만 적용돼 콘텐츠가 위·왼쪽으로 잘린다(최대화 시 잘림 버그).
  const content = <ShellContent scrollRef={scrollRef} contentCompact={preferences.contentCompact}>{keyedChildren}</ShellContent>;

  if (isFullContent) {
    return (
      <div className="relative flex h-dvh w-full overflow-hidden bg-background-deep">
        {content}
        {/* 최대화 해제 — 셸이 숨었으니 떠 있는 버튼으로 직전 모드로 돌아간다. */}
        <button
          type="button"
          onClick={() => setLayout({ layout: lastNonFull.current })}
          aria-label={messages.tabbar.restore}
          className="fixed right-4 top-4 z-[300] flex h-9 w-9 items-center justify-center rounded-md border border-input bg-background text-muted-foreground shadow-md transition-colors hover:bg-muted"
        >
          <Minimize2 className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex h-dvh w-full overflow-hidden">
      {/* 사이드바형 모드: [사이드바][헤더+콘텐츠 컬럼] */}
      {hasSidebar && !headerOnTop && (
        <ShellSidebar navTree={navTree} mode={mode} isMobile={isMobile} logo={logo} />
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <ShellHeader
          mode={mode}
          isMobile={isMobile}
          hidden={headerHidden}
          logo={headerOnTop || isHeaderMixedNav ? logo : null}
          breadcrumb={!headerOnTop && !isHeaderMixedNav ? breadcrumb : null}
          navTree={navTree}
          actions={headerActions}
        />
        {/* 탭바 — 헤더 아래 한 줄(열린 화면 다중 탭). 헤더와 함께 자동 숨김 영역 밖이라 항상 보인다. */}
        <TabBar />

        {/* 헤더가 위에 걸치는 모드: 헤더 아래 [사이드바][콘텐츠] 행 */}
        {headerOnTop ? (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            {isMixedNav && <ShellSidebar navTree={navTree} mode={mode} isMobile={isMobile} logo={null} />}
            {content}
          </div>
        ) : (
          content
        )}
      </div>

      {/* 모바일 드로어 뒤 어둠막 — 펼쳐졌을 때만. 누르면 사이드바를 닫는다. */}
      {isMobile && !preferences.sidebarCollapsed && (
        <button
          type="button"
          aria-label={messages.nav.collapse}
          onClick={() => setLayout({ sidebarCollapsed: true })}
          className="fixed inset-0 size-full bg-overlay transition-[background-color] duration-200"
          style={{ zIndex: Z_INDEX_BASE }}
        />
      )}
    </div>
  );
}

/**
 * 헤더 자동 숨김 — 헤더 모드에 따라 헤더를 숨길지 판정한다.
 * auto: 마우스가 화면 상단 근처를 벗어나면 숨김. auto-scroll: 콘텐츠를 아래로 스크롤하면 숨기고 위로
 * 올리면 보임(300ms 스로틀). fixed/static: 항상 보임. 스크롤 소스는 콘텐츠 내부 스크롤 요소다(고정 뷰포트).
 */
function useHeaderAutoHide(
  headerMode: HeaderMode,
  scrollRef: React.RefObject<HTMLElement | null>,
): boolean {
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    if (headerMode !== 'auto') return;
    const onMove = (e: MouseEvent) =>
      setHidden(e.clientY > HEADER_TRIGGER_DISTANCE + HEADER_HEIGHT);
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, [headerMode]);

  React.useEffect(() => {
    const el = scrollRef.current;
    if (headerMode !== 'auto-scroll' || !el) {
      setHidden(false);
      return;
    }
    let lastY = el.scrollTop;
    let lastRun = 0;
    const onScroll = () => {
      const now = performance.now();
      if (now - lastRun < 300) return; // 300ms 스로틀(vben 동형)
      lastRun = now;
      const y = el.scrollTop;
      // 상단 근처면 항상 보이고, 아래로 내려가면 숨기고 위로 올리면 보인다.
      if (y < HEADER_HEIGHT) setHidden(false);
      else if (y > lastY) setHidden(true);
      else if (y < lastY) setHidden(false);
      lastY = y;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [headerMode, scrollRef]);

  // 모드가 fixed/static 으로 바뀌면 숨김을 푼다.
  React.useEffect(() => {
    if (headerMode === 'fixed' || headerMode === 'static') setHidden(false);
  }, [headerMode]);

  return hidden;
}

/**
 * 셸 사이드바 — 폭·접기·hover 펼침·드래그·고정(pin) 버튼을 들고 메뉴를 감싸는 좌측 컬럼.
 * 일반 모드는 한 컬럼(SidebarNav), sidebar-mixed-nav 는 두 컬럼(아이콘 1단 + 자식 2단)을 그린다.
 * 고정 뷰포트라 fixed 오버레이 + 자리차지 스페이서로 hover 시 콘텐츠를 밀지 않고 떠서 펼친다(vben 동형).
 */
function ShellSidebar({
  navTree,
  mode,
  isMobile,
  logo,
}: {
  navTree: NavEntry[];
  mode: LayoutMode;
  isMobile: boolean;
  // 사이드바형 모드(sidebar-nav·sidebar-mixed-nav)에서 사이드바 상단에 놓을 브랜드 마크.
  logo: React.ReactNode;
}) {
  const { preferences, setLayout } = useLayout();
  const { startDrag } = useSidebarDrag();
  const asideRef = React.useRef<HTMLElement>(null);
  const dragBarRef = React.useRef<HTMLDivElement>(null);
  const [hovering, setHovering] = React.useState(false);

  const pathname = usePathname();
  // sidebar-mixed-nav = 2컬럼(아이콘 1단 + 클릭한 상위의 자식 2단).
  const isMixedCol = mode === 'sidebar-mixed-nav';
  // header-mixed-nav = 단일 컬럼이되 현재 라우트가 속한 상위 그룹의 자식만 보인다(상위 메뉴는 헤더에).
  const isHeaderMixed = mode === 'header-mixed-nav';
  // 사이드바 상단에 로고를 두는 모드 — 헤더형(mixed/header/header-mixed)은 헤더가 로고를 그린다.
  const showLogo = mode === 'sidebar-nav' || isMixedCol;
  const pinned = preferences.sidebarExpandOnHover;
  const collapsed = preferences.sidebarCollapsed;
  const fullWidth = preferences.sidebarWidth;

  // 일반 모드 폭 상태 — pin off 면 쉴 때 접힘·hover 시 떠서 펼침(콘텐츠 안 밀림).
  const restCollapsed = pinned ? collapsed : !hovering;
  const floating = !pinned && hovering;
  const oneColWidth = restCollapsed ? SIDEBAR_COLLAPSE_WIDTH : fullWidth;
  // 믹스드 2컬럼은 1단(80)+2단(자식) 고정 노출. 그 외는 한 컬럼.
  const asideWidth = isMixedCol ? SIDEBAR_MIXED_WIDTH + fullWidth : oneColWidth;
  const spacerWidth = isMobile ? 0 : floating ? SIDEBAR_COLLAPSE_WIDTH : asideWidth;
  // 모바일은 드로어 — 접힘이면 화면 밖으로 밀어 둔다.
  const drawerHidden = isMobile && collapsed;

  // 믹스드 2단에 펼칠 상위 그룹 — 클릭으로 바꾸고, 첫 그룹을 초기값으로.
  const firstGroup = navTree.find((e) => e.kind === 'group');
  const [activeTopTitle, setActiveTopTitle] = React.useState<string | undefined>(firstGroup?.title);
  const clickedTop = navTree.find((e) => e.kind === 'group' && e.title === activeTopTitle);
  const mixedChildren = clickedTop && clickedTop.kind === 'group' ? clickedTop.children : [];
  // header-mixed-nav 단일 컬럼이 그릴 자식 — 현재 라우트가 속한 상위 그룹의 자식.
  const routeTop = navTree.find((e) => e.kind === 'group' && entryContainsActive(pathname, e));
  const singleColItems = isHeaderMixed
    ? routeTop && routeTop.kind === 'group'
      ? routeTop.children
      : navTree
    : navTree;

  function handleDragStart(e: React.MouseEvent) {
    startDrag(
      e,
      { min: SIDEBAR_DRAG_MIN, max: SIDEBAR_DRAG_MAX },
      { target: asideRef.current, dragBar: dragBarRef.current },
      (newWidth) => {
        // 접힘 폭 이하로 끌면 접고, 아니면 새 폭을 저장한다.
        if (newWidth <= SIDEBAR_COLLAPSE_WIDTH) setLayout({ sidebarCollapsed: true });
        else setLayout({ sidebarWidth: newWidth, sidebarCollapsed: false });
      },
    );
  }

  return (
    <>
      {/* 자리차지 스페이서 — 콘텐츠를 사이드바 폭만큼 민다(fixed aside 는 떠 있음). */}
      <div className="h-full shrink-0 transition-all duration-(--duration-fast)" style={{ width: spacerWidth }} />
      <aside
        ref={asideRef}
        onMouseEnter={(e) => {
          if (pinned || isMixedCol || isMobile || e.nativeEvent.offsetX < 10) return;
          setHovering(true);
        }}
        onMouseLeave={() => !pinned && setHovering(false)}
        className={cn(
          'fixed left-0 top-0 flex h-full flex-col bg-sidebar transition-all duration-(--duration-fast)',
          drawerHidden && '-translate-x-full',
        )}
        style={{ width: asideWidth, zIndex: Z_INDEX_BASE + (isMobile ? 1 : 0) }}
      >
        {/* 브랜드 마크 — 사이드바형 모드 상단(헤더 높이에 맞춤). 헤더형 모드는 로고를 헤더가 그린다. */}
        {showLogo && (
          <div
            className="flex shrink-0 items-center overflow-hidden border-b border-sidebar-border px-4"
            style={{ height: HEADER_HEIGHT }}
          >
            {logo}
          </div>
        )}
        <div className="relative flex min-h-0 flex-1">
        {isMixedCol ? (
          <>
            {/* 1단 아이콘 컬럼(상위) */}
            <div
              className="h-full shrink-0 overflow-y-auto border-r border-sidebar-border bg-sidebar-deep"
              style={{ width: SIDEBAR_MIXED_WIDTH }}
            >
              <MixedIconColumn
                items={navTree}
                activeTitle={activeTopTitle}
                onSelect={(entry) => entry.kind === 'group' && setActiveTopTitle(entry.title)}
              />
            </div>
            {/* 2단 자식 패널 — 클릭한 상위의 자식 */}
            <div className="h-full flex-1 overflow-hidden border-r border-sidebar-border bg-sidebar">
              <SidebarNav items={mixedChildren} brandName="" showBrand={false} />
            </div>
          </>
        ) : (
          <div className="relative h-full w-full border-r border-sidebar-border bg-sidebar">
            <SidebarNav items={singleColItems} brandName="" collapsed={restCollapsed} showBrand={false} />
            {/* 고정(pin) 버튼 — hover 펼침을 켜고 끈다(펼쳐진 일반 모드에서만). */}
            {!restCollapsed && !isMobile && (
              <button
                type="button"
                onClick={() => setLayout({ sidebarExpandOnHover: !pinned })}
                title={pinned ? messages.nav.unpin : messages.nav.pin}
                aria-label={pinned ? messages.nav.unpin : messages.nav.pin}
                className="absolute bottom-2 right-3 z-10 flex items-center justify-center rounded-sm bg-accent p-1 text-foreground/60 transition-all duration-(--duration-base) hover:bg-accent-hover hover:text-foreground"
              >
                {pinned ? <Pin className="size-3.5" /> : <PinOff className="size-3.5" />}
              </button>
            )}
            {/* 접기/펼치기 버튼 — 좌하단(vben 동형). */}
            {!isMobile && (
              <button
                type="button"
                onClick={() => setLayout({ sidebarCollapsed: !collapsed })}
                title={collapsed ? messages.nav.expand : messages.nav.collapse}
                aria-label={collapsed ? messages.nav.expand : messages.nav.collapse}
                className="absolute bottom-2 left-3 z-10 flex items-center justify-center rounded-sm bg-accent p-1 text-foreground/60 transition-colors hover:bg-accent-hover hover:text-foreground"
              >
                {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
              </button>
            )}
          </div>
        )}
        </div>
        {/* 드래그 리사이즈 바 — 우측 경계. 일반 모드(비믹스드 2컬럼·비모바일)만. */}
        {!isMixedCol && !isMobile && (
          <div
            ref={dragBarRef}
            onMouseDown={handleDragStart}
            className="absolute inset-y-0 -right-px z-[1000] w-0.5 cursor-col-resize transition-colors hover:bg-primary"
          />
        )}
      </aside>
    </>
  );
}

/**
 * 셸 헤더 — 토글/로고/브레드크럼/헤더 메뉴(헤더형 모드)/위젯을 한 줄에 둔다. 자동 숨김 시 위로 말려 올라간다.
 */
function ShellHeader({
  mode,
  isMobile,
  hidden,
  logo,
  breadcrumb,
  navTree,
  actions,
}: {
  mode: LayoutMode;
  isMobile: boolean;
  hidden: boolean;
  logo: React.ReactNode;
  breadcrumb: React.ReactNode;
  navTree: NavEntry[];
  actions: React.ReactNode;
}) {
  const { preferences, setLayout } = useLayout();
  const isHeaderNav = mode === 'header-nav';
  const isHeaderMixedNav = mode === 'header-mixed-nav';
  // 헤더 토글 버튼 — 모바일(드로어 열기) 또는 사이드바형 모드(믹스드 1단은 항상 보이므로 제외).
  const showToggle = isMobile || (!isHeaderNav && mode !== 'sidebar-mixed-nav');
  const showCenterMenu = isHeaderNav || isHeaderMixedNav;

  return (
    <header
      data-header-hidden={hidden}
      className="flex shrink-0 items-center gap-3 overflow-hidden border-b border-border bg-header/80 backdrop-blur-xl backdrop-saturate-150 px-3 transition-[margin-top] duration-200"
      style={{ height: HEADER_HEIGHT, marginTop: hidden ? -HEADER_HEIGHT : 0 }}
    >
      {showToggle && (
        <button
          type="button"
          onClick={() => setLayout({ sidebarCollapsed: !preferences.sidebarCollapsed })}
          aria-label={messages.nav.toggle}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-foreground/70 transition-colors hover:bg-accent hover:text-foreground focus-ring"
        >
          <Menu className="h-5 w-5" />
        </button>
      )}
      {logo && <div className="shrink-0">{logo}</div>}
      {breadcrumb && <div className="min-w-0 flex-1">{breadcrumb}</div>}
      {/* 헤더형 모드의 가로 메뉴 — header-nav 는 전체, header-mixed-nav 는 상위만(자식은 사이드바). */}
      {showCenterMenu && (
        <div className="min-w-0 flex-1">
          <HeaderMenu items={navTree} topLevelOnly={isHeaderMixedNav} />
        </div>
      )}
      {/* 가운데를 비우는 모드는 spacer 로 위젯을 우측에 민다. */}
      {!breadcrumb && !showCenterMenu && <div className="flex-1" />}
      <div className="flex shrink-0 items-center gap-2">{actions}</div>
    </header>
  );
}

/**
 * 셸 콘텐츠 — 본문. wide(전폭) 또는 compact(중앙 고정폭).
 * 콘텐츠 래퍼는 main 의 가용 높이로 고정된다(h-full) — 그리드 화면은 콘텐츠가 이 높이를 정확히 채우고
 * 그리드가 자기 영역 안에서만 스크롤하므로 본문(main) 외부 스크롤이 생기지 않는다(sticky 헤더 보존).
 * main 자체는 overflow-auto 라 그리드가 아닌 긴 콘텐츠만 본문 스크롤되고, 헤더 auto-scroll 의 스크롤 소스가 된다.
 * 라우트가 바뀌면 본문이 페이드+왼쪽에서 미끄러져 들어온다(vben fade-slide 페이지 전환 동형·0.3s) —
 * 경로를 key 로 둬 화면이 바뀔 때마다 enter 애니가 한 번 재생된다.
 */
function ShellContent({
  contentCompact,
  scrollRef,
  children,
}: {
  contentCompact: 'wide' | 'compact';
  scrollRef: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  const compact = contentCompact === 'compact';
  const pathname = usePathname();
  return (
    <main ref={scrollRef} className="min-h-0 flex-1 overflow-auto bg-background-deep">
      <div
        key={pathname}
        className={cn(
          'flex h-full flex-col p-6 ease-soft duration-(--duration-base) animate-in fade-in-0 slide-in-from-left-8',
          compact && 'mx-auto',
        )}
        style={compact ? { width: CONTENT_COMPACT_WIDTH, maxWidth: '100%' } : undefined}
      >
        {children}
      </div>
    </main>
  );
}
