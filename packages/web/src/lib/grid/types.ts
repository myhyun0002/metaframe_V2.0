import type { CellValue, Option } from '@metaframe/web/lib/grid/field-types';
import type { LookupSource } from '@metaframe/web/lib/grid/lookup';
import type { GridRow } from '@metaframe/web/lib/api';

/**
 * 그리드 단일화 타입 계약 — 단일 Grid 호스트가 쓰는 통합 컬럼/행/쓰기 모델의 단일 출처.
 *
 * 역할: 모든 그리드 소비처(읽기 화면·빌더 셋업)가 공유하는 컬럼·행 형상을 정의한다 — 통합 GridColumn
 *  (표시 필드 + 편집 필드 흡수), 드래프트 행 봉투(GridRowEnvelope), 쓰기 계약(WriteContract).
 *  표시 전용 컬럼은 편집 필드를 비워 두고, 편집 컬럼만 editor/validate 등을 채운다.
 * 운영: 이 파일은 타입과 순수 변환 어댑터만 둔다(렌더·상태 없음). Grid(source='draft')는 GridColumn·
 *  GridRowEnvelope·WriteContract 를 직접 소비하고, toEnvelope 는 평면 읽기 행을 봉투로 감쌀 때 쓴다.
 */

/** 행 값 한 묶음 — 컬럼 key → 셀 값(편집 드래프트와 동일: text/number/select=문자열·boolean=불리언). */
export type RowValues = Record<string, CellValue>;

/**
 * 통합 그리드 컬럼 — 표시(읽기)와 편집 양쪽 필드를 한 모델에 합쳤다.
 * 표시 컬럼은 편집 필드(editor·validate·warn·hint)를 비워 두고, 편집 컬럼만 채운다.
 * 잠금(읽기 전용·키 잠금)은 별도 prop 없이 editor 키('readonly'·'key')의 필드 타입 def 가 정한다.
 * 읽기 GridColumn(columns.tsx)은 이 형상의 부분집합이고, 빌더 셋업은 이 모델을 직접 채운다.
 */
export interface GridColumn {
  // --- 식별·표시(읽기·편집 공통) ---
  key: string; // 데이터 필드명 — 행 값의 키이자 셀 좌표 식별
  header: string; // 헤더 라벨
  align?: 'left' | 'center' | 'right'; // 셀 정렬(미지정=가운데)
  width?: number | null; // px 너비(없으면 자동)
  hint?: string; // 헤더 아래 작은 설명(주로 편집 셋업 그리드)

  // --- 메타 식별·정렬·포맷(읽기 그리드 전용) ---
  id?: string; // menu_columns id — 헤더 재정렬 PATCH 대상
  sortable?: boolean; // 헤더 클릭 정렬 허용
  defaultSortDir?: 'asc' | 'desc'; // 첫 정렬 방향
  format?: string | null; // 읽기 포맷터 키(gridFormat)
  colType?: string; // 값 종류(string/number/...) — editor 없을 때 표시 타입 폴백
  defVal?: string | null; // 신규 행의 이 칸 기본값(메타 def_val — boolean 은 'true'/'false' 문자열)

  ignoreOnSave?: boolean; // true=표시·편집은 하되 저장 payload(created/updated 행값)에서 이 컬럼 키를 뺀다(행 식별 필드는 면제)

  // --- 편집(편집 그리드 전용·옵셔널) ---
  editor?: string | null; // 필드 타입 레지스트리 키 — 셀 렌더·편집 위젯·붙여넣기·잠금을 그 def 가 정한다
  options?: Option[]; // select 류 선택지
  lookup?: LookupSource | null; // lookup 위젯의 팝업 소스 — 참조 메타(refUrl/refEntity 등)를 해석한 결과
  refFieldMap?: Record<string, string> | null; // lookup 선택 시 다중 필드 채움의 명시 매핑(현재컬럼→팝업필드)

  // 같은 행의 다른 값에 따라 선택지가 달라지는 셀(예: 바인딩 종류에 따른 선택지 세트 목록). options 보다 우선.
  optionsFor?: (values: RowValues) => Option[];
  // 셀 값 검증 — 위반 메시지(없으면 null). siblings 로 같은 그리드 다른 행과 중복검사.
  validate?: (value: CellValue, row: GridRowEnvelope, siblings: GridRowEnvelope[]) => string | null;
  // 셀 경고 — 저장은 막지 않되 알려야 하는 상태(예: 미구현 검색 위젯). 항상 평가해 인라인으로 보인다.
  warn?: (value: CellValue, row: GridRowEnvelope, siblings: GridRowEnvelope[]) => string | null;
}

/**
 * 드래프트 행 봉투 — 읽기 행도 편집 행도 이 한 형상으로 감싸 분기를 없앤다.
 * 읽기 행은 origin=values·serverId=row[idField] 로 감싸 "수정 없는 드래프트"가 되고,
 * 편집 행은 clientId 로 신규/기존을 구분하며 origin 으로 dirty 를 판정한다.
 */
export interface GridRowEnvelope {
  clientId?: string; // 클라 행 식별자(React key). 읽기 봉투는 없을 수 있다
  serverId?: string; // 서버 행 id — 커밋 분류(created/updated)·키 잠금('key' 타입) 기준
  values: RowValues; // 현재 셀 값들
  origin?: RowValues; // 로드 시점 값(서버 시드 행). 없으면 신규 행 — 있으면 values 와 비교해 dirty 판정
  deleted?: boolean; // 삭제 표시(커밋 때 DELETE)
}

/**
 * 그리드 트리 모드 설정(옵셔널·비파괴 공개 표면) — 주어지면 평면 행을 parentIdField 계층으로 들여쓰기·
 * expand/collapse 토글로 렌더한다(read displayMode 전용). 미전달이면 기존 평면 그리드 100% 그대로다.
 * parentId 를 가진 어떤 계층 데이터(메뉴·카테고리·조직도 등)든 코드 0으로 트리 표현을 얻는 L1 자산이다.
 */
export interface TreeConfig {
  parentIdField: string; // 행 값에서 부모 식별자를 읽는 키(예: 'parentId'). 부모 식별자는 행 id 와 같은 값 공간이어야 한다
  idField?: string; // 행 자체 식별자를 읽는 값 키 — serverId 가 없는 행의 폴백(기본 'id')
  treeColumnKey?: string; // 토글·들여쓰기를 그릴 컬럼 키(미지정=첫 컬럼)
  defaultExpanded?: boolean; // 초기 전부 펼침(기본 true). false=전부 접힘
}

/** [저장] 시 호출측에 넘기는 분류된 변경분 — 호출측이 영속한다(생성·변경·삭제). */
export interface CommitPayload {
  created: GridRowEnvelope[];
  updated: GridRowEnvelope[];
  deleted: GridRowEnvelope[];
}

/**
 * 쓰기(영속) 계약 — 주어졌을 때만 [저장] 버튼·commit 이 켜진다. 편집·행추가/삭제 같은 그리드 기본기는
 * 계약과 무관하게 항상 켜져 있다 — 계약이 없으면 편집은 메모리에서만(휘발).
 */
export interface WriteContract {
  // 분류된 변경분을 영속·재조회한 뒤 서버 진실 봉투를 돌려준다(보류된 검증 위반 행은 호출측이 유지).
  commit: (payload: CommitPayload) => Promise<GridRowEnvelope[]>;
  newRow?: () => RowValues; // 빈 새 행 기본값(추가·붙여넣기 자동 행)
  reorder?: { field: string }; // 행 드래그 재정렬 — 드롭 시 이 필드에 1..N 재부여
}

/**
 * 읽기 평면 행 → 드래프트 봉투(순수). origin=values 로 감싸 "수정 없는 드래프트(기존 행)"가 되고, idField 값이
 * 있으면 serverId 로 박는다(커밋 분류·키 잠금용 — 없어도 origin 이 있어 기존 행으로 본다). 봉투 values 는
 * 원본 행을 얕게 복제해 호출측 행을 공유하지 않는다. 서버 소스 그리드가 한 페이지를 시드할 때 쓴다.
 */
export function toEnvelope(row: GridRow, idField: string): GridRowEnvelope {
  const values = { ...row } as RowValues;
  const id = row[idField];
  // 식별자가 문자열/숫자면 serverId 로 박아 기존 행으로 본다(없거나 비정상이면 미지정).
  const serverId = typeof id === 'string' ? id : typeof id === 'number' ? String(id) : undefined;
  return { serverId, values, origin: { ...values } };
}

/** 봉투에서 현재 값 묶음만 꺼낸다(봉투→평면 역변환). 읽기 셀 렌더가 평면 값을 기대할 때 쓴다. */
export function envelopeValues(envelope: GridRowEnvelope): RowValues {
  return envelope.values;
}

/**
 * 셀 값 → 커밋(저장) 와이어 값 역직렬화(순수). colType 이 직렬화 권위다 — number 면 숫자로 되돌리고
 * (빈값은 null=값 없음 확정), 그 외(string 등)는 셀 값 그대로 보낸다. code-combo 처럼 코드값을
 * 문자열로 들고 있는 타입의 commitValue 가 이 규칙 하나를 공유한다.
 */
export function deserializeByColType(value: CellValue, colType?: string | null): unknown {
  if (colType !== 'number') return value;
  const raw = String(value ?? '').trim();
  return raw === '' ? null : Number(raw);
}

/**
 * 저장 payload 에서 ignoreOnSave 컬럼 키를 빼고 돌려준다(순수). "표시·편집은 하되 저장 안 함"(읽기 전용
 * 표시·계산/조인 컬럼)을 와이어 직렬화 단계에서 실현한다 — 화면 동작 메타이지 서버 검증이 아니다.
 * 행 식별 필드(idField)는 ignoreOnSave 라도 면제한다(updated 분류·서버 식별에 필수 — 오설정 무해화).
 * 컬럼 목록에 없는 키는 그대로 보존한다. 제외 대상이 없으면 입력 값을 그대로(불필요한 복제 없이) 돌려준다.
 */
export function omitIgnoredOnSave(
  columns: Array<{ key: string; ignoreOnSave?: boolean }>,
  values: Record<string, unknown>,
  idField?: string,
): Record<string, unknown> {
  const omit = new Set(columns.filter((c) => c.ignoreOnSave && c.key !== idField).map((c) => c.key));
  if (omit.size === 0) return values;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!omit.has(key)) out[key] = value;
  }
  return out;
}
