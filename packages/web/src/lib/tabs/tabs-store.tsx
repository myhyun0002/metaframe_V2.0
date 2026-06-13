'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { NavItem } from '@metaframe/web/lib/nav';
import {
  addOrUpdateTab,
  closeAll as closeAllTabs,
  closeLeft as closeLeftTabs,
  closeOther as closeOtherTabs,
  closeRight as closeRightTabs,
  moveTab,
  neighborKeyAfterClose,
  orderedTabs,
  removeTab,
  togglePin as togglePinTab,
} from './tabs-model';
import type { TabItem } from './tabs-model';

/**
 * 탭 스토어 — 열어 둔 화면 탭 목록과 그 동작을 들고 라우트 전환을 추적하는 클라이언트 컨텍스트.
 *
 * 역할: 탭바의 런타임 허브. 현재 경로가 바뀔 때마다 그 화면을 탭으로 추가/갱신하고(메뉴에서 라벨·아이콘
 * 해석), sessionStorage 에 영속한다(탭 = 세션 동안만·새 탭 열면 초기화). 탭 닫기/고정/정렬/새로고침을
 * 제공한다. keep-alive 는 상태 외부화 전략(ADR 0077 보강): 탭 클릭 = 마지막 방문 전체 경로(fullPath·
 * 필터·정렬·페이지 포함)로 router.push → 그리드 스크롤(모듈 Map·0067)·URL 쿼리에서 상태가 복원된다.
 * 새로고침은 화면 컴포넌트 key 를 바꿔 강제 재마운트(refreshToken)로 구현한다.
 * 운영: 셸(AppShell)이 navItems·affixPaths 를 주입해 한 번 마운트한다.
 */

interface TabsContextValue {
  tabs: TabItem[];
  /** 화면에 그릴 정렬 순서(고정 앞·일반 뒤). */
  ordered: TabItem[];
  /** 현재 활성 탭 key(=현재 경로). */
  activeKey: string;
  /** 현재 활성 화면의 강제 재마운트 key — refresh 시 증가한다. */
  refreshKey: number;
  openTab: (key: string) => void;
  closeTab: (key: string) => void;
  closeLeft: (key: string) => void;
  closeRight: (key: string) => void;
  closeOther: (key: string) => void;
  closeAll: () => void;
  togglePin: (key: string) => void;
  sortTabs: (oldIndex: number, newIndex: number) => void;
  refresh: (key: string) => void;
}

const TabsContext = React.createContext<TabsContextValue | null>(null);

export function useTabs(): TabsContextValue {
  const ctx = React.useContext(TabsContext);
  if (!ctx) throw new Error('useTabs 는 TabsProvider 안에서만 쓸 수 있다');
  return ctx;
}

const STORAGE_KEY = 'metaframe-tabs';

/** 경로에 해당하는 메뉴 항목을 찾아 라벨·아이콘을 해석한다(정확 일치 우선, 없으면 가장 긴 접두 일치). */
function lookupTab(navItems: NavItem[], path: string): { title: string; icon: string } {
  const exact = navItems.find((n) => n.href === path);
  if (exact) return { title: exact.title, icon: exact.icon };
  const prefix = navItems
    .filter((n) => path.startsWith(`${n.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (prefix) return { title: prefix.title, icon: prefix.icon };
  // 메뉴에 없는 화면 — 마지막 경로 조각을 라벨로(침묵 금지).
  const seg = path.split('/').filter(Boolean).pop() ?? 'home';
  return { title: seg, icon: 'default' };
}

export function TabsProvider({
  children,
  navItems,
  affixPaths = [],
}: {
  children: React.ReactNode;
  // 탭 라벨·아이콘 해석에 쓰는 평면 화면 목록(DB 메뉴).
  navItems: NavItem[];
  // 항상 열려 있는 고정 탭 경로(닫기 불가·앞) — 보통 홈(/dashboard).
  affixPaths?: string[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [tabs, setTabs] = React.useState<TabItem[]>([]);
  const [refreshKey, setRefreshKey] = React.useState(0);

  // 마운트 시 sessionStorage 복원 + 고정 탭 보강.
  React.useEffect(() => {
    let restored: TabItem[] = [];
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) restored = JSON.parse(raw) as TabItem[];
    } catch {
      restored = [];
    }
    // 고정 경로가 탭에 없으면 추가한다(홈 탭 상시 보장).
    affixPaths.forEach((path, i) => {
      if (!restored.some((t) => t.key === path)) {
        const { title, icon } = lookupTab(navItems, path);
        restored.push({ key: path, path, fullPath: path, title, icon, affixTab: true, affixOrder: i });
      }
    });
    setTabs(restored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 경로가 바뀌면 그 화면을 탭으로 추가/갱신한다. 전체 경로(query 포함)는 클라에서 window 로 읽어
  // useSearchParams 의 정적 프리렌더 Suspense 제약을 피한다(필터는 도착 시점 기준으로 탭에 기억된다).
  React.useEffect(() => {
    if (!pathname) return;
    const fullPath =
      typeof window !== 'undefined' ? window.location.pathname + window.location.search : pathname;
    const { title, icon } = lookupTab(navItems, pathname);
    setTabs((prev) =>
      addOrUpdateTab(prev, { path: pathname, fullPath, title, icon, affixTab: affixPaths.includes(pathname) }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // tabs 가 바뀌면 sessionStorage 에 저장한다.
  React.useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
    } catch {
      // 저장 실패는 무시 — 메모리 상태는 유효하다.
    }
  }, [tabs]);

  const activeKey = pathname ?? '';

  // 활성 탭을 닫으면 이웃 탭으로 이동한다(닫기 전에 이웃을 계산).
  const closeAndNavigate = React.useCallback(
    (key: string, next: (tabs: TabItem[]) => TabItem[]) => {
      setTabs((prev) => {
        const remaining = next(prev);
        // 현재 보고 있는 탭이 닫혔으면 이웃으로 이동한다.
        if (!remaining.some((t) => t.key === activeKey)) {
          const neighbor = neighborKeyAfterClose(prev, activeKey);
          const target = remaining.find((t) => t.key === neighbor) ?? orderedTabs(remaining)[0];
          if (target) router.push(target.fullPath);
        }
        return remaining;
      });
    },
    [activeKey, router],
  );

  const value = React.useMemo<TabsContextValue>(
    () => ({
      tabs,
      ordered: orderedTabs(tabs),
      activeKey,
      refreshKey,
      openTab: (key) => {
        const tab = tabs.find((t) => t.key === key);
        if (tab) router.push(tab.fullPath);
      },
      closeTab: (key) => closeAndNavigate(key, (t) => removeTab(t, key)),
      closeLeft: (key) => setTabs((t) => closeLeftTabs(t, key)),
      closeRight: (key) => setTabs((t) => closeRightTabs(t, key)),
      closeOther: (key) => closeAndNavigate(key, (t) => closeOtherTabs(t, key)),
      closeAll: () => closeAndNavigate('', (t) => closeAllTabs(t)),
      togglePin: (key) => setTabs((t) => togglePinTab(t, key)),
      sortTabs: (oldIndex, newIndex) => setTabs((t) => moveTab(t, oldIndex, newIndex)),
      refresh: (key) => {
        // 현재 탭만 새로고침 — 화면 컴포넌트 key 를 바꿔 재마운트(재요청)한다.
        if (key === activeKey) setRefreshKey((n) => n + 1);
        else router.push(tabs.find((t) => t.key === key)?.fullPath ?? key);
      },
    }),
    [tabs, activeKey, refreshKey, router, closeAndNavigate],
  );

  return <TabsContext.Provider value={value}>{children}</TabsContext.Provider>;
}
