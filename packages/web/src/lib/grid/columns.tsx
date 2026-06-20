import {
  fieldType,
  hasFieldType,
  hasOptionSource,
  optionSet,
  type CellValue,
  type Option,
} from '@metaframe/web/lib/grid/field-types';
import { omitIgnoredOnSave, type GridColumn as UnifiedGridColumn } from '@metaframe/web/lib/grid/types';
import { lookupSourceOf, type LookupSource } from '@metaframe/web/lib/grid/lookup';
import { parseRefFieldMap, type RefFieldMap } from '@metaframe/web/lib/grid/lookup-fill';
import type { MenuColumn } from '@metaframe/web/lib/api';

/**
 * 메타 컬럼(menu_columns) → 그리드 렌더 모델 변환.
 *
 * 역할: DB 컬럼 메타를 그리드가 바로 쓰는 직렬화 가능한 컬럼 모델(GridColumn)·검색 위젯 명세(SearchFilter)로
 * 바꾼다. 셀 표시·편집은 필드 타입 레지스트리(field-types) def 의 소관이고, 어떤 def 를 쓸지는 typeKey
 * (명시 편집기 ?? 논리타입 파생)가 단일 출처로 정한다 — 새 표 화면은 메타 행만 추가하면 된다.
 */
export interface GridColumn {
  id: string; // menu_columns id — 헤더 드래그 재정렬이 gridRank 를 PATCH 할 대상
  key: string; // 데이터 필드명(name)
  header: string; // 헤더 라벨(label — 용어 해석 결과)
  hint?: string; // 컬럼 설명(description) — 헤더 도움말 툴팁으로 보인다(없으면 미표시)
  align: 'left' | 'center' | 'right';
  width: number | null; // px 너비(없으면 자동)
  sortable: boolean; // sortRank 가 있으면 정렬 가능
  defaultSortDir: 'asc' | 'desc'; // 이 열을 처음 정렬할 때 방향
  format: string | null; // 포맷터 키(gridFormat)
  editor: MenuColumn['gridEditor']; // 셀 렌더러 키(gridEditor)
  colType: MenuColumn['colType'];
  gridRank: number | null; // 현재 표시 순위 — 재정렬 때 "바뀐 컬럼만" PATCH 판별에 쓴다
  sortRank: number | null; // 기본 정렬 우선순위(작을수록 우선·0/null=기본 정렬 후보 아님)
  defVal: string | null; // 신규 행의 이 칸 기본값(메타 def_val) — null=타입의 빈 값
  ignoreOnSave: boolean; // true=저장 payload 에서 이 컬럼 키 제외(표시·편집은 유지) — 행 식별 필드는 면제
  options?: Option[]; // select 류 선택지 — 메타 refType/refName 바인딩을 해석한 결과
  lookup?: LookupSource | null; // lookup 위젯의 팝업 소스 — 참조 메타(refUrl/refEntity 등)를 해석한 결과
  refFieldMap?: RefFieldMap | null; // lookup 선택 시 다중 필드 채움의 명시 매핑(현재컬럼→팝업필드) — null=동명 자동만
}

/** 화면 초기(기본) 정렬 — URL 에 명시 sort 가 없을 때 쓸 정렬 키·방향. */
export interface DefaultGridSort {
  sort: string;
  dir: 'asc' | 'desc';
}

/**
 * 메타 컬럼에서 화면 기본 정렬을 정한다 — sortRank>0 컬럼 중 최솟값 1개(복합 정렬 없음).
 * 그리드에 안 보이는 컬럼(hidden 편집위젯·gridRank 0)도 정렬 기준이 될 수 있어 전체 컬럼에서 찾는다
 * (예: created_at 을 숨긴 채 기본 정렬로만 쓰는 화면). 없으면 null — 백엔드 기본 정렬에 위임한다.
 */
export function defaultGridSort(
  columns: Array<Pick<MenuColumn, 'name' | 'sortRank' | 'reverseSort'>>,
): DefaultGridSort | null {
  const ranked = columns.filter((c) => (c.sortRank ?? 0) > 0);
  if (ranked.length === 0) return null;
  const top = ranked.reduce((min, c) => ((c.sortRank ?? 0) < (min.sortRank ?? 0) ? c : min));
  return { sort: top.name, dir: top.reverseSort ? 'desc' : 'asc' };
}

/** 메타 바인딩(refType/refName) → 선택지 — CommonCode 는 메타 baked-in options(코드값→value·표시명→label),
 *  OptionSet 은 프론트 정적 세트. 비바인딩·미등록은 미지정(undefined). */
function resolveOptions(col: Pick<MenuColumn, 'refType' | 'refName' | 'options'>): Option[] | undefined {
  if (col.refType === 'CommonCode') {
    return col.options?.map((d) => ({ value: d.name, label: d.description }));
  }
  if (col.refType === 'OptionSet' && col.refName) return optionSet(col.refName);
  return undefined;
}

// 읽기 GridColumn 이 통합 GridColumn(types.ts)의 부분집합인지 컴파일 타임에 고정한다(런타임 비용 0).
// 호스트 통합 슬라이스가 두 모델을 하나로 합칠 때까지 형상이 어긋나지 않게 막는 가드다.
const _readColumnIsUnifiedSubset: UnifiedGridColumn = {} as GridColumn;
void _readColumnIsUnifiedSubset;

/** 셀 정렬: gridAlign 메타를 따르고, 미지정(null)이면 가운데가 기본이다(헤더는 항상 center, 셀만 이 값). */
function defaultAlign(col: Pick<MenuColumn, 'gridAlign'>): 'left' | 'center' | 'right' {
  return col.gridAlign ?? 'center';
}

/**
 * 그리드에 보일 컬럼만((gridRank ?? 0) > 0) 추려 표시 순서(gridRank asc)로 정렬한 렌더 모델을 만든다.
 * gridRank 가 null 이거나 0 이면 "그리드에서 제외"로 동일 취급한다(빌더 편집 그리드의 0=제외 규약과 일치).
 * 편집위젯 'hidden' 컬럼도 그리지 않는다 — gridRank/sortRank 메타는 살아 있어 정렬 기준(예: created_at
 * 기본 정렬)으로는 동작하되 헤더·셀은 안 그린다(백엔드 sortable 화이트리스트 영향 0).
 * 백엔드가 이미 gridRank 순으로 주지만, 프론트에서도 숨김 컬럼 제외·순서를 한 번 더 보장한다.
 * 자식 그리드 컬럼(menu_detail_columns)도 동형이라 같은 변환을 쓴다(소속 id 필드만 다름).
 */
export function toGridColumns(columns: Array<Omit<MenuColumn, 'menuId'>>): GridColumn[] {
  return columns
    .filter((c) => (c.gridRank ?? 0) > 0 && c.gridEditor !== 'hidden')
    .sort((a, b) => (a.gridRank ?? 0) - (b.gridRank ?? 0))
    .map((c) => ({
      id: c.id,
      key: c.name,
      header: c.label,
      hint: c.description ?? undefined,
      align: defaultAlign(c),
      width: c.gridWidth,
      // 모든 칼럼에 정렬 토글을 기본 제공한다(헤더 클릭=정렬 파라미터 토글). 정렬 허용 필드는 백엔드
      // 화이트리스트가 권위라, 미허용 필드를 정렬해도 서버가 무시한다(에러 아님).
      sortable: true,
      defaultSortDir: c.reverseSort ? 'desc' : 'asc',
      format: c.gridFormat,
      editor: c.gridEditor,
      colType: c.colType,
      gridRank: c.gridRank,
      sortRank: c.sortRank,
      defVal: c.defVal,
      ignoreOnSave: c.ignoreOnSave,
      options: resolveOptions(c),
      lookup: lookupSourceOf(c),
      refFieldMap: parseRefFieldMap(c.refFieldMap),
    }));
}

/**
 * 검색 가능한 한 컬럼의 위젯 명세 — 무엇을(label) 어떤 입력으로(widget) 어떤 URL 키(keys)로 보낼지.
 * keys 가 곧 백엔드 filterable 화이트리스트 키(컬럼별 URL 키)다 — like/eq=컬럼명, gte=컬럼명_gte 등.
 * 직렬화 가능한 키만 담는다(RSC→클라) — 검색폼이 widget 키로 레지스트리의 def 를 찾아 그린다.
 */
export interface SearchFilter {
  name: string; // 컬럼 데이터 필드명
  label: string; // 라벨(무엇을 검색하는지 보임)
  hint?: string; // 컬럼 설명(description) — 라벨 도움말 툴팁(없으면 미표시)
  widget: string; // 검색 위젯 타입 키(레지스트리 def 참조)
  op: string; // 연산자(like|eq|gte|lte|between|in) — URL 키·비교 의미 결정
  keys: string[]; // 이 컬럼이 만드는 URL 키(들). gte/lte 는 접미사, between 류는 2개.
  initValue: string | null; // 검색 초기값(searchInitVal)
  options?: Option[]; // select 류 선택지 — 메타 refType/refName 바인딩을 해석한 결과
  // 바인딩 이름(메타 ref_name) — 정적 해석(options)이 비었을 때 등록된 동적 소스(OptionSource) 룩업 키.
  refName: string | null;
  pending?: boolean; // 옵션 소스 미연결(미등록 바인딩) — 검색폼이 동적 소스 룩업 후에도 없으면 준비 중 안내로 그린다
  lookup?: LookupSource | null; // lookup 검색 위젯의 팝업 소스 — 편집 lookup 과 같은 참조 메타 해석 결과(미설정이면 위젯이 안내)
}

/** 이 검색 위젯 키가 지금 검색폼에 실제로 그려지는 위젯인지(미구현 키는 조회셋업이 경고로 안내). */
export function isImplementedWidget(searchEditor: string | null): boolean {
  return searchEditor !== null && hasFieldType(searchEditor) && fieldType(searchEditor).search !== undefined;
}

/** 검색 위젯 키+바인딩이 검색폼에 정상 노출되는지 진단 — 빌더 인라인 경고용.
 *  'ok'=정상 / 'noWidget'=위젯 없음·미구현 / 'noOptionSet'=옵션셋 위젯인데 바인딩이 없거나 미등록(런타임 "준비 중" 死박스). */
export function searchEditorIssue(
  searchEditor: string | null,
  refType: string | null,
  refName: string | null,
): 'ok' | 'noWidget' | 'noOptionSet' {
  if (!isImplementedWidget(searchEditor)) return 'noWidget';
  const search = fieldType(searchEditor).search!;
  if (search.optionSource) {
    // 공통코드 바인딩은 그룹명만 있으면 정상 — 선택지는 백엔드가 화면 메타에 bake-in 한다(빈 그룹=빈 선택지).
    if (refType === 'CommonCode') return refName ? 'ok' : 'noOptionSet';
    // 옵션셋 위젯(select 류)인데 바인딩이 없거나 정적·동적 어디에도 미등록이면 검색폼이 비거나 "준비 중" 死박스를 띄운다.
    if (!refName || (optionSet(refName) === undefined && !hasOptionSource(refName))) {
      return 'noOptionSet';
    }
  }
  return 'ok';
}

/**
 * 검색 가능 컬럼((searchRank ?? 0) > 0)을 search_rank 오름차순으로 추려 검색 위젯 명세로 만든다.
 * searchRank 가 null 이거나 0 이면 "검색에서 제외"로 동일 취급한다(빌더 편집 그리드의 0=제외 규약과 일치).
 * 검색 capability 가 등록된 위젯 키만 그리고, 그 외 키(미구현 위젯 등)는 건너뛴다.
 * 자식 그리드 컬럼(menu_detail_columns)도 동형이라 같은 변환을 쓴다(소속 id 필드만 다름).
 */
export function toSearchFilters(columns: Array<Omit<MenuColumn, 'menuId'>>): SearchFilter[] {
  return columns
    .filter((c) => (c.searchRank ?? 0) > 0)
    .sort((a, b) => (a.searchRank ?? 0) - (b.searchRank ?? 0))
    .map((c): SearchFilter | null => {
      if (!isImplementedWidget(c.searchEditor)) return null; // 미구현 위젯은 안 그린다
      const search = fieldType(c.searchEditor).search!;
      const op = c.searchOper ?? search.defaultOp;
      // 바인딩 해석 — 정적 옵션셋·baked-in 공통코드면 선택지를 싣고, 미등록 바인딩이면 준비 중으로 표시한다.
      const options = resolveOptions(c);
      return {
        name: c.name,
        label: c.label,
        hint: c.description ?? undefined,
        widget: c.searchEditor!,
        op,
        keys: search.urlKeys(c.name, op),
        initValue: c.searchInitVal,
        options,
        refName: c.refName,
        pending: c.refName !== null && options === undefined,
        lookup: lookupSourceOf(c),
      };
    })
    .filter((f): f is SearchFilter => f !== null);
}

/**
 * 셀의 타입 키 — 명시 편집기(gridEditor/editor)가 우선, 없으면 논리타입(colType)에서 파생한다
 * (string→text 등 별칭 해석은 레지스트리 소관). 모든 그리드가 기본 편집 가능한 근거 = 이 파생.
 */
export function typeKey(col: { editor?: string | null; colType?: string }): string | null {
  return col.editor ?? col.colType ?? null;
}

/**
 * 한 행의 셀 값들 → 커밋(저장) 와이어 값. 타입 def 에 commitValue 가 있는 컬럼만 역직렬화하고
 * (예: code-combo 가 number 컬럼의 코드값 '10'→10), 나머지 키는 셀 값 그대로 보낸다.
 * 마지막에 ignoreOnSave 컬럼 키를 payload 에서 뺀다(idField 는 면제) — 마스터·자식 저장이 공유하는 단일 지점.
 */
export function toWireValues(
  columns: Array<{ key: string; editor?: string | null; colType?: string; ignoreOnSave?: boolean }>,
  values: Record<string, unknown>,
  idField?: string,
): Record<string, unknown> {
  const wire = { ...values };
  for (const col of columns) {
    const commit = fieldType(typeKey(col)).commitValue;
    if (commit && col.key in values) {
      wire[col.key] = commit(values[col.key] as CellValue, { colType: col.colType });
    }
  }
  return omitIgnoredOnSave(columns, wire, idField);
}
