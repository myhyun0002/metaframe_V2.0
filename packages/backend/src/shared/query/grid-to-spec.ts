import { GridQuery, parsePositiveInt } from './grid-query';
import { Condition, QueryOp, QuerySpec, Sort } from './query-spec';

/**
 * HTTP 그리드 매퍼 — URL키 화이트리스트(GridSpec)를 선언적 QuerySpec 으로 바꾸는 얇은 층.
 *
 * 무엇: 컬럼별 URL 키(name·price_gte 등)·정렬·페이징을 화이트리스트 권위로 채택해 Condition/Sort/page
 *       로 변환한다. 화이트리스트에 없는 필드·정렬 키는 버려, 클라가 보낸 필드명을 신뢰하지 않는다.
 * 역할: 현 와이어 동작(검색·정렬·페이징·page clamp·대소문자)을 보존하며 인메모리 load-all 을 SQL
 *       푸시다운으로 바꾼다. 대소문자 보존은 연산자·값 변환을 화이트리스트에 데이터로 박아 표현한다
 *       (텍스트 like→ilike 부분일치·텍스트 eq→ilike 정확일치·숫자/날짜는 네이티브 비교).
 */

/** 원시 문자열 값을 바인딩 값으로 바꾸는 방식 — 화이트리스트가 컬럼 타입·검색 의미에 맞춰 고른다.
 *  numberPair/datePair=한 키에 담긴 "시작~끝" 두 값을 [lo,hi] 쌍으로(between/notBetween 단일 키 검색). */
export type GridValueMode = 'contains' | 'exact' | 'number' | 'date' | 'raw' | 'numberPair' | 'datePair';

/** 한 URL 키의 매핑 규칙 — 실제 컬럼(범위 키의 베이스명)·코드 연산자·값 변환 방식. */
export interface GridFieldSpec<T> {
  /** 실제 엔티티/컬럼 프로퍼티명 — 범위 키(name_gte)도 베이스 컬럼(name)을 가리킨다. */
  field: keyof T & string;
  /** 이 키에 박힌 코드 연산자(대소문자 보존이 반영된 최종 토큰). */
  op: QueryOp;
  /** 원시 문자열을 어떤 바인딩 값으로 만들지. */
  value: GridValueMode;
}

/** 한 그리드의 검색·정렬 화이트리스트 — 여기 없는 키는 매퍼가 버린다(클라 필드명 불신). */
export interface GridSpec<T> {
  /** URL 키 → 매핑 규칙. 키는 컬럼별 URL 키(범위 키 포함). */
  filterable: Record<string, GridFieldSpec<T>>;
  /** 정렬 허용 필드(엔티티 프로퍼티명). 여기 없는 sort 는 기본 정렬로 떨어진다. */
  sortable: readonly (keyof T & string)[];
  /** sort 미지정·무효 시 기본 정렬 필드. */
  defaultSort: keyof T & string;
  /** dir 미지정·무효 시 기본 방향. */
  defaultDir: 'asc' | 'desc';
  /** size 미지정·무효 시 기본 페이지 크기(소비자별 기본값 보존). */
  defaultSize: number;
}

/** 값 변환 룩업 — 모드별로 원시 문자열을 바인딩 값으로. undefined 면 그 필터를 버린다(가짜 빈 결과 방지). */
const VALUE_BUILDERS: Record<GridValueMode, (raw: string) => unknown | undefined> = {
  // 부분일치 — %v% 로 감싼다(contains 검색). 와일드카드는 여기서만 붙인다.
  contains: (raw) => `%${raw}%`,
  // 정확일치(텍스트) — 패턴 없이 그대로(ilike 와 짝지으면 대소문자 무시 정확일치).
  exact: (raw) => raw,
  // 원시 문자열 그대로(boolean 등 PG 캐스팅에 맡김).
  raw: (raw) => raw,
  // 숫자 — 못 읽으면 필터를 버린다(잘못된 캐스팅으로 인한 오류 방지).
  number: (raw) => {
    const parsed = Number(raw);
    return Number.isNaN(parsed) ? undefined : parsed;
  },
  // 날짜 — timestamptz 와 직접 비교할 Date 로 파싱. 못 읽으면 버린다.
  date: (raw) => {
    const time = Date.parse(raw);
    return Number.isNaN(time) ? undefined : new Date(time);
  },
  // 숫자 쌍 — "시작~끝" 을 [lo,hi] 로(between/notBetween 단일 키). 한쪽이라도 비거나 못 읽으면 버린다.
  numberPair: (raw) => {
    const [lo, hi] = raw.split('~');
    if (lo === undefined || hi === undefined) return undefined;
    const a = Number(lo.trim());
    const b = Number(hi.trim());
    return lo.trim() === '' || hi.trim() === '' || Number.isNaN(a) || Number.isNaN(b) ? undefined : [a, b];
  },
  // 날짜 쌍 — "시작~끝" 을 [Date,Date] 로. 한쪽이라도 비거나 못 읽으면 버린다.
  datePair: (raw) => {
    const [lo, hi] = raw.split('~');
    if (!lo || !hi) return undefined;
    const a = Date.parse(lo.trim());
    const b = Date.parse(hi.trim());
    return Number.isNaN(a) || Number.isNaN(b) ? undefined : [new Date(a), new Date(b)];
  },
};

/** 화이트리스트 키마다 소스에서 값을 집어 Condition 을 만든다 — 빈 값·무효 값은 건너뛴다. */
function buildConditions<T>(
  pick: (key: string) => string | undefined,
  gridSpec: GridSpec<T>,
): Condition<T>[] {
  const where: Condition<T>[] = [];
  for (const [key, fieldSpec] of Object.entries(gridSpec.filterable)) {
    const raw = pick(key)?.trim();
    if (raw === undefined || raw === '') continue;
    const value = VALUE_BUILDERS[fieldSpec.value](raw);
    if (value === undefined) continue;
    where.push({ field: fieldSpec.field, op: fieldSpec.op, value });
  }
  return where;
}

/** 조건+정렬·페이징을 합쳐 QuerySpec 을 낸다 — 무효 sort/dir 은 기본값으로, size 는 항상 채운다. */
function finalize<T>(
  where: Condition<T>[],
  sort: string | undefined,
  dir: string | undefined,
  page: number | undefined,
  size: number | undefined,
  gridSpec: GridSpec<T>,
): QuerySpec<T> {
  const sortField = sort && (gridSpec.sortable as readonly string[]).includes(sort)
    ? (sort as keyof T & string)
    : gridSpec.defaultSort;
  const direction = dir === 'asc' || dir === 'desc' ? dir : gridSpec.defaultDir;
  const orderBy: Sort<T>[] = [{ field: sortField, dir: direction }];
  return { where, orderBy, page, size: size ?? gridSpec.defaultSize };
}

/** 이미 파싱된 GridQuery(컨트롤러가 푼 필터·정렬·페이징)를 QuerySpec 으로 — 정적 그리드 소비자용. */
export function gridQueryToSpec<T>(query: GridQuery, gridSpec: GridSpec<T>): QuerySpec<T> {
  const byKey = new Map((query.filters ?? []).map((filter) => [filter.field, String(filter.value)]));
  const where = buildConditions((key) => byKey.get(key), gridSpec);
  return finalize(where, query.sort, query.dir, query.page, query.size, gridSpec);
}

/** 원시 URL 쿼리스트링을 QuerySpec 으로 — 컬럼이 동적이라 컨트롤러가 미리 못 푸는 제네릭 소비자용. */
export function gridRawToSpec<T>(
  raw: Record<string, string | undefined>,
  gridSpec: GridSpec<T>,
): QuerySpec<T> {
  const where = buildConditions((key) => raw[key], gridSpec);
  return finalize(where, raw.sort, raw.dir, parsePositiveInt(raw.page), parsePositiveInt(raw.size), gridSpec);
}
