import type { SearchFilter } from './columns';
import type { GridRow } from '@metaframe/web/lib/api';

/**
 * 클라이언트 측 그리드 쿼리 — 이미 받아 둔 행 배열에 컬럼별 필터·정렬·페이지를 적용하는 순수 함수.
 *
 * 역할: master-detail 자식 그리드의 검색·정렬·페이징을 담당한다. 자식 조회 계약(search_url + data_prop)은
 *  그리드 envelope 이 아니라 쿼리 파라미터를 못 받으므로, 마스터 1행의 자식 전체(소량)를 한 번 받아 두고
 *  여기서 거른다 — 화면 동작은 서버 그리드와 동형이다.
 * 운영: 연산자 의미(like=부분일치 대소문자 무시·eq·gte/lte=수치·in=콤마 다중 OR)와 페이지 clamp 는
 *  백엔드 applyGridQuery 와 같은 규칙을 따른다(같은 입력 → 같은 화면 결과). 필터 키는 검색 위젯 명세
 *  (SearchFilter.keys)가 곧 화이트리스트다 — 명세에 없는 키는 무시한다.
 */

/** 적용할 쿼리 한 묶음 — 크롬의 URL/로컬 쿼리 상태와 같은 형상. */
export interface ClientGridQuery {
  filters: Record<string, string>; // 필터 키 → 값(''=미적용)
  sort?: string; // 정렬 컬럼 키(''/미지정=원본 순서 유지)
  dir?: 'asc' | 'desc';
  page: number;
  size: number;
}

/** 필터 키 1개의 비교 명세 — 어느 필드를 어떤 연산자로 거를지. */
interface KeyPredicate {
  field: string;
  op: string;
}

/** URL 키 접미사 → 연산자 보정 — between 은 _gte/_lte 두 키로 갈라지므로 키 단위로 op 를 정한다. */
function keyOp(key: string, name: string, op: string): string {
  if (key === `${name}_gte`) return 'gte';
  if (key === `${name}_lte`) return 'lte';
  return op;
}

/** 검색 위젯 명세 → 필터 키별 비교 명세 맵(화이트리스트). */
function keyPredicates(searchFilters: SearchFilter[]): Record<string, KeyPredicate> {
  const map: Record<string, KeyPredicate> = {};
  for (const f of searchFilters) {
    for (const key of f.keys) map[key] = { field: f.name, op: keyOp(key, f.name, f.op) };
  }
  return map;
}

/** 한 행이 한 필터를 통과하는지 — 백엔드 matchesFilter 와 같은 연산자 의미. 모르는 op 는 통과. */
function matches(cell: unknown, op: string, value: string): boolean {
  switch (op) {
    case 'like':
      return String(cell ?? '').toLowerCase().includes(value.trim().toLowerCase());
    case 'eq':
      return String(cell ?? '').toLowerCase() === value.trim().toLowerCase();
    case 'gte':
      return Number(cell) >= Number(value);
    case 'lte':
      return Number(cell) <= Number(value);
    case 'in': {
      const cellText = String(cell ?? '').toLowerCase();
      return value.split(',').some((v) => v.trim().toLowerCase() === cellText);
    }
    default:
      return true;
  }
}

/** 두 셀 값을 정렬용으로 비교 — 숫자끼리는 수치, 그 외는 문자열 사전순(백엔드 compareValues 동형). */
function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

/** 필터+정렬만 적용한 전체 행(페이지 슬라이스 없음) — 내보내기(전체 결과 CSV)가 쓴다. */
export function filterSortRows(
  rows: GridRow[],
  query: Pick<ClientGridQuery, 'filters' | 'sort' | 'dir'>,
  searchFilters: SearchFilter[],
): GridRow[] {
  const predicates = keyPredicates(searchFilters);
  // 화이트리스트(검색 명세)에 있고 값이 빈문자가 아닌 필터만 채택, AND 결합.
  const active = Object.entries(query.filters)
    .filter(([key, value]) => predicates[key] !== undefined && value.trim() !== '')
    .map(([key, value]) => ({ ...predicates[key], value }));
  const filtered = active.length
    ? rows.filter((row) => active.every((f) => matches(row[f.field], f.op, f.value)))
    : rows;

  if (!query.sort) return filtered;
  const sign = query.dir === 'desc' ? -1 : 1;
  const sortKey = query.sort;
  // 원본 불변을 위해 복사 후 정렬(안정 정렬이 동률의 기존 순서를 보존).
  return [...filtered].sort((a, b) => sign * compareValues(a[sortKey], b[sortKey]));
}

/** 필터·정렬·페이지를 모두 적용한 한 페이지 — page 는 [1, lastPage] clamp(범위 초과=마지막 페이지). */
export function applyClientGridQuery(
  rows: GridRow[],
  query: ClientGridQuery,
  searchFilters: SearchFilter[],
): { items: GridRow[]; total: number } {
  const sorted = filterSortRows(rows, query, searchFilters);
  const total = sorted.length;
  const size = Number.isInteger(query.size) && query.size > 0 ? query.size : 20;
  const lastPage = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, query.page), lastPage);
  const start = (page - 1) * size;
  return { items: sorted.slice(start, start + size), total };
}
