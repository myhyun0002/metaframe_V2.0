import { ColType, EntityColumnDef } from './entity-def';
import { HIDDEN_RESPONSE_COLUMNS, STANDARD_COLUMN_NAMES } from './dynamic-schema';

/**
 * 제네릭 행 값 변환 순수 함수 모음 — 와이어(그리드 셀 문자열)↔저장 값의 경계 변환 단 한 곳.
 *
 * 무엇: 쓰기 입력을 col_type 권위로 역직렬화하고(메타에 없는 키·표준 컬럼 키는 버린다 — 화이트리스트
 *       + 서버 권위), 읽기 응답에서 테넌트·감사 컬럼을 떼고, 검색/정렬용 비교값을 뽑는다.
 * 운영: 제네릭 데이터 유스케이스가 모든 쓰기 직전·읽기 직후에 통과시킨다. I/O 없음 — 단위 테스트 대상.
 */

/**
 * 와이어 값 하나를 col_type 으로 역직렬화한다 — 그리드 셀은 숫자도 문자열로 보낸다.
 * 빈 문자열·null = 값 없음(null). 숫자로 못 읽는 number 는 무엇을 고칠지 알 수 있게 던진다(§7.6).
 */
export function deserializeValue(colType: ColType, value: unknown): unknown {
  if (value === null || value === undefined || value === '') return null;
  switch (colType) {
    case 'number': {
      const parsed = Number(value);
      if (Number.isNaN(parsed)) {
        throw new Error(`숫자 칸에 '${String(value)}' 는 넣을 수 없어요. 숫자만 입력해 주세요.`);
      }
      return parsed;
    }
    case 'boolean':
      return value === true || value === 'true' || value === 1 || value === '1';
    default:
      // string·text·date·datetime 은 문자열 그대로 — 날짜는 ISO 8601 을 PG 가 캐스팅한다.
      return String(value);
  }
}

/**
 * 쓰기 행값을 비즈니스 컬럼 값만으로 정제한다 — 메타에 없는 키는 버리고(화이트리스트),
 * 표준 컬럼 키는 클라이언트가 보냈어도 버린다(테넌트·감사·식별은 서버가 채운다 — 위변조 차단).
 * 보낸 키만 결과에 담는다(부분 수정 — 안 보낸 컬럼은 건드리지 않는다).
 */
export function sanitizeWriteValues(
  columns: EntityColumnDef[],
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const standard = new Set<string>(STANDARD_COLUMN_NAMES);
  const byName = new Map(columns.map((column) => [column.name, column]));
  const values: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (standard.has(key)) continue;
    const column = byName.get(key);
    if (!column) continue;
    values[key] = deserializeValue(column.colType, value);
  }
  return values;
}

/** 읽기 행에서 서버 권위 컬럼(domain_id·creator/updater)을 뗀다 — HTTP 로 안 나간다. */
export function stripHiddenColumns(row: Record<string, unknown>): Record<string, unknown> {
  const hidden = new Set<string>(HIDDEN_RESPONSE_COLUMNS);
  return Object.fromEntries(Object.entries(row).filter(([key]) => !hidden.has(key)));
}

/** 검색/정렬 비교값 추출 — 날짜류는 epoch(ms) 숫자로(수치 gte/lte 가 그대로 탄다), 나머지는 원시값. */
export function comparableValue(colType: ColType | undefined, value: unknown): string | number {
  if (value === null || value === undefined) return '';
  if (colType === 'date' || colType === 'datetime') {
    const time = value instanceof Date ? value.getTime() : Date.parse(String(value));
    return Number.isNaN(time) ? '' : time;
  }
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return String(value);
}
