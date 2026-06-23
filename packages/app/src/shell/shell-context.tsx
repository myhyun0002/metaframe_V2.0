import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { AuthPrincipal } from '../lib/api/meta-types';
import type { ShellConfig } from '../lib/config/config';
import type { MetaClient } from '../lib/api/client';
import type { AuthClient } from '../lib/auth/auth';
import type { SurfaceResolver } from '../lib/surface/surface';
import type { ScreenRegistry } from '../screens/registry';
import { toAppNav, toAppRoutes, toAppTabs } from '../nav/menu-nav';
import type { AppNavEntry, AppRoute, AppTabs } from '../nav/menu-nav';

/**
 * 셸 상태 컨텍스트 — 메뉴 메타·표면·인증을 한 번 로드해 셸 전체에 공급한다.
 *
 * 무엇: 부팅 시 인증 확인(me) → 표면별 메뉴 트리 로드 → 네비/라우트로 변환한 상태를 들고 있는 컨텍스트.
 * 역할: 드로어·라우터·화면 호스트가 같은 상태를 보게 단일 출처로 둔다(메뉴 출처가 표면별로 달라도 한 곳).
 * 운영: 표면을 바꾸면(setSurface) 메뉴를 다시 받아 네비가 즉시 달라진다(데모의 표면 전환 시연). 미인증이면
 *       principal=null 로 두고 라우팅이 로그인으로 보낸다.
 */
export interface ShellState {
  config: ShellConfig;
  registry: ScreenRegistry;
  // 메뉴 로드 상태 — 3상태(로딩·로드됨·실패)를 라우터/드로어가 함께 본다.
  status: 'loading' | 'ready' | 'error';
  nav: AppNavEntry[];
  routes: AppRoute[];
  // 하단 탭바 분배(내비 슬롯 + 더보기 overflow) — AppTabBar·MoreScreen 이 본다.
  tabs: AppTabs;
  surface: string | undefined;
  principal: AuthPrincipal | null;
  // 인증 확인이 끝났는지 — 끝나기 전엔 라우팅이 깜빡임 없이 대기한다.
  authResolved: boolean;
  setSurface(surface: string | undefined): void;
  // 로그인 성공/세션 변동 후 메뉴·인증을 다시 로드한다.
  refresh(): void;
  login(loginId: string, password: string): Promise<void>;
  logout(): Promise<void>;
  auth: AuthClient;
  meta: MetaClient;
}

const ShellContext = createContext<ShellState | null>(null);

/** 셸 상태 훅 — 셸 내부 컴포넌트에서만 호출(프로바이더 밖이면 에러). */
export function useShell(): ShellState {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error('useShell 은 ShellProvider 안에서만 쓸 수 있어요.');
  return ctx;
}

/** ShellProvider props — 포트 구현(메타·인증·표면)과 화면 레지스트리를 주입받는다(§8.2 확장 지점). */
export interface ShellProviderProps {
  config: ShellConfig;
  meta: MetaClient;
  auth: AuthClient;
  surfaceResolver: SurfaceResolver;
  registry: ScreenRegistry;
  children: ReactNode;
}

export function ShellProvider(props: ShellProviderProps) {
  const { config, meta, auth, surfaceResolver, registry } = props;
  const [surface, setSurfaceState] = useState<string | undefined>(surfaceResolver.current());
  const [status, setStatus] = useState<ShellState['status']>('loading');
  const [tree, setTree] = useState<{ nav: AppNavEntry[]; routes: AppRoute[]; tabs: AppTabs }>({
    nav: [],
    routes: [],
    tabs: { navTabs: [], overflow: [] },
  });
  const [principal, setPrincipal] = useState<AuthPrincipal | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  // refresh 토큰 — 값이 바뀌면 로드 effect 가 다시 돈다(로그인 후 등).
  const [reloadKey, setReloadKey] = useState(0);

  // 인증 확인 — 부팅·refresh 마다 현재 세션을 확인한다(미인증이면 null → 라우팅이 로그인으로).
  useEffect(() => {
    let alive = true;
    auth
      .me()
      .then((p) => alive && setPrincipal(p))
      .finally(() => alive && setAuthResolved(true));
    return () => {
      alive = false;
    };
  }, [auth, reloadKey]);

  // 표면별 메뉴 로드 — 표면·refresh 가 바뀌면 다시 받아 네비/라우트로 변환한다.
  useEffect(() => {
    let alive = true;
    setStatus('loading');
    meta
      .getMenuTree(surface)
      .then((menuTree) => {
        if (!alive) return;
        setTree({
          nav: toAppNav(menuTree),
          routes: toAppRoutes(menuTree),
          tabs: toAppTabs(menuTree, config.maxNavTabs),
        });
        setStatus('ready');
      })
      .catch(() => alive && setStatus('error'));
    return () => {
      alive = false;
    };
  }, [meta, surface, reloadKey, config.maxNavTabs]);

  const setSurface = useCallback(
    (next: string | undefined) => {
      surfaceResolver.set(next);
      setSurfaceState(next);
    },
    [surfaceResolver],
  );

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  const login = useCallback(
    async (loginId: string, password: string) => {
      const p = await auth.login(loginId, password);
      setPrincipal(p);
      refresh(); // 로그인 후 메뉴를 다시 받는다(권한·표면 반영).
    },
    [auth, refresh],
  );

  const logout = useCallback(async () => {
    await auth.logout();
    setPrincipal(null);
    refresh();
  }, [auth, refresh]);

  const value = useMemo<ShellState>(
    () => ({
      config,
      registry,
      status,
      nav: tree.nav,
      routes: tree.routes,
      tabs: tree.tabs,
      surface,
      principal,
      authResolved,
      setSurface,
      refresh,
      login,
      logout,
      auth,
      meta,
    }),
    [config, registry, status, tree, surface, principal, authResolved, setSurface, refresh, login, logout, auth, meta],
  );

  return <ShellContext.Provider value={value}>{props.children}</ShellContext.Provider>;
}
