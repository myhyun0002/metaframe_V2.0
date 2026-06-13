import type { BuiltinThemeType } from './presets';

/**
 * 테마 프리퍼런스 — 사용자가 고른 외관 설정 한 벌과 그 정규화·해석 규칙.
 *
 * 역할: 테마 엔진의 단일 출처(§3.5·§7.1). 프리셋·포인트 컬러·라이트/다크 모드·둥근 정도·폰트 크기를
 * 한 객체로 들고, localStorage 와 React 컨텍스트가 이걸 주고받는다. 여기 함수는 전부 순수 —
 * 저장값 정규화(깨진 값 방어)와 "지금 적용할 포인트 컬러" 해석만 한다(DOM·스토리지 접근 없음).
 * 운영: 화면은 이 값을 직접 읽지 않고 엔진이 CSS 변수로 주입하므로, 값이 바뀌면 전 화면이 한 번에 바뀐다.
 */

export type ThemeMode = 'light' | 'dark' | 'auto';

export interface ThemePreferences {
  /** 선택한 프리셋 식별자. 'custom' 이면 colorPrimary 를 직접 쓴다. */
  builtinType: BuiltinThemeType;
  /** 커스텀 포인트 컬러(HSL 채널). builtinType==='custom' 일 때 적용. */
  colorPrimary: string;
  /** 라이트/다크/자동(OS 추종). */
  mode: ThemeMode;
  /** 둥근 정도(rem) — `--radius` 로 주입. */
  radius: number;
  /** 기본 폰트 크기(px) — `--font-size-base` 로 주입(rem 단위가 비례 확대). */
  fontSize: number;
}

/** localStorage 키 — 테마 프리퍼런스 한 벌의 단일 저장 위치. */
export const THEME_STORAGE_KEY = 'metaframe-theme';

/** 설정 드로어의 둥근 정도 선택지(rem). */
export const RADIUS_OPTIONS = [0, 0.25, 0.5, 0.75, 1] as const;

/** 폰트 크기 허용 범위(px) — 드로어 슬라이더·정규화 클램프 공용. */
export const FONT_SIZE_MIN = 15;
export const FONT_SIZE_MAX = 22;

/**
 * 기본 프리퍼런스 — 프레임워크 기본값(§8.4). 적용 결과가 현재 정적 토큰(라이트·블루 포인트)과 같아
 * Provider 를 달아도 기본 상태에선 화면이 그대로다. 소비측은 props 로 재정의한다.
 */
export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
  builtinType: 'default',
  colorPrimary: '212 100% 45%',
  mode: 'light',
  radius: 0.5,
  fontSize: 16,
};

const THEME_MODES: ReadonlySet<string> = new Set(['light', 'dark', 'auto']);

/** 숫자를 [min,max] 로 가두고, 누락(null·undefined·빈 문자열)·비숫자면 fallback 으로 떨어뜨린다. */
function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/**
 * 저장/주입된 임의 값을 안전한 ThemePreferences 로 정규화한다 — 누락·깨진 필드는 기본값으로.
 * localStorage 가 구버전·손상 값을 들고 있어도 엔진이 죽지 않게 하는 방어 지점.
 */
export function normalizeThemePreferences(raw: unknown): ThemePreferences {
  const input = (raw ?? {}) as Partial<ThemePreferences>;
  const mode: ThemeMode = THEME_MODES.has(input.mode as string)
    ? (input.mode as ThemeMode)
    : DEFAULT_THEME_PREFERENCES.mode;
  return {
    builtinType: (input.builtinType as BuiltinThemeType) || DEFAULT_THEME_PREFERENCES.builtinType,
    colorPrimary:
      typeof input.colorPrimary === 'string' && input.colorPrimary.trim()
        ? input.colorPrimary
        : DEFAULT_THEME_PREFERENCES.colorPrimary,
    mode,
    radius: clampNumber(input.radius, 0, 1, DEFAULT_THEME_PREFERENCES.radius),
    fontSize: clampNumber(
      input.fontSize,
      FONT_SIZE_MIN,
      FONT_SIZE_MAX,
      DEFAULT_THEME_PREFERENCES.fontSize,
    ),
  };
}
