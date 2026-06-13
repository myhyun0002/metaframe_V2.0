import { getColors } from 'theme-colors';
import { TinyColor } from '@ctrl/tinycolor';

/**
 * 색 파생 — 한 색(예 포인트 컬러)에서 50~950 11단계 팔레트를 만든다.
 *
 * 역할: 테마 엔진이 프리셋/커스텀 색 하나를 받아 그 색의 명도 단계(50=가장 옅음 … 950=가장 진함)를
 * 뽑아 CSS 변수로 주입하기 위한 순수 변환. theme-colors(`getColors`·1색→팔레트)와
 * @ctrl/tinycolor(색 모델 변환)를 조합한다 — 직접 구현 시 HSL 반올림·팔레트 곡선이 어긋날 위험이 있어
 * 검증된 라이브러리를 쓴다. 500 단계는 입력색과 정확히 일치한다(무손실).
 * 운영: 화면 렌더와 무관한 순수 계산이라 DB·DOM 없이 단위 테스트로 출력을 고정한다.
 */

/** 팔레트 단계 키 — 옅은 쪽(50)부터 진한 쪽(950)까지. 500 = 입력색 그대로. */
export const SCALE_STEPS = [
  '50',
  '100',
  '200',
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
  '950',
] as const;

export type ScaleStep = (typeof SCALE_STEPS)[number];

/** 1색 팔레트 — 각 단계를 HSL 채널 문자열(`H S% L%`)로 담는다. */
export type ColorScale = Record<ScaleStep, string>;

/**
 * tinycolor 가 못 읽는 "맨 HSL 채널"(`212 100% 45%`)을 `hsl(...)` 로 감싼다.
 * 토큰 단일 출처가 채널 포맷이라 프리셋·기본값도 채널로 들고 다닌다 — 파싱 직전 한 번만 래핑.
 */
function asColorInput(input: string): string {
  const value = input.trim();
  // 숫자로 시작하고 hsl/rgb/# 접두어가 없으면 = 맨 HSL 채널 → hsl() 래핑
  if (/^-?\d/.test(value) && !/^(hsl|rgb|#)/i.test(value)) {
    return `hsl(${value})`;
  }
  return value;
}

/**
 * 색을 HSL 채널 문자열로 변환한다(`H S% L%`, 알파 있으면 `H S% L% / a`).
 * 반올림 규칙은 H·S·L 각각 `Math.round` — 토큰 단일 출처(tokens.css)와 같은 포맷을 만든다.
 */
export function toHslChannel(color: string): string {
  const { a, h, l, s } = new TinyColor(asColorInput(color)).toHsl();
  const channel = `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
  return a < 1 ? `${channel} / ${a}` : channel;
}

/**
 * 입력색 하나에서 11단계 팔레트를 파생해 각 단계를 HSL 채널 문자열로 돌려준다.
 * getColors 는 hex 를 받으므로 먼저 hex 로 정규화한 뒤 단계별로 채널 변환한다.
 */
export function deriveScale(input: string): ColorScale {
  const hex = new TinyColor(asColorInput(input)).toHexString();
  const map = getColors(hex);
  const scale = {} as ColorScale;
  for (const step of SCALE_STEPS) {
    const value = map[step];
    if (value) {
      scale[step] = toHslChannel(value);
    }
  }
  return scale;
}
