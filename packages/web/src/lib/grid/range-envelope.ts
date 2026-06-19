/**
 * 편집 가능 범위 셀의 JSON envelope(순수 모듈 — React·부수효과 없음, 단위 테스트 가능).
 *
 * 역할: 한 컬럼에 범위(시작·끝 두 값)를 저장하는 편집 필드타입의 값 계약. 그리드 셀=단일 컬럼 모델을 지키려
 *  두 값을 `{"from":...,"to":...}` JSON 문자열 한 칸에 담는다(file/array envelope 선례 동형·CellValue=string 유지).
 *  표시는 `from ~ to`(한쪽이 비면 열린 범위), 빈 양쪽은 빈 값(=null 저장).
 * 운영: 편집 위젯이 두 입력값을 serializeRange 로 직렬화해 드래프트에 싣고, 표시·읽기 셀은 rangeDisplayText 로
 *  사람이 읽는 텍스트를 만든다. envelope 가 아닌 값(깨짐·구형)은 원문을 그대로 폴백해 표시가 죽지 않게 한다.
 */

/** 범위 두 값 — 문자열로 보관(date=ISO·number=숫자 문자열). 빈쪽은 빈 문자열(열린 범위). */
export interface RangeEnvelope {
  from: string;
  to: string;
}

/** 셀 값(JSON 문자열)을 범위 envelope 으로 푼다 — 형식이 아니면 null(호출측이 원문 폴백). */
export function parseRangeEnvelope(value: unknown): RangeEnvelope | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') return null;
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === 'object' && ('from' in parsed || 'to' in parsed)) {
      const from = (parsed as Record<string, unknown>).from;
      const to = (parsed as Record<string, unknown>).to;
      return {
        from: from === null || from === undefined ? '' : String(from),
        to: to === null || to === undefined ? '' : String(to),
      };
    }
  } catch {
    // JSON 아님 — null 로 떨어져 호출측이 원문 폴백
  }
  return null;
}

/** 이 문자열이 범위 envelope 형식인지(붙여넣기 수용 판정). */
export function isRangeEnvelope(value: string): boolean {
  return parseRangeEnvelope(value) !== null;
}

/** 두 입력값 → envelope 문자열. 둘 다 비면 빈 값('')=null 저장(빈 범위). 입력은 trim 한다. */
export function serializeRange(from: string, to: string): string {
  const f = from.trim();
  const t = to.trim();
  if (f === '' && t === '') return '';
  return JSON.stringify({ from: f, to: t });
}

/** 범위 표시 텍스트 — `from ~ to`(열린 범위는 `~ to`/`from ~`). 빈 값은 ''. envelope 아니면 원문 폴백. */
export function rangeDisplayText(value: unknown): string {
  const env = parseRangeEnvelope(value);
  if (!env) return value === null || value === undefined || value === '' ? '' : String(value);
  if (env.from === '' && env.to === '') return '';
  return `${env.from} ~ ${env.to}`;
}
