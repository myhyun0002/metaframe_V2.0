/**
 * lookup 팝업 소스 해석(순수 모듈 — React·부수효과 없음, 단위 테스트 가능).
 *
 * 역할: 컬럼의 예약 참조 메타(refUrl/refEntity/refValueField/refDisplayField)에서 lookup 팝업이 쓸
 *  데이터 소스(원격 그리드 URL + 선택 값 필드 + 표시 필드)를 단일 규칙으로 푼다. 같은 참조 메타가 표시명
 *  해석(ADR 0043 `__display`)에도, lookup 팝업 소스에도 쓰인다(중복 정의 0).
 * 운영: refUrl 이 있으면 그 원격 URL(타 화면 룩업), 없으면 refEntity 로 제네릭 `/data/:entity` 를 파생한다.
 *  둘 다 없으면 null — 호출측(lookup 위젯)이 "참조 메타 미설정" 안내를 띄운다(死박스 금지·§7.6).
 */

/** lookup 팝업 데이터 소스 — 그리드 URL + 선택 시 셀 값 필드 + 표시 텍스트 필드. */
export interface LookupSource {
  resourceUrl: string; // 팝업 그리드 데이터 URL(제네릭 /data/:entity 또는 직접 지정한 원격 URL)
  valueField: string; // 행 선택 시 셀에 들어갈 값(없으면 'id')
  displayField: string; // 팝업 그리드·셀에 보일 사람이 읽는 값(없으면 valueField)
}

/** 컬럼 참조 메타 → lookup 소스. refUrl 우선·없으면 refEntity→/data/:entity, 둘 다 없으면 null. */
export function lookupSourceOf(col: {
  refUrl?: string | null;
  refEntity?: string | null;
  refValueField?: string | null;
  refDisplayField?: string | null;
}): LookupSource | null {
  const url = col.refUrl?.trim()
    ? col.refUrl.trim()
    : col.refEntity?.trim()
      ? `/data/${col.refEntity.trim()}`
      : null;
  if (!url) return null;
  const valueField = col.refValueField?.trim() || 'id';
  const displayField = col.refDisplayField?.trim() || valueField;
  return { resourceUrl: url, valueField, displayField };
}
