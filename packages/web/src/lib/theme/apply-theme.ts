import { deriveScale } from './colors';
import type { ThemeMode, ThemePreferences } from './preferences';
import { resolvePrimaryColor } from './presets';

/**
 * 테마 → CSS 변수 주입 — 프리퍼런스를 받아 문서 루트의 CSS 변수·다크 클래스를 갱신한다.
 *
 * 역할: 테마 엔진의 출력단. 포인트 컬러를 11단계로 파생해 화면이 실제로 쓰는 토큰(`--primary`·
 * `--primary-hover`·`--ring`)과 둥근 정도·폰트 크기를 `documentElement.style` 에 직접 박는다 —
 * React 리렌더 0(CSS 변수만 바뀜). 다크 여부는 `.dark` 클래스 토글로, 프리셋은 `data-theme` 속성으로 표시한다.
 * 변수 계산(computeThemeVars)은 순수 함수라 DOM 없이 단위 테스트로 매핑을 고정한다(설정→토큰 死메타0 증거).
 * 운영: Provider 가 프리퍼런스 변경마다 applyTheme 를 호출한다. 정적 토큰(tokens.css)이 폴백이라
 * Provider 가 없어도 화면은 기본 토큰으로 정상 동작한다.
 */

/** 주입 대상 CSS 변수 묶음 — 키는 `--x`, 값은 HSL 채널 또는 단위 문자열. */
export type ThemeCssVars = Record<string, string>;

/**
 * 프리퍼런스와 다크 여부에서 주입할 CSS 변수를 계산한다(순수).
 * 포인트 컬러를 파생해 500=주 색·600=hover(더 진하게)·500=포커스 링으로 매핑하고,
 * 둥근 정도(rem)·폰트 크기(px)를 단위와 함께 만든다. 주입하는 변수는 전부 화면이 실제 소비하는 토큰뿐이다.
 */
export function computeThemeVars(prefs: ThemePreferences, isDark: boolean): ThemeCssVars {
  const primary = resolvePrimaryColor(prefs, isDark);
  const scale = deriveScale(primary);
  return {
    '--primary': scale['500'],
    '--primary-hover': scale['600'],
    '--ring': scale['500'],
    '--radius': `${prefs.radius}rem`,
    '--font-size-base': `${prefs.fontSize}px`,
  };
}

/** 모드와 OS 설정에서 지금 다크인지 판정한다. auto = `prefers-color-scheme` 추종. */
export function resolveIsDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'auto') {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    );
  }
  return false;
}

/**
 * 프리퍼런스를 문서 루트에 적용한다 — 다크 클래스 토글·data-theme 표시·CSS 변수 주입.
 * 브라우저에서만 동작(SSR 에선 no-op). root 기본값은 `document.documentElement`.
 */
export function applyTheme(
  prefs: ThemePreferences,
  root: HTMLElement | undefined = typeof document === 'undefined'
    ? undefined
    : document.documentElement,
): void {
  if (!root) return;
  const isDark = resolveIsDark(prefs.mode);
  // 다크 클래스 — tokens.css 의 .dark 블록이 배경·전경 등 의미 토큰을 한 번에 덮는다.
  root.classList.toggle('dark', isDark);
  // 어떤 프리셋이 활성인지 표시(프리셋별 override 선택자·디버깅용).
  root.dataset.theme = prefs.builtinType;
  const vars = computeThemeVars(prefs, isDark);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}
