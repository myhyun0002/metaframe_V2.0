import type { ThemePreferences } from './preferences';

/**
 * 빌트인 테마 프리셋 테이블 — 포인트 컬러 14종 + 커스텀 + 현재 적용색 해석.
 *
 * 역할: 테마 엔진이 고를 수 있는 포인트 컬러 목록을 데이터로 정의하고, 라이트/다크에서 어떤 색을 쓸지
 * 해석한다. 분기(switch)가 아니라 테이블이라 새 프리셋 = 행 추가다(코드 수정 없이 늘어남). 색은 토큰 단일
 * 출처와 같은 HSL 채널 포맷(`H S% L%`)으로 들고, 일부 프리셋은 라이트/다크에서 포인트 컬러가 달라
 * (중립 계열) primaryColor·darkPrimaryColor 를 따로 둔다. ThemePreferences 는 타입 전용 import(런타임 0)라
 * 이 모듈은 형제를 값으로 끌어오지 않는다(순수·단위 테스트 용이).
 * 운영: 설정 드로어의 프리셋 그리드가 이 테이블을 그대로 렌더하고, 선택 시 type 이 프리퍼런스에 저장된다.
 *
 * 도메인 색 없음(§8.1) — 프리셋 이름은 전부 색 이름(범용)이다.
 */

export type BuiltinThemeType =
  | 'default'
  | 'violet'
  | 'pink'
  | 'yellow'
  | 'sky-blue'
  | 'green'
  | 'zinc'
  | 'deep-green'
  | 'deep-blue'
  | 'orange'
  | 'rose'
  | 'neutral'
  | 'slate'
  | 'gray'
  | 'custom';

export interface BuiltinThemePreset {
  /** 프리셋 식별자 — 프리퍼런스 builtinType·`data-theme` 속성 값. */
  type: BuiltinThemeType;
  /** 기본 포인트 컬러(HSL 채널). 라이트/다크 override 가 없으면 양쪽에서 이 색을 쓴다. */
  color: string;
  /** 라이트에서의 포인트 컬러 override(중립 계열 프리셋용). 없으면 color 사용. */
  primaryColor?: string;
  /** 다크에서의 포인트 컬러 override(중립 계열은 다크에서 밝게 뒤집힘). 없으면 primaryColor→color 순. */
  darkPrimaryColor?: string;
}

/** 포인트 컬러 14종 + custom(컬러피커). 값은 vben 실측 HSL 채널 그대로. */
export const BUILTIN_THEME_PRESETS: BuiltinThemePreset[] = [
  { type: 'default', color: '212 100% 45%' },
  { type: 'violet', color: '245 82% 67%' },
  { type: 'pink', color: '347 77% 60%' },
  { type: 'yellow', color: '42 84% 61%' },
  { type: 'sky-blue', color: '231 98% 65%' },
  { type: 'green', color: '161 90% 43%' },
  {
    type: 'zinc',
    color: '240 5% 26%',
    primaryColor: '240 5.9% 10%',
    darkPrimaryColor: '0 0% 98%',
  },
  { type: 'deep-green', color: '181 84% 32%' },
  { type: 'deep-blue', color: '211 91% 39%' },
  { type: 'orange', color: '18 89% 40%' },
  { type: 'rose', color: '0 75% 42%' },
  {
    type: 'neutral',
    color: '0 0% 25%',
    primaryColor: '240 5.9% 10%',
    darkPrimaryColor: '0 0% 98%',
  },
  {
    type: 'slate',
    color: '215 25% 27%',
    primaryColor: '240 5.9% 10%',
    darkPrimaryColor: '0 0% 98%',
  },
  {
    type: 'gray',
    color: '217 19% 27%',
    primaryColor: '240 5.9% 10%',
    darkPrimaryColor: '0 0% 98%',
  },
  { type: 'custom', color: '' },
];

/** 식별자로 프리셋 1건을 찾는다(없으면 undefined). */
export function findPreset(type: BuiltinThemeType): BuiltinThemePreset | undefined {
  return BUILTIN_THEME_PRESETS.find((preset) => preset.type === type);
}

/**
 * 지금 적용할 포인트 컬러(HSL 채널)를 해석한다.
 * - custom: 저장한 colorPrimary 그대로.
 * - 프리셋: 라이트=primaryColor→color, 다크=darkPrimaryColor→primaryColor→color 순(중립 계열의 명암 뒤집힘 수용).
 */
export function resolvePrimaryColor(prefs: ThemePreferences, isDark: boolean): string {
  if (prefs.builtinType === 'custom') {
    return prefs.colorPrimary;
  }
  const preset = findPreset(prefs.builtinType);
  if (!preset) {
    return prefs.colorPrimary;
  }
  const override = isDark ? preset.darkPrimaryColor ?? preset.primaryColor : preset.primaryColor;
  return override ?? preset.color;
}
