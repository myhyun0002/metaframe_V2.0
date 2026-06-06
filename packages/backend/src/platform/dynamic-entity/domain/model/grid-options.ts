import { GridFilter, GridQueryOptions } from '../../../../shared/query/grid-query';
import { ColType, EntityColumnDef, EntityDef } from './entity-def';
import { comparableValue } from './row-codec';

/**
 * 제네릭 그리드 화이트리스트 파생 순수 함수 — entity_columns 가 곧 검색·정렬 허용 목록이다.
 *
 * 무엇: 비즈니스 컬럼 메타에서 GridQueryOptions(filterable/sortKeys)를 만든다. 문자열류=like,
 *       그 외=eq, 숫자/날짜류는 {name}_gte/{name}_lte 범위 키를 추가한다. 정렬은 비즈니스 컬럼
 *       + id_field + 표준 시각 컬럼. 여기 없는 필터·정렬 키는 공유 applyGridQuery 가 무시한다.
 * 운영: 제네릭 GET /data/:entity 가 요청마다 호출한다(메타=권위·클라 필드명 불신). I/O 없음.
 */

type Row = Record<string, unknown>;

/** 한 컬럼의 비교값 추출기 — 날짜류는 epoch 숫자로 변환돼 수치 비교를 탄다. */
function extractorOf(name: string, colType?: ColType): (row: Row) => string | number {
  return (row) => comparableValue(colType, row[name]);
}

/** entity_columns 메타에서 그리드 쿼리 화이트리스트를 파생한다. */
export function deriveGridOptions(
  def: Pick<EntityDef, 'idField'>,
  columns: EntityColumnDef[],
  defaultSize: number,
): GridQueryOptions<Row> {
  const filterable: GridQueryOptions<Row>['filterable'] = {};
  const sortKeys: GridQueryOptions<Row>['sortKeys'] = {};

  for (const column of columns) {
    const extract = extractorOf(column.name, column.colType);
    sortKeys[column.name] = extract;
    if (column.colType === 'string' || column.colType === 'text') {
      filterable[column.name] = { op: 'like', extract };
    } else {
      filterable[column.name] = { op: 'eq', extract };
    }
    // 숫자·날짜류는 범위 검색 키를 함께 연다(웹 range/dateRange 위젯의 URL 키 규약).
    if (column.colType === 'number' || column.colType === 'date' || column.colType === 'datetime') {
      filterable[`${column.name}_gte`] = { op: 'gte', extract };
      filterable[`${column.name}_lte`] = { op: 'lte', extract };
    }
  }

  // 행 식별 컬럼과 표준 시각 컬럼은 항상 정렬 가능(읽기전용 표시·기본 정렬용).
  sortKeys[def.idField] = sortKeys[def.idField] ?? extractorOf(def.idField);
  sortKeys['created_at'] = extractorOf('created_at', 'datetime');
  sortKeys['updated_at'] = extractorOf('updated_at', 'datetime');

  return { filterable, sortKeys, defaultSort: def.idField, defaultDir: 'asc', defaultSize };
}

/**
 * 날짜류 컬럼의 필터 값을 epoch(ms) 숫자로 정규화한다 — extract 가 epoch 를 돌려주므로 값도
 * 같은 축이어야 gte/lte 가 맞는다. 날짜로 못 읽는 값의 필터는 버린다(가짜 빈 결과 방지).
 */
export function normalizeFilterValues(
  columns: EntityColumnDef[],
  filters: GridFilter[],
): GridFilter[] {
  const dateColumns = new Set(
    columns
      .filter((column) => column.colType === 'date' || column.colType === 'datetime')
      .map((column) => column.name),
  );
  const result: GridFilter[] = [];
  for (const filter of filters) {
    // 범위 키({name}_gte 등)는 원 컬럼명으로 환원해 날짜류인지 본다.
    const baseField = filter.field.replace(/_(gte|lte)$/, '');
    if (!dateColumns.has(baseField)) {
      result.push(filter);
      continue;
    }
    const time = Date.parse(String(filter.value));
    if (!Number.isNaN(time)) result.push({ ...filter, value: time });
  }
  return result;
}
