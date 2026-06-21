import type { GridPage } from '../../../../shared/query/grid-query';
import { gridRawToSpec } from '../../../../shared/query/grid-to-spec';
import type { GridSpec, GridValueMode } from '../../../../shared/query/grid-to-spec';
import type {
  AliasCondition,
  JoinQuerySpec,
  JoinSort,
  JoinWhereNode,
  QueryOp,
  Scope,
} from '../../../../shared/query/query-spec';

/**
 * 노출 쿼리 디스크립터 모델 — 등록된 (조인) 쿼리를 표준 그리드로 내보내기 위한 순수 형상과,
 * 사용자 입력(검색·정렬·페이징)을 alias 한정 JoinQuerySpec 으로 바꾸는 변환 규칙을 담는다.
 *
 * 무엇: ExposedQuery(쿼리 *구조* — 이름·factory·노출 컬럼)와 ExposedColumn(노출 컬럼 디스크립터),
 *       그리고 raw 쿼리스트링 → JoinQuerySpec 변환 순수 함수(exposedRawToJoinSpec).
 * 역할: 쿼리 구조(조인·ON·select)는 코드(factory)가 고정하고, 사용자는 디스크립터에 선언된 컬럼만
 *       검색·정렬할 수 있다(화이트리스트 = 임의 컬럼 차단). 변환은 DB·프레임워크를 모르는 순수
 *       함수라 단위 테스트로 못박는다(死 메타 0). 검색 값 변환·연산자 화이트리스트·page clamp 는
 *       기존 grid-to-spec(0042) 을 그대로 재사용한다(분기 0·중복 0).
 */

/** 노출 쿼리 기본 페이지 크기 — 디스크립터가 별도 지정하지 않을 때의 API 기본값(/data 와 동일). */
const DEFAULT_PAGE_SIZE = 20;

/**
 * 노출 컬럼 디스크립터 — 결과 행의 한 컬럼을 어느 QueryBuilder alias·컬럼에 매핑하고, 검색·정렬 허용
 * 여부와 검색 연산자·값 변환을 선언한다. key 는 결과 행의 키(=select 별칭 또는 본 테이블 컬럼명)이자
 * URL 검색/정렬 파라미터 키다. alias 는 factory 가 쓴 별칭(본 테이블=ALIAS 'e', 조인=그 join 의 as).
 */
export interface ExposedColumn {
  /** 결과 행의 키 = URL 검색/정렬 파라미터 키. menu_columns 의 컬럼명이 이 키에 매핑된다. */
  key: string;
  /** 컬럼이 속한 QueryBuilder 별칭(본 테이블 또는 조인 — factory 가 쓴 별칭과 같아야 한다). */
  alias: string;
  /** 별칭 위의 실제 컬럼명. */
  field: string;
  /** 검색 허용 여부(기본 false). 허용 컬럼만 URL 키로 필터가 만들어진다. */
  filterable?: boolean;
  /** 정렬 허용 여부(기본 false). 허용 컬럼만 sort 키로 정렬된다. */
  sortable?: boolean;
  /** 검색 연산자(기본 ilike — 대소문자 무시). 16종 연산자 레지스트리 토큰. */
  op?: QueryOp;
  /** 검색 값 변환 방식(기본 contains — 부분일치). number/date/pair 는 grid-to-spec 와 동일. */
  value?: GridValueMode;
}

/**
 * 실행 가능한 join 쿼리 — 노출 층이 factory 결과에서 쓰는 최소 표면. 빌더(queryFor(...).join(...))가
 * 만든 TypedJoinQuery 가 구조적으로 이 형태를 만족한다(.pageWith 보유). 노출 층은 구조(join·select)를
 * 빌더가 고정한 채로, 검색·정렬·페이징(JoinQuerySpec)만 런타임에 얹어 한 페이지를 조회한다.
 */
export interface RunnableJoinQuery {
  /**
   * alias 한정 where·정렬·페이징을 누적된 join·select·스코프에 얹어 한 페이지를 조회한다.
   * 행 타입은 object 로 둔다 — 빌더가 구체 엔티티&별칭 타입(GridPage<Entity & Inlined>)을 돌려주므로
   * 이종 레지스트리가 받으려면 공통 상한이 필요하다(클래스 인스턴스는 인덱스 시그니처가 없어 Record 와
   * 직접 호환되지 않는다). 노출 응답은 서비스가 경계에서 ExposedQueryPage 로 좁힌다.
   */
  pageWith(spec: JoinQuerySpec): Promise<GridPage<object>>;
}

/**
 * 노출 쿼리 디스크립터 — 등록 단위. factory 가 테넌트 스코프를 받아 타입드 join 쿼리(구조)를 만들고,
 * columns 가 그 결과의 노출·검색·정렬 컬럼을 선언한다. 컨트롤러는 columns 로 사용자 입력을 한정한다.
 */
export interface ExposedQuery {
  /** /query/:name 노출 키(레지스트리 조회 키). */
  name: string;
  /** 테넌트 스코프를 받아 타입드 join 쿼리를 만든다 — 조인·ON·select 구조를 코드로 고정한다. */
  factory: (scope: Scope) => RunnableJoinQuery;
  /** 노출 컬럼 디스크립터 — 검색·정렬 화이트리스트이자 alias/field 매핑. */
  columns: ExposedColumn[];
}

/** key → 디스크립터 맵 — 변환에서 평면 조건/정렬의 key 를 (alias, field) 로 되돌린다. */
function byKey(columns: ExposedColumn[]): Map<string, ExposedColumn> {
  return new Map(columns.map((column) => [column.key, column]));
}

/**
 * 디스크립터로 grid-to-spec 화이트리스트(GridSpec)를 만든다 — URL 키를 그대로 field 로 두어(컬럼 key=URL 키)
 * 검색/정렬을 평면 QuerySpec 으로 풀게 한다. 정렬 기본값은 첫 정렬 가능 컬럼(없으면 첫 컬럼)으로 둔다.
 */
function toGridSpec(columns: ExposedColumn[]): GridSpec<Record<string, unknown>> {
  const filterable: GridSpec<Record<string, unknown>>['filterable'] = {};
  for (const column of columns) {
    if (!column.filterable) continue;
    filterable[column.key] = {
      field: column.key,
      op: column.op ?? 'ilike',
      value: column.value ?? 'contains',
    };
  }
  const sortable = columns.filter((column) => column.sortable).map((column) => column.key);
  const defaultSort = sortable[0] ?? columns[0]?.key ?? '';
  return { filterable, sortable, defaultSort, defaultDir: 'asc', defaultSize: DEFAULT_PAGE_SIZE };
}

/**
 * raw 쿼리스트링을 alias 한정 JoinQuerySpec 으로 바꾼다(순수) — 디스크립터 화이트리스트만 통과한다.
 * grid-to-spec(0042) 로 검색·정렬·페이징을 평면 QuerySpec 으로 풀고(값 변환·연산자·page 파싱 재사용),
 * 각 평면 조건/정렬의 key 를 디스크립터의 (alias, field) 로 되돌려 alias 한정 트리로 옮긴다.
 * 디스크립터 밖 검색 키는 grid-to-spec 가 버리고, 밖 정렬 키는 기본 정렬로 떨어진다(임의 컬럼 차단).
 */
export function exposedRawToJoinSpec(
  raw: Record<string, string | undefined>,
  columns: ExposedColumn[],
): JoinQuerySpec {
  const map = byKey(columns);
  const flat = gridRawToSpec(raw, toGridSpec(columns));
  // gridRawToSpec 는 항상 평면 조건 배열·단일 정렬 배열을 낸다(buildConditions/finalize).
  const flatWhere = Array.isArray(flat.where) ? flat.where : [];
  const flatOrderBy = flat.orderBy ?? [];
  // 평면 조건(field=URL 키)을 디스크립터로 alias 한정 조건으로 — 여러 조건은 AND 그룹, 1건은 그 leaf 만.
  const conditions: AliasCondition[] = flatWhere.map((condition) => {
    const column = map.get(condition.field as string)!;
    return { alias: column.alias, field: column.field, op: condition.op, value: condition.value };
  });
  const where: JoinWhereNode | undefined =
    conditions.length === 0 ? undefined : conditions.length === 1 ? conditions[0] : { and: conditions };
  // 정렬도 같은 매핑으로 alias 한정 키로 — grid-to-spec 는 항상 1개의 정렬을 낸다(기본 또는 선택).
  const orderBy: JoinSort[] = flatOrderBy.map((sort) => {
    const column = map.get(sort.field as string)!;
    return { alias: column.alias, field: column.field, dir: sort.dir };
  });
  return { where, orderBy, page: flat.page, size: flat.size };
}

/** 노출 쿼리 1건의 한 페이지 결과 — /data/:entity 와 동형({items,total}). 컨트롤러가 그대로 반환한다. */
export type ExposedQueryPage = GridPage<Record<string, unknown>>;
