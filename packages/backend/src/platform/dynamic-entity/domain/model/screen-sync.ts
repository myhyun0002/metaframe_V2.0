import { ColType, EntityColumnDef, EntityDef } from './entity-def';

/**
 * 화면 동기화 산출 순수 함수 — "엔티티 메타 → menus/menu_columns/menu_buttons 행"을 결정하는 단 한 곳.
 *
 * 무엇: 엔티티 정의에서 화면 한 장(메뉴 행·컬럼 행·기본 CRUD 버튼 행)과 각 행의 표시 라벨을 만든다.
 * 역할: [동기화] 버튼이 이 산출물을 그대로 menus 에 옮겨 적는다(빌더 편집 우선 — 있으면 새 컬럼만 추가).
 *       표준 컬럼 노출 정책(식별/테넌트/감사=숨김·시각=읽기전용 표시)도 여기서 정한다.
 * 운영: I/O·프레임워크 의존 0 — ms 단위 단위 테스트 대상. 동기화 기본값 변경은 이 파일에서만 일어난다.
 */

// 동기화 화면의 기본 위치 — 설정 그룹 하위에 path /settings/{entity.name} 으로 선다.
// 위치·경로는 기본값일 뿐이다(생성 후 빌더에서 자유 이동 — 재동기화가 안 덮음).
export const SYNC_PARENT_PATH = '/settings';
export const SYNC_MENU_RANK = 10;

/** 엔티티 col_type → 화면 컬럼 colType(menu_columns 의 닫힌 타입 — text 는 string 으로 수렴). */
const MENU_COL_TYPE: Record<ColType, 'string' | 'number' | 'boolean' | 'date' | 'datetime'> = {
  string: 'string',
  text: 'string',
  number: 'number',
  boolean: 'boolean',
  date: 'date',
  datetime: 'datetime',
  // 배열은 표시(콤마로 이은 표시명)·원본 모두 문자열로 다룬다 — 배열 전용 표시는 별도 web 슬라이스.
  array: 'string',
  // 파일 참조도 셀 값(envelope)은 문자열 — 표시는 web file 필드타입(썸네일/링크)이 맡는다.
  file: 'string',
};

/** 엔티티 col_type → 기본 그리드 편집기(웹 필드 타입 레지스트리 키). */
const GRID_EDITOR: Record<ColType, string> = {
  string: 'text',
  text: 'textarea',
  number: 'number',
  boolean: 'boolean',
  date: 'date',
  datetime: 'datetime',
  // JSON 문자열 그대로 편집하는 기본 텍스트 편집기 — 배열 전용 편집기는 별도 web 슬라이스(§4.6).
  array: 'text',
  // 즉시 업로드 위젯(파일 다이얼로그·썸네일/링크) — web file 필드타입 키. 동기화가 이 키를 넣어
  // 빌더에서 file 콜타입을 고르면 그리드에 업로드 셀이 바로 선다(死메타 0).
  file: 'file',
};

/** 표준 컬럼 노출 정책 — 식별/테넌트/감사=그리드 숨김, 생성/수정 시각=읽기전용 표시. */
const STANDARD_EXPOSURE: Array<{
  name: string;
  label: string;
  colType: 'string' | 'number' | 'datetime';
  visible: boolean;
}> = [
  { name: 'id', label: 'ID', colType: 'string', visible: false },
  { name: 'domain_id', label: '테넌트', colType: 'number', visible: false },
  { name: 'created_at', label: '생성일시', colType: 'datetime', visible: true },
  { name: 'updated_at', label: '수정일시', colType: 'datetime', visible: true },
  { name: 'creator_id', label: '생성자', colType: 'string', visible: false },
  { name: 'updater_id', label: '수정자', colType: 'string', visible: false },
];

/** 동기화가 만들 메뉴 행 — 라벨은 메타가 아니라 용어 레지스트리로 들어간다(시드 컨벤션 동형). */
export interface SyncMenuSpec {
  name: string;
  path: string;
  menuType: 'SCREEN';
  template: 'grid';
  resourceUrl: string;
  gridSaveUrl: string;
  idField: string;
  pageSize: number;
  rank: number;
  visible: true;
  label: string;
}

/** 동기화가 만들 컬럼 행 한 개. */
export interface SyncColumnSpec {
  name: string;
  term: string;
  colType: 'string' | 'number' | 'boolean' | 'date' | 'datetime';
  // 컬럼 정의 자체 순서 — 비즈니스 컬럼은 엔티티 rank 순 1..N, 표준 컬럼은 그 뒤를 잇는다.
  rank: number;
  gridRank: number | null;
  gridEditor: string;
  searchRank: number | null;
  searchEditor: string | null;
  searchOper: string | null;
  // 엔티티 참조 해석(표시명) — entity_columns 참조 메타를 menu_columns 로 그대로 옮긴다. null=참조 아님.
  refEntity: string | null;
  refValueField: string | null;
  refDisplayField: string | null;
  label: string;
}

/** 동기화가 만들 기본 CRUD 버튼 행 한 개. */
export interface SyncButtonSpec {
  name: string;
  action: string;
  position: 'top-left' | 'top-right';
  style: string;
  icon: string;
  rank: number;
  label: string;
  // 이 버튼이 수행하는 데이터 동작 분류 — 화면 엔티티와 합쳐 {entity}:{action} 권한 키로 환원돼, 권한 없으면
  // 서버가 화면 메타에서 버튼을 제거한다(CrudPermissionGuard 와 이중). 데이터 그리드의 행추가=생성·저장=수정·삭제.
  permissionAction?: 'create' | 'update' | 'delete';
}

export interface SyncScreenPlan {
  menu: SyncMenuSpec;
  columns: SyncColumnSpec[];
  buttons: SyncButtonSpec[];
}

// 행 CRUD 가 동작하는 화면의 최소 버튼 묶음 — 행추가/삭제(좌상)·저장(우상). 시드 기본 버튼과 동형.
const DEFAULT_BUTTONS: SyncButtonSpec[] = [
  { name: 'add', action: 'add', position: 'top-left', style: 'primary', icon: 'plus', rank: 1, label: '행 추가', permissionAction: 'create' },
  { name: 'delete', action: 'delete', position: 'top-left', style: 'danger', icon: 'trash-2', rank: 2, label: '삭제', permissionAction: 'delete' },
  { name: 'save', action: 'save', position: 'top-right', style: 'primary', icon: 'save', rank: 1, label: '저장', permissionAction: 'update' },
];

/**
 * 엔티티 정의에서 화면 동기화 계획을 만든다.
 * 비즈니스 컬럼=rank 순 그리드 컬럼(문자열류는 like 검색 기본), 표준 컬럼=노출 정책 적용 —
 * mappedColumnNames(실제 매핑된 컬럼)에 있는 표준 컬럼만 만든다(편입 테이블의 부재 컬럼 무해).
 */
export function composeSyncScreen(
  def: EntityDef,
  columns: EntityColumnDef[],
  mappedColumnNames: string[],
): SyncScreenPlan {
  const business = [...columns].sort((a, b) => a.rank - b.rank);

  let searchRank = 0;
  const businessSpecs = business.map<SyncColumnSpec>((column, index) => {
    // 문자열류는 like 텍스트 검색을 기본으로 연다(파생 화이트리스트와 같은 규칙).
    const searchable = column.colType === 'string' || column.colType === 'text';
    if (searchable) searchRank += 1;
    return {
      name: column.name,
      term: column.term ?? `label.${column.name}`,
      colType: MENU_COL_TYPE[column.colType],
      // 정의 순서는 엔티티 컬럼 rank 순서를 그대로 잇는다(entity_columns.rank → menu_columns.rank).
      rank: index + 1,
      gridRank: index + 1,
      gridEditor: GRID_EDITOR[column.colType],
      searchRank: searchable ? searchRank : null,
      searchEditor: searchable ? 'text' : null,
      searchOper: searchable ? 'like' : null,
      // 참조 메타는 그대로 옮긴다 — 해석(표시·검색·정렬)은 실행기가 menu_columns 의 이 값으로 한다.
      refEntity: column.refEntity,
      refValueField: column.refValueField,
      refDisplayField: column.refDisplayField,
      label: column.description ?? column.name,
    };
  });

  // 표준 컬럼 — 실제 매핑된 것만(편입 테이블은 존재 컬럼만). 보이는 시각 컬럼은 비즈니스 컬럼 뒤에 둔다.
  const mapped = new Set(mappedColumnNames);
  let tailRank = businessSpecs.length;
  const standardSpecs = STANDARD_EXPOSURE.filter((spec) => mapped.has(spec.name)).map<SyncColumnSpec>(
    (spec, index) => {
      if (spec.visible) tailRank += 1;
      return {
        name: spec.name,
        term: `label.${spec.name}`,
        colType: spec.colType,
        // 정의 순서는 비즈니스 컬럼 뒤를 잇는다(숨김 표준 컬럼도 정의 순서는 가진다).
        rank: businessSpecs.length + index + 1,
        gridRank: spec.visible ? tailRank : null,
        gridEditor: 'readonly',
        searchRank: null,
        searchEditor: null,
        searchOper: null,
        // 표준 컬럼(식별·테넌트·감사·시각)은 참조가 아니다.
        refEntity: null,
        refValueField: null,
        refDisplayField: null,
        label: spec.label,
      };
    },
  );

  return {
    menu: {
      name: def.name,
      path: `${SYNC_PARENT_PATH}/${def.name}`,
      menuType: 'SCREEN',
      template: 'grid',
      resourceUrl: def.resourceUrl,
      gridSaveUrl: def.saveUrl,
      idField: def.idField,
      pageSize: 20,
      rank: SYNC_MENU_RANK,
      visible: true,
      label: def.description ?? def.name,
    },
    columns: [...businessSpecs, ...standardSpecs],
    buttons: DEFAULT_BUTTONS,
  };
}
