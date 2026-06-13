'use client';

import * as React from 'react';
import {
  DEFAULT_THEME_PREFERENCES,
  normalizeThemePreferences,
  THEME_STORAGE_KEY,
} from './preferences';
import type { ThemePreferences } from './preferences';
import { applyTheme } from './apply-theme';

/**
 * 테마 Provider — 프리퍼런스 상태를 들고 CSS 변수 주입·영속·OS 추종을 잇는 클라이언트 컨텍스트.
 *
 * 역할: 테마 엔진의 런타임 허브(§3.5 단일 출처). localStorage 에서 저장값을 읽어 초기화하고, 값이 바뀌면
 * ① 문서 루트에 즉시 적용(applyTheme·리렌더 0) ② 150ms 디바운스로 localStorage 에 저장 ③ mode='auto' 면
 * OS 다크 변경(matchMedia)을 듣고 재적용한다. 화면은 useTheme() 로 현재 값을 읽고 setTheme(부분)으로 바꾼다.
 * 운영: 셸 레이아웃 상단에 한 번 마운트한다. Provider 없이도 정적 토큰으로 화면은 살아 있다(opt-in·§8.4).
 * RSC 경계: 'use client' 전용 — 서버 전용 모듈(next/headers 기반)을 값으로 import 하지 않는다.
 */

interface ThemeContextValue {
  preferences: ThemePreferences;
  /** 일부 필드만 갱신한다(나머지는 유지). */
  setTheme: (patch: Partial<ThemePreferences>) => void;
  /** 기본값으로 되돌린다. */
  resetTheme: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme 는 ThemeProvider 안에서만 쓸 수 있다');
  }
  return ctx;
}

/** localStorage 에서 저장된 프리퍼런스를 읽어 정규화한다(없거나 깨졌으면 기본값). */
function readStoredPreferences(storageKey: string, fallback: ThemePreferences): ThemePreferences {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return fallback;
    return normalizeThemePreferences({ ...fallback, ...JSON.parse(raw) });
  } catch {
    return fallback;
  }
}

export function ThemeProvider({
  children,
  defaultPreferences = DEFAULT_THEME_PREFERENCES,
  storageKey = THEME_STORAGE_KEY,
}: {
  children: React.ReactNode;
  /** 소비측 기본값 재정의(§8.4) — 저장값이 없을 때의 출발점. */
  defaultPreferences?: ThemePreferences;
  /** localStorage 저장 키 재정의(멀티 앱 격리용). */
  storageKey?: string;
}) {
  // SSR·첫 렌더는 기본값(서버 마크업과 일치) → 마운트 직후 저장값으로 보정한다(hydration mismatch 0).
  const [preferences, setPreferences] = React.useState<ThemePreferences>(defaultPreferences);
  const persistTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // 마운트 시 저장값으로 초기화하고 즉시 적용한다(useLayoutEffect = paint 전).
  React.useLayoutEffect(() => {
    const stored = readStoredPreferences(storageKey, defaultPreferences);
    setPreferences(stored);
    applyTheme(stored);
    // 의존성은 마운트 1회 — storageKey·defaultPreferences 는 고정 가정.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 값이 바뀌면 CSS 변수를 다시 주입하고 150ms 디바운스로 저장한다.
  React.useEffect(() => {
    applyTheme(preferences);
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(preferences));
      } catch {
        // 저장 실패(프라이빗 모드 등)는 무시 — 메모리 상태는 그대로 유효하다.
      }
    }, 150);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, [preferences, storageKey]);

  // mode='auto' 일 때만 OS 다크 변경을 듣고 재적용한다.
  React.useEffect(() => {
    if (preferences.mode !== 'auto' || typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme(preferences);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [preferences]);

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      preferences,
      setTheme: (patch) => setPreferences((prev) => normalizeThemePreferences({ ...prev, ...patch })),
      resetTheme: () => setPreferences(defaultPreferences),
    }),
    [preferences, defaultPreferences],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
