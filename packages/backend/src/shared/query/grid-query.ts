/**
 * 그리드 쿼리 프리미티브 — 모든 모듈의 목록 read API 가 공유하는 검색·정렬·페이징 메커니즘.
 *
 * 무엇: 서버사이드 그리드의 단일 계약(`GridQuery` 입력 / `GridPage<T>` 출력)과,
 * 인메모리 행 배열에 그 계약을 적용하는 순수 함수 `applyGridQuery`.
 * 시스템에서의 역할: 화면마다 검색/정렬/페이징을 새로 짜지 않게, 계산된 읽기모델(랭킹 등)에
 * 컬럼별 필터→정렬→총건수→페이지 슬라이스를 한 번에 입힌다. I/O·부수효과 없음(단위 테스트 가능).
 * 운영: 컨트롤러가 컬럼별 URL 키(brandName·searchVolume_gte 등)를 parseGridFilters 로 GridFilter[] 로
 *       풀어 GridQuery 를 만들고→서비스가 모듈 소유 옵션과 함께 호출→{items,total} 반환.
 *       검색 연산자(op)·허용 필드는 모듈의 filterable 화이트리스트가 최종 권위다(클라·메타 값 불신).
 */

export type SortDir = 'asc' | 'desc';

/** 단일 컬럼 필터 — 어느 필드를(=filterable 키), 어떤 연산자로, 어떤 값으로 거를지. */
export interface GridFilter {
  /** filterable 화이트리스트 키(= 컬럼별 URL 키, 예: brandName·searchVolume_gte) */
  field: string;
  /** 연산자(like|eq|gte|lte) — 와이어로 받은 값이 아니라 화이트리스트의 것이 최종 권위 */
  op: string;
  /** 비교 값(문자열/숫자) */
  value: string | number;
}

/** 그리드 한 페이지를 요청하는 파라미터(전부 선택 — 미지정이면 옵션 기본값). */
export interface GridQuery {
  /** 컬럼별 필터 목록(AND 결합). 빈 배열·미지정이면 필터 없음(기존 동작 보존) */
  filters?: GridFilter[];
  /** 정렬 기준 필드명(옵션의 허용 목록에 있어야 적용) */
  sort?: string;
  /** 정렬 방향 */
  dir?: SortDir;
  /** 1-base 페이지 번호 */
  page?: number;
  /** 페이지당 행 수 */
  size?: number;
}

/** 그리드 한 페이지 응답 — 현재 페이지 행과 필터 후 전체 건수(페이저용). */
export interface GridPage<T> {
  items: T[];
  total: number;
}

/** 필터 가능한 한 필드 — 허용 연산자 1개 + 비교할 값 추출기(모듈이 소유). */
export interface FilterableField<T> {
  /** 이 필드에 허용하는 단일 연산자(like|eq|gte|lte) */
  op: string;
  /** 행에서 비교에 쓸 값을 뽑는다(컬럼별 URL 키 → 실제 데이터 필드 매핑) */
  extract: (row: T) => string | number;
}

/** applyGridQuery 의 모듈별 화이트리스트 — 어느 필드를 어떤 op 로 거르고 어느 필드로 정렬할지 모듈이 소유한다. */
export interface GridQueryOptions<T> {
  /** 필터 가능 필드 화이트리스트(키=컬럼별 URL 키). 여기 없는 필터는 무시(클라 필드명 불신) */
  filterable: Record<string, FilterableField<T>>;
  /** 정렬 허용 필드 → 비교에 쓸 값 추출. 여기 없는 sort 는 무시(클라 필드명 불신) */
  sortKeys: Record<string, (row: T) => string | number>;
  /** sort 미지정·무효 시 사용할 기본 정렬 필드(sortKeys 의 키여야 함) */
  defaultSort: string;
  /** dir 미지정·무효 시 사용할 기본 방향 */
  defaultDir: SortDir;
  /** size 미지정·무효 시 사용할 기본 페이지 크기 */
  defaultSize: number;
}

/** 양의 정수면 그대로, 아니면 fallback. 0·음수·소수·NaN 을 걸러낸다. */
function positiveIntOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : fallback;
}

/** 쿼리스트링 한 칸을 양의 정수로 — 아니면 undefined(applyGridQuery 가 기본값 적용). 컨트롤러 공용. */
export function parsePositiveInt(raw?: string): number | undefined {
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

/** 두 비교값을 정렬용으로 비교 — 숫자끼리는 수치, 그 외는 문자열 사전순. */
function compareValues(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

/**
 * 한 행이 한 필터를 통과하는지 — op 는 화이트리스트(spec.op)의 것을 쓴다(클라가 보낸 filter.op 불신).
 * like=부분일치(대소문자 무시), eq=정확일치, gte/lte=수치 하한/상한,
 * in=콤마 결합 다중 값 중 하나와 정확일치(멀티 선택 OR). 모르는 op 는 통과(화이트리스트가 막음).
 * 날짜 필드는 모듈 extract 가 epoch(ms) 숫자를 돌려주면 gte/lte 수치 비교를 그대로 탄다(모듈 소유 규약).
 */
function matchesFilter<T>(row: T, value: string | number, spec: FilterableField<T>): boolean {
  const cell = spec.extract(row);
  switch (spec.op) {
    case 'like':
      return String(cell).toLowerCase().includes(String(value).trim().toLowerCase());
    case 'eq':
      return String(cell).toLowerCase() === String(value).trim().toLowerCase();
    case 'gte':
      return Number(cell) >= Number(value);
    case 'lte':
      return Number(cell) <= Number(value);
    case 'in': {
      // 값이 1개면 eq 와 동치 — 단일/다중 선택을 한 키로 받는다.
      const cellText = String(cell).toLowerCase();
      return String(value)
        .split(',')
        .some((v) => v.trim().toLowerCase() === cellText);
    }
    default:
      return true;
  }
}

/**
 * 행 배열에 그리드 쿼리를 적용해 한 페이지를 낸다 — 순수 함수(입력 불변).
 * 흐름: 컬럼별 필터(화이트리스트 통과분만, AND 결합) → 허용 필드로 정렬 → total=필터 후 건수 → page 슬라이스.
 * 화이트리스트에 없는 필터 field·빈 값은 버려, 클라가 보낸 필드·op 를 신뢰하지 않는다.
 */
export function applyGridQuery<T>(
  rows: T[],
  query: GridQuery,
  opts: GridQueryOptions<T>,
): GridPage<T> {
  // 화이트리스트에 있고 값이 빈문자가 아닌 필터만 채택(나머지는 무시)
  const active = (query.filters ?? []).filter(
    (f) => opts.filterable[f.field] !== undefined && String(f.value).trim() !== '',
  );
  // 모든 필터를 AND 로 결합 — 각 필터의 op 는 화이트리스트의 것으로 적용
  const filtered = active.length
    ? rows.filter((row) =>
        active.every((f) => matchesFilter(row, f.value, opts.filterable[f.field])),
      )
    : rows;

  // 정렬: 허용 목록에 있는 sort 만 채택, 무효면 기본 정렬. dir 도 enum 검증.
  const sortKey = query.sort && opts.sortKeys[query.sort] ? query.sort : opts.defaultSort;
  const dir: SortDir = query.dir === 'asc' || query.dir === 'desc' ? query.dir : opts.defaultDir;
  const extract = opts.sortKeys[sortKey];
  const sign = dir === 'desc' ? -1 : 1;
  // 원본 불변을 위해 복사 후 정렬(V8 안정 정렬이 동률의 기존 순서를 보존)
  const sorted = [...filtered].sort((a, b) => sign * compareValues(extract(a), extract(b)));

  // total 은 페이지 전·필터 후 전체 건수
  const total = sorted.length;
  const size = positiveIntOr(query.size, opts.defaultSize);
  // 요청 page 를 [1, lastPage] 로 clamp — 범위 초과면 마지막 페이지를 돌려준다(빈 결과 아님).
  // 프론트 페이저 표시(safePage)와 동일 규칙이라 표시·데이터가 어긋나지 않는다.
  const lastPage = Math.max(1, Math.ceil(total / size));
  const page = Math.min(positiveIntOr(query.page, 1), lastPage);
  const start = (page - 1) * size;
  const items = sorted.slice(start, start + size);

  return { items, total };
}

/**
 * 컬럼별 URL 키 쿼리스트링을 모듈의 filterable 화이트리스트로 GridFilter[] 로 푼다(컨트롤러용).
 * 화이트리스트 키마다 값이 있으면 필터 1건을 만들고, op 는 클라가 보낸 게 아니라 화이트리스트의 것을 박는다.
 * 화이트리스트에 없는 키·빈 값은 건너뛴다(검색칸을 비운 컬럼은 필터를 만들지 않는다).
 */
export function parseGridFilters<T>(
  raw: Record<string, string | undefined>,
  filterable: GridQueryOptions<T>['filterable'],
): GridFilter[] {
  const filters: GridFilter[] = [];
  for (const [key, spec] of Object.entries(filterable)) {
    const value = raw[key]?.trim();
    if (value === undefined || value === '') continue;
    filters.push({ field: key, op: spec.op, value });
  }
  return filters;
}
