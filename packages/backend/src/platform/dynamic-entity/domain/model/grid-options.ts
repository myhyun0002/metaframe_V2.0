import { GridSpec, GridValueMode } from '../../../../shared/query/grid-to-spec';
import { EntityColumnDef, EntityDef } from './entity-def';

/**
 * 제네릭 그리드 화이트리스트 파생 순수 함수 — entity_columns 가 곧 검색·정렬 허용 목록이다.
 *
 * 무엇: 비즈니스 컬럼 메타에서 SQL 푸시다운용 GridSpec(filterable/sortable)을 만든다. 문자열류=부분일치
 *       (ilike), 숫자/날짜류는 정확일치 + {name}_gte/{name}_lte 범위 키, boolean=정확일치(원시 비교).
 *       정렬은 비즈니스 컬럼 + id_field + 표준 시각 컬럼. 여기 없는 필터·정렬 키는 매퍼가 무시한다.
 * 운영: 제네릭 GET /data/:entity 가 요청마다 호출한다(메타=권위·클라 필드명 불신). I/O 없음.
 */

type Row = Record<string, unknown>;

/** 컬럼 타입에서 SQL 매핑 규칙(연산자·값 변환)을 고른다 — 새 타입은 분기 한 줄을 더해 는다. */
function fieldSpecOf(name: string, colType: EntityColumnDef['colType']): {
  base: GridSpec<Row>['filterable'][string];
  range?: GridValueMode;
} {
  // 문자열류 + 배열(다값 참조) + 파일(envelope 텍스트) — 부분일치. 배열 참조 컬럼은 실행기가 표시명
  // EXISTS ILIKE 로 치환한다. 파일은 검색폼에 안 나오지만(동기화 비검색) 화이트리스트는 text 동형으로 둔다.
  if (colType === 'string' || colType === 'text' || colType === 'array' || colType === 'file') {
    return { base: { field: name, op: 'ilike', value: 'contains' } };
  }
  if (colType === 'boolean') {
    return { base: { field: name, op: 'eq', value: 'raw' } };
  }
  // number·date·datetime — 정확일치 + 범위 키(매퍼가 숫자/날짜로 파싱해 바인딩).
  const mode: GridValueMode = colType === 'number' ? 'number' : 'date';
  return { base: { field: name, op: 'eq', value: mode }, range: mode };
}

/** entity_columns 메타에서 SQL 그리드 쿼리 화이트리스트를 파생한다. */
export function deriveGridSpec(
  def: Pick<EntityDef, 'idField'>,
  columns: EntityColumnDef[],
  defaultSize: number,
): GridSpec<Row> {
  const filterable: GridSpec<Row>['filterable'] = {};
  const sortable: string[] = [];

  for (const column of columns) {
    sortable.push(column.name);
    const { base, range } = fieldSpecOf(column.name, column.colType);
    filterable[column.name] = base;
    if (range) {
      // 숫자·날짜류는 범위 검색 키를 함께 연다(웹 range/dateRange 위젯의 URL 키 규약).
      filterable[`${column.name}_gte`] = { field: column.name, op: 'gte', value: range };
      filterable[`${column.name}_lte`] = { field: column.name, op: 'lte', value: range };
      // 범위 밖(notBetween) — 두 값을 한 키("시작~끝")에 담아 NOT BETWEEN 으로(구간 밖=OR 라 gte/lte AND 로 못 푼다).
      filterable[`${column.name}_nbtw`] = {
        field: column.name,
        op: 'notBetween',
        value: range === 'number' ? 'numberPair' : 'datePair',
      };
    }
  }

  // 행 식별 컬럼과 표준 시각 컬럼은 항상 정렬 가능(읽기전용 표시·기본 정렬용).
  if (!sortable.includes(def.idField)) sortable.push(def.idField);
  sortable.push('created_at', 'updated_at');

  return { filterable, sortable, defaultSort: def.idField, defaultDir: 'asc', defaultSize };
}
