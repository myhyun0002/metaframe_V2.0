'use client';

import * as React from 'react';
import {
  DEFAULT_LAYOUT_PREFERENCES,
  LAYOUT_STORAGE_KEY,
  MD_BREAKPOINT,
  normalizeLayoutPreferences,
} from './preferences';
import type { LayoutPreferences } from './preferences';

/**
 * 레이아웃 Provider — 셸 배치 프리퍼런스 상태를 들고 영속·반응형(모바일) 판정을 잇는 클라이언트 컨텍스트.
 *
 * 역할: 앱 셸의 런타임 허브(§3.5 단일 출처). localStorage 에서 저장값을 읽어 초기화하고, 값이 바뀌면
 * 150ms 디바운스로 저장한다. 뷰포트 폭(md 768)으로 모바일 여부를 판정해 함께 내보낸다(셸이 사이드바를
 * 드로어로 바꾸고 드로어가 일부 컨트롤을 가릴 때 쓴다). 화면은 useLayout() 로 현재 값을 읽고
 * setLayout(부분)으로 바꾼다. 테마 Provider 와 같은 패턴이되 CSS 주입은 없다(상태가 셸 props 를 구동).
 * 운영: 셸 레이아웃 바깥에 한 번 마운트한다. Provider 없이도 기본 배치로 셸은 살아 있다(opt-in·§8.4).
 */

interface LayoutContextValue {
  preferences: LayoutPreferences;
  /** 뷰포트가 md(768) 미만이면 true — 사이드바를 드로어로 전환한다. */
  isMobile: boolean;
  /** 일부 필드만 갱신한다(나머지 유지). */
  setLayout: (patch: Partial<LayoutPreferences>) => void;
  /** 기본값으로 되돌린다. */
  resetLayout: () => void;
}

const LayoutContext = React.createContext<LayoutContextValue | null>(null);

export function useLayout(): LayoutContextValue {
  const ctx = React.useContext(LayoutContext);
  if (!ctx) {
    throw new Error('useLayout 는 LayoutProvider 안에서만 쓸 수 있다');
  }
  return ctx;
}

/** localStorage 에서 저장된 프리퍼런스를 읽어 정규화한다(없거나 깨졌으면 기본값). */
function readStored(storageKey: string, fallback: LayoutPreferences): LayoutPreferences {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return fallback;
    return normalizeLayoutPreferences({ ...fallback, ...JSON.parse(raw) });
  } catch {
    return fallback;
  }
}

export function LayoutProvider({
  children,
  defaultPreferences = DEFAULT_LAYOUT_PREFERENCES,
  storageKey = LAYOUT_STORAGE_KEY,
}: {
  children: React.ReactNode;
  /** 소비측 기본값 재정의(§8.4) — 저장값이 없을 때의 출발점. */
  defaultPreferences?: LayoutPreferences;
  /** localStorage 저장 키 재정의(멀티 앱 격리용). */
  storageKey?: string;
}) {
  // SSR·첫 렌더는 기본값(서버 마크업과 일치) → 마운트 직후 저장값으로 보정한다(hydration mismatch 0).
  const [preferences, setPreferences] = React.useState<LayoutPreferences>(defaultPreferences);
  const [isMobile, setIsMobile] = React.useState(false);
  const persistTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // 마운트 시 저장값으로 초기화한다(테마와 달리 CSS 주입 없음 — 셸 props 만 구동).
  React.useEffect(() => {
    setPreferences(readStored(storageKey, defaultPreferences));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 뷰포트 폭(md)으로 모바일 여부를 판정하고 변경을 듣는다.
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia(`(max-width: ${MD_BREAKPOINT - 1}px)`);
    const sync = () => setIsMobile(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // 값이 바뀌면 150ms 디바운스로 저장한다.
  React.useEffect(() => {
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(preferences));
      } catch {
        // 저장 실패(프라이빗 모드 등)는 무시 — 메모리 상태는 유효하다.
      }
    }, 150);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, [preferences, storageKey]);

  const value = React.useMemo<LayoutContextValue>(
    () => ({
      preferences,
      isMobile,
      setLayout: (patch) =>
        setPreferences((prev) => normalizeLayoutPreferences({ ...prev, ...patch })),
      resetLayout: () => setPreferences(defaultPreferences),
    }),
    [preferences, isMobile, defaultPreferences],
  );

  return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>;
}
