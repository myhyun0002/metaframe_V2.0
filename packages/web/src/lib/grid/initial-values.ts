import type { CellValue } from '@metaframe/web/lib/grid/field-types/registry';

/**
 * 신규 행 셀 기본값 적용(순수 모듈 — React·부수효과 없음, 단위 테스트 가능).
 *
 * 역할: 메타 def_val(컬럼 기본값)을 신규 행 셀 값으로 반영하는 단일 규칙. def_val 이 있으면 그 값을,
 *  없으면 타입의 빈 값(emptyValue)을 돌려준다 — "빌더에 기본값을 넣었는데 신규 행에 안 들어가는" 死메타를
 *  막는 회귀 방지 단일 출처. draft-grid 의 신규 행 생성이 이 함수를 경유한다.
 * 운영: 메타는 값을 문자열로 보관하므로 boolean 칸은 'true' 문자열만 참으로 해석한다(그 외 문자열·null=거짓).
 */
export function applyDefVal(defVal: string | null | undefined, emptyValue: CellValue): CellValue {
  if (defVal == null) return emptyValue;
  return typeof emptyValue === 'boolean' ? defVal === 'true' : defVal;
}
