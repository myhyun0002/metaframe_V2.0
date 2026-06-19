import type { DisplayCtx, Option } from '@metaframe/web/lib/grid/field-types/registry';

/**
 * 값→라벨 변환 단일 출처(순수 모듈 — React·부수효과 없음, 단위 테스트 가능).
 *
 * 역할: 코드값·옵션값을 사람이 읽는 라벨로 바꾸는 규칙을 한 함수로 모은다. 편집 select/code-combo 표시,
 *  읽기 셀, readonly 셀, 상세·검색칩 표시가 전부 이 함수를 경유해 "같은 코드값이 화면마다 다르게(한쪽은
 *  라벨, 한쪽은 raw 코드) 보이는" 死메타를 없앤다.
 * 운영: 참조 표시명(`${col}__display`)은 호출 전 refDisplay 가 풀어 value 로 넣어 주고, 여기서는 그 뒤의
 *  options 라벨 → read 포맷(천단위) → 원값 문자열 우선순위를 합성한다. 빈/없음은 빈 문자열.
 */

/** 옵션값→라벨 — options 에 매칭되면 라벨, 없으면 원값 문자열(null/undefined 는 ''). */
export function optionLabelOf(value: unknown, options?: Option[]): string {
  if (value === null || value === undefined) return '';
  const v = String(value);
  return options?.find((o) => o.value === v)?.label ?? v;
}

/** 셀 표시 텍스트 — options 라벨 우선, 없으면 read 'number' 포맷(천단위), 그 외 원값 문자열(빈/없음은 ''). */
export function resolveCellText(value: unknown, ctx: DisplayCtx): string {
  if (value === null || value === undefined || value === '') return '';
  const matched = ctx.options?.find((o) => o.value === String(value));
  if (matched) return matched.label;
  if (ctx.mode === 'read' && ctx.format === 'number' && typeof value === 'number') {
    return value.toLocaleString('ko-KR'); // 천단위 구분
  }
  return String(value);
}
