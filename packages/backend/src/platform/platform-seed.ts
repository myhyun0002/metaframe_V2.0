import { INestApplicationContext, Logger } from '@nestjs/common';
import { termKey } from './domain/model/terminology';
import { NewCommonCodeDetail } from './domain/port/out/common-code-repository';
import {
  NewMenu,
  NewMenuButton,
  NewMenuColumn,
  NewMenuDetail,
  NewMenuDetailButton,
  NewMenuDetailColumn,
} from './domain/port/out/menu-repository';
import {
  GET_SCREEN_META_USE_CASE,
  GetScreenMetaUseCase,
} from './application/port/in/get-screen-meta.use-case';
import {
  LIST_COMMON_CODES_USE_CASE,
  ListCommonCodesUseCase,
} from './application/port/in/list-common-codes.use-case';
import {
  MANAGE_COMMON_CODES_USE_CASE,
  ManageCommonCodesUseCase,
} from './application/port/in/manage-common-codes.use-case';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from './application/port/in/manage-platform.use-case';
import {
  ENTITY_DEF_REPOSITORY,
  EntityDefRepository,
  NewEntityColumnDef,
  NewEntityDef,
} from './dynamic-entity/domain/port/out/entity-def-repository';
import {
  SYNC_ENTITY_SCREEN_USE_CASE,
  SyncEntityScreenUseCase,
} from './dynamic-entity/application/port/in/sync-entity-screen.use-case';
import {
  APPLY_ENTITY_DDL_USE_CASE,
  ApplyEntityDdlUseCase,
} from './dynamic-entity/application/port/in/apply-entity-ddl.use-case';

const logger = new Logger('PlatformSeed');

// 시드 정의는 메타 행 + 표시 라벨을 한곳에 둔다 — label 은 메타 컬럼이 아니라 용어 레지스트리로 들어간다.
// Spec 타입들은 공개 계약 — 소비 서비스가 자기 화면 시드를 같은 형태로 정의해 seedScreen 에 넘긴다.
export type MenuSpec = NewMenu & { label: string };
export type ColumnSpec = Omit<NewMenuColumn, 'menuId'> & { label: string };
export type ButtonSpec = Omit<NewMenuButton, 'menuId'> & { label: string };
// 상세(자식) 섹션 정의 — 섹션 행 + 자식 컬럼/버튼을 한 묶음으로 시드한다.
export type DetailSpec = Omit<NewMenuDetail, 'menuId'> & {
  columns: Array<Omit<NewMenuDetailColumn, 'menuDetailId'> & { label: string }>;
  buttons: Array<Omit<NewMenuDetailButton, 'menuDetailId'> & { label: string }>;
};

// 그리드 기본 버튼 묶음 — 행추가/삭제(좌상)·저장(우상)·내보내기(우하). 버튼은 전부 menu_buttons 메타로만
// 노출되므로, 화면마다 이 묶음에서 필요한 것만 골라 시드한다(메타에 없으면 그 버튼은 화면에 없다).
export const GRID_BUTTONS: Record<string, ButtonSpec> = {
  add: { name: 'add', label: '행 추가', action: 'add', position: 'top-left', style: 'primary', icon: 'plus', rank: 1 },
  delete: { name: 'delete', label: '삭제', action: 'delete', position: 'top-left', style: 'danger', icon: 'trash-2', rank: 2 },
  save: { name: 'save', label: '저장', action: 'save', position: 'top-right', style: 'primary', icon: 'save', rank: 1 },
  export: { name: 'export', label: '내보내기', action: 'export', position: 'bottom-right', style: 'default', icon: 'download', rank: 1 },
};

// 설정 그룹 — 메타로 관리되는 관리 화면들을 묶는 사이드바 컨테이너(자식: 메뉴 관리·공통코드 관리).
const SETTINGS_GROUP_MENU: MenuSpec = {
  name: 'settings',
  label: '설정',
  path: '/settings',
  menuType: 'MENU',
  icon: 'settings',
  rank: 6,
  visible: true,
};

// 메뉴 관리(빌더) 화면 — 전용 라우트(web settings/menus/page.tsx)가 렌더하는 손수 코딩 화면이지만,
// 사이드바 노출은 다른 화면과 똑같이 이 메뉴 행으로 한다(하드코딩 고정 링크 없음). 메타를 편집하는
// 화면이라 catch-all 엔진을 못 타는 것뿐이고(Next 가 명시 라우트를 우선 매칭), 트리·라우팅은 동일하다.
// template·resourceUrl 이 없는 이유: 화면 본체가 코드 고정이라 화면 엔진 메타가 필요 없다.
const MENUS_MENU: MenuSpec = {
  name: 'menus',
  label: '메뉴 관리',
  path: '/settings/menus',
  menuType: 'SCREEN',
  icon: 'list-tree',
  rank: 0,
  visible: true,
};

// 메뉴 관리 화면 버튼 — 캐시 초기화(DB 직접 변경을 화면에 반영). 손수 화면도 버튼은 메타로만 노출한다.
const MENUS_BUTTONS: ButtonSpec[] = [
  { name: 'cacheClear', label: '캐시 초기화', action: 'cache-clear', position: 'top-right', style: 'default', icon: 'refresh-cw', rank: 1 },
];

// 공통코드 관리 정식 화면 — menus+menu_details 행 insert 만으로 생성되는 master-detail 화면(손코딩 0).
// 좌(코드그룹 마스터)는 grid_save_url(그룹 bulk)로 그룹 자체를 추가/수정/삭제하고, 행 선택 → id 를
// 자식 search_url(:id)에 바인딩해 코드값을 조회·편집한다. 공통코드가 빌더 드롭다운을 데이터로 구동하므로
// 이 화면에서 추가한 코드값이 빌더에 바로 나타난다(self-hosting 자기참조).
const CODES_MENU: MenuSpec = {
  name: 'codes',
  label: '공통코드 관리',
  path: '/settings/codes',
  menuType: 'SCREEN',
  icon: 'tags',
  template: 'grid',
  resourceUrl: '/common-codes/grid',
  idField: 'id',
  pageSize: 20,
  rank: 1,
  visible: true,
  detailLayout: 'left-right',
  gridSaveUrl: '/common-codes/bulk',
};

// 마스터(코드그룹) 컬럼 — name 이 다른 화면과 겹쳐 라벨이 갈리므로 명시 용어 키(term)로 분리한다.
// name 은 'key'(저장 후 잠금) — 그룹 코드는 컬럼 메타 refName 이 참조하므로 저장 뒤 바꾸지 않는다.
const CODES_COLUMNS: ColumnSpec[] = [
  { name: 'name', term: 'label.codeGroup', label: '코드그룹', colType: 'string', gridEditor: 'key', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
  { name: 'description', term: 'label.codeGroupDesc', label: '설명', colType: 'string', gridRank: 2, gridAlign: 'left' },
  // 그룹 분류 묶음 — 선택지는 공통코드 BUNDLE(자기참조 도그푸딩: 코드값 행 추가가 곧 묶음 확장).
  { name: 'bundle', term: 'label.codeBundle', label: '묶음', colType: 'string', gridEditor: 'code-combo', gridRank: 3, gridAlign: 'center', refType: 'CommonCode', refName: 'BUNDLE' },
];

// 마스터(코드그룹) 버튼 — 행추가/삭제(좌상)·저장(우상). grid_save_url(그룹 bulk)이 영속 계약.
const CODES_BUTTONS: ButtonSpec[] = [GRID_BUTTONS.add, GRID_BUTTONS.delete, GRID_BUTTONS.save];

// 자식(코드값) 섹션 — search_url 은 그룹 상세(:id)에서 data_prop('details')로 행 배열을 뽑고,
// save_url 은 공통코드 bulk 계약을 그대로 쓴다. name 은 'key'(저장 후 잠금) 편집기.
// 자식도 마스터와 완전 동형 — 검색 설정(코드값·표시명 like)·버튼(행추가/삭제/저장) 전부 메타로 선언한다.
const CODES_DETAILS: DetailSpec[] = [
  {
    name: 'codeValues',
    searchUrl: '/common-codes/:id',
    dataProp: 'details',
    saveUrl: '/common-codes/:id/details',
    masterField: 'id',
    columns: [
      { name: 'name', term: 'label.codeValue', label: '코드값', colType: 'string', gridEditor: 'key', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
      { name: 'description', term: 'label.codeValueDesc', label: '표시명', colType: 'string', gridRank: 2, gridAlign: 'left', searchRank: 2, searchEditor: 'text', searchOper: 'like' },
      { name: 'rank', term: 'label.codeValueRank', label: '순서', colType: 'number', gridRank: 3, gridAlign: 'center' },
    ],
    buttons: [GRID_BUTTONS.add, GRID_BUTTONS.delete, GRID_BUTTONS.save],
  },
];

// 엔티티 관리 화면 — entities↔entity_columns 를 master-detail 메타 행만으로 관리한다(화면 코드 0).
// 좌(엔티티 마스터)는 grid_save_url(/entities/bulk)로 정의 자체를 CRUD 하고, 행 선택 → id 를 자식
// search_url(:id·dataProp 'columns')에 바인딩해 컬럼을 편집한다. [엔티티 생성/적용]·[화면 동기화]
// 버튼이 활성 행의 엔티티에 DDL 게이트·화면 생성을 실행한다(self-hosting 엔진의 조종석).
const ENTITIES_MENU: MenuSpec = {
  name: 'entities',
  label: '엔티티 관리',
  path: '/settings/entities',
  menuType: 'SCREEN',
  icon: 'database',
  template: 'grid',
  resourceUrl: '/entities/grid',
  idField: 'id',
  pageSize: 20,
  rank: 2,
  visible: true,
  detailLayout: 'left-right',
  gridSaveUrl: '/entities/bulk',
};

// 마스터(엔티티) 컬럼 — name 은 'key'(저장 후 잠금: /data 경로·동적 등록 키라 만든 뒤 안 바꾼다).
// REST 경로(resourceUrl)는 저장 시 name 에서 자동 파생되므로 읽기전용 표시만 한다.
const ENTITIES_COLUMNS: ColumnSpec[] = [
  { name: 'name', term: 'label.entityName', label: '엔티티명', colType: 'string', gridEditor: 'key', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
  { name: 'tableName', term: 'label.entityTable', label: '테이블명', colType: 'string', gridRank: 2, gridAlign: 'left', searchRank: 2, searchEditor: 'text', searchOper: 'like' },
  { name: 'description', term: 'label.entityDesc', label: '설명', colType: 'string', gridRank: 3, gridAlign: 'left' },
  { name: 'idType', term: 'label.entityIdType', label: 'ID 방식', colType: 'string', gridEditor: 'code-combo', gridRank: 4, gridAlign: 'center', refType: 'CommonCode', refName: 'ID_TYPE' },
  { name: 'clearPlatformCacheOnSave', term: 'label.entityCacheFlag', label: '저장 시 캐시 초기화', colType: 'boolean', gridEditor: 'boolean', gridRank: 5, gridAlign: 'center' },
  { name: 'resourceUrl', term: 'label.entityResource', label: '조회 경로', colType: 'string', gridEditor: 'readonly', gridRank: 6, gridAlign: 'left' },
];

// 마스터(엔티티) 버튼 — 행추가/삭제/저장 + DDL 적용·화면 동기화(둘 다 활성 행 대상·우상단).
const ENTITIES_BUTTONS: ButtonSpec[] = [
  GRID_BUTTONS.add,
  GRID_BUTTONS.delete,
  GRID_BUTTONS.save,
  { name: 'entityApply', label: '엔티티 생성/적용', action: 'entity-apply', position: 'top-right', style: 'primary', icon: 'database', rank: 2 },
  { name: 'entitySync', label: '화면 동기화', action: 'entity-sync', position: 'top-right', style: 'default', icon: 'layout-list', rank: 3 },
];

// 자식(컬럼 정의) 섹션 — 엔티티 상세(:id)의 dataProp 'columns' 로 행을 받고, 컬럼 bulk 로 저장한다.
// 값 종류는 ENTITY_FIELD_TYPE 코드그룹 code-combo(코드값=DB·표시=한국어).
const ENTITIES_DETAILS: DetailSpec[] = [
  {
    name: 'columns',
    searchUrl: '/entities/:id',
    dataProp: 'columns',
    saveUrl: '/entities/:id/columns',
    masterField: 'id',
    columns: [
      { name: 'name', term: 'label.entityColName', label: '컬럼명', colType: 'string', gridEditor: 'key', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
      { name: 'description', term: 'label.entityColDesc', label: '설명', colType: 'string', gridRank: 2, gridAlign: 'left' },
      { name: 'colType', term: 'label.entityColType', label: '값 종류', colType: 'string', gridEditor: 'code-combo', gridRank: 3, gridAlign: 'center', refType: 'CommonCode', refName: 'ENTITY_FIELD_TYPE' },
      { name: 'colSize', term: 'label.entityColSize', label: '길이', colType: 'number', gridRank: 4, gridAlign: 'right' },
      // def_val='true' — 새 컬럼 행은 'NULL 허용'이 기본으로 켜진다(기존 데이터 있는 테이블에 바로 추가 가능).
      { name: 'nullable', term: 'label.entityColNullable', label: 'NULL 허용', colType: 'boolean', gridEditor: 'boolean', gridRank: 5, gridAlign: 'center', defVal: 'true' },
      { name: 'pk', term: 'label.entityColPk', label: 'PK 표시', colType: 'boolean', gridEditor: 'boolean', gridRank: 6, gridAlign: 'center' },
      { name: 'rank', term: 'label.entityColRank', label: '순서', colType: 'number', gridRank: 7, gridAlign: 'center' },
      { name: 'uniqRank', term: 'label.entityColUniq', label: '유니크 묶음', colType: 'number', gridRank: 8, gridAlign: 'center' },
      { name: 'term', term: 'label.entityColTerm', label: '용어 키', colType: 'string', gridRank: 9, gridAlign: 'left' },
    ],
    buttons: [GRID_BUTTONS.add, GRID_BUTTONS.delete, GRID_BUTTONS.save],
  },
];

// 공통코드 시드 정의 — 그룹 머리 + 코드값들을 한곳에 둔다(공개 계약 — 서비스가 자기 그룹을 같은 형태로 추가).
export type CodeGroupSpec = {
  name: string;
  description: string;
  bundle?: string;
  details: NewCommonCodeDetail[];
};

// 빌더 드롭다운이 DB 열거하는 코드그룹들 — name=코드값(메타에 저장되는 값)·description=드롭다운 표시명.
// 코드값은 web field-types 레지스트리·grid-query 에 실제 구현된 것만 시드한다(노출되면 동작 보장 —
// code-combo·hidden 등 미구현 값은 그 구현이 합류할 때 코드값 행도 함께 추가한다).
// 더는 안 쓰는 코드그룹 — 시드가 발견하면 지운다(멱등). ICON: 아이콘 선택지=lucide 전체 동적 피커로
// 이전. CODE_BUNDLE: 묶음 그룹명을 BUNDLE 로 개명(사용자 정본 결정) — 옛 이름 그룹 잔재 정리.
const RETIRED_CODE_GROUPS = ['ICON', 'CODE_BUNDLE'];

const CODE_GROUPS: CodeGroupSpec[] = [
  {
    // 코드그룹의 분류 묶음(common_codes.bundle) — /settings/codes 마스터의 '묶음' 칸 선택지.
    // 코드값=묶음 키·표시명=한국어 분류. 새 묶음은 여기(또는 관리 화면)에서 코드값 행 추가로 늘린다.
    name: 'BUNDLE',
    description: '코드그룹 묶음',
    bundle: 'platform',
    details: [
      // platform: 플랫폼 자기 자신의 메타 그룹(BUNDLE 등) — 백필 값이라 코드값 행도 함께 둔다.
      { name: 'platform', description: '플랫폼', rank: 5 },
      { name: 'system', description: '시스템', rank: 10 },
      { name: 'demo', description: '데모', rank: 20 },
    ],
  },
  {
    name: 'ALIGNMENT',
    description: '그리드 셀 가로 정렬',
    bundle: 'system',
    details: [
      { name: 'left', description: '왼쪽', rank: 10 },
      { name: 'center', description: '가운데', rank: 20 },
      { name: 'right', description: '오른쪽', rank: 30 },
    ],
  },
  {
    // 컬럼 값 종류(colType) — 셀 직렬화·기본 편집기 파생의 권위.
    name: 'ENTITY_FIELD_TYPE',
    description: '컬럼 값 종류',
    bundle: 'system',
    details: [
      { name: 'string', description: '문자열', rank: 10 },
      // 길이 제한 없는 긴 글(PG text) — 동적 엔티티 컬럼 정의용.
      { name: 'text', description: '텍스트(긴 글)', rank: 15 },
      { name: 'number', description: '숫자', rank: 20 },
      { name: 'boolean', description: '불리언', rank: 30 },
      { name: 'date', description: '날짜', rank: 40 },
      { name: 'datetime', description: '일시', rank: 50 },
      // PG text 에 JSON 문자열 배열을 담는 다값 컬럼 — 참조 배열 표시·EXISTS 검색의 판별 토큰.
      { name: 'array', description: '배열(다값 참조)', rank: 60 },
      // PG text 에 파일 참조 envelope(JSON)를 담는 컬럼 — 그리드 셀이 즉시 업로드 위젯·썸네일/다운로드 링크가 된다.
      { name: 'file', description: '파일(업로드)', rank: 70 },
    ],
  },
  {
    // 동적 엔티티의 행 식별자(id) 생성 방식(entities.id_type) — 엔진의 표준 컬럼 합성이 해석한다.
    name: 'ID_TYPE',
    description: '엔티티 ID 생성 방식',
    bundle: 'system',
    details: [
      { name: 'uuid', description: 'UUID(앱 생성)', rank: 10 },
      { name: 'bigint', description: '정수 자동증가', rank: 20 },
    ],
  },
  {
    // 그리드 셀 편집 위젯(gridEditor) — web field-types 의 편집/표시 def 키.
    name: 'GRID_COLUMN_EDITOR',
    description: '그리드 셀 편집 위젯',
    bundle: 'system',
    details: [
      { name: 'readonly', description: '읽기 전용', rank: 10 },
      { name: 'key', description: '키(저장 후 잠금)', rank: 20 },
      { name: 'text', description: '텍스트', rank: 30 },
      { name: 'number', description: '숫자', rank: 40 },
      { name: 'boolean', description: '체크박스', rank: 50 },
      { name: 'radio', description: '단일 선택(라디오)', rank: 55 },
      { name: 'date', description: '날짜', rank: 60 },
      { name: 'datetime', description: '일시', rank: 70 },
      { name: 'textarea', description: '여러 줄 텍스트', rank: 80 },
      { name: 'select', description: '선택(드롭다운)', rank: 90 },
      { name: 'code-combo', description: '코드 선택(공통코드)', rank: 100 },
      { name: 'icon-combo', description: '아이콘 선택(미리보기)', rank: 110 },
      // 표시 전용 위젯 — 읽기 셀만 그리고 편집은 없다(빌더가 표시 렌더를 고를 수 있게).
      { name: 'badge', description: '배지', rank: 112 },
      { name: 'tag', description: '태그', rank: 114 },
      { name: 'link', description: '링크', rank: 116 },
      { name: 'image', description: '이미지(썸네일)', rank: 118 },
      // 파일 업로드 — 셀이 즉시 업로드 모달·썸네일/다운로드 링크가 된다(envelope 저장).
      { name: 'file', description: '파일(업로드)', rank: 119 },
      // 배열 다값 — 원소를 칩으로 그리고 편집은 JSON 텍스트.
      { name: 'array', description: '배열(다값)', rank: 121 },
      // 편집 저장형 범위 — 한 컬럼에 시작~끝 두 값을 JSON envelope 으로 담는다(검색 전용 범위 위젯과 별개).
      { name: 'numberRangePair', description: '숫자 범위(편집)', rank: 123 },
      { name: 'dateRangePair', description: '날짜 범위(편집)', rank: 125 },
      { name: 'dateTimeRangePair', description: '일시 범위(편집)', rank: 127 },
      // 참조 팝업에서 값 선택 — 참조 메타(refEntity/refUrl)로 공통 lookup 그리드를 띄운다.
      { name: 'lookup', description: '참조 선택(팝업)', rank: 129 },
      // 화면에 안 그리는 컬럼(메타·정렬 기준은 유지) — 예: created_at 을 기본 정렬로만 쓸 때.
      { name: 'hidden', description: '숨김', rank: 130 },
    ],
  },
  {
    // 검색 폼 위젯(searchEditor) — web field-types 의 검색 def 키.
    name: 'SEARCH_FIELD_EDITOR',
    description: '검색 폼 위젯',
    bundle: 'system',
    details: [
      { name: 'text', description: '텍스트', rank: 10 },
      // 여러 줄 텍스트 — 검색은 text 와 같은 like 규칙(편집 위젯만 textarea).
      { name: 'textarea', description: '여러 줄 텍스트', rank: 15 },
      { name: 'number', description: '숫자', rank: 20 },
      { name: 'range', description: '숫자 범위', rank: 30 },
      { name: 'date', description: '날짜', rank: 40 },
      // 날짜+시각 검색 — 날짜(YYYY-MM-DD) 단위로 거른다(date 위젯 공유).
      { name: 'datetime', description: '일시', rank: 45 },
      { name: 'dateRange', description: '날짜 범위', rank: 50 },
      { name: 'boolean', description: '불리언', rank: 60 },
      { name: 'select', description: '선택(드롭다운)', rank: 70 },
      { name: 'multiSelect', description: '다중 선택', rank: 80 },
      { name: 'code-combo', description: '코드 선택(공통코드)', rank: 90 },
      // 참조 찾기(팝업) — 편집 lookup 과 같은 공통 팝업으로 검색칸에서 값을 고른다(컬럼 ref* 가 소스).
      { name: 'lookup', description: '참조 찾기(팝업)', rank: 95 },
    ],
  },
  {
    // 검색 연산자(searchOper) — grid-query 가 해석하는 비교 방식.
    name: 'SEARCH_OPER',
    description: '검색 연산자',
    bundle: 'system',
    details: [
      { name: 'like', description: '포함(like)', rank: 10 },
      { name: 'eq', description: '일치(eq)', rank: 20 },
      { name: 'gte', description: '이상(gte)', rank: 30 },
      { name: 'lte', description: '이하(lte)', rank: 40 },
      { name: 'between', description: '범위(between)', rank: 50 },
      // 범위 밖(notBetween) — between 의 여집합(시작~끝 구간을 제외).
      { name: 'notBetween', description: '범위 밖(notBetween)', rank: 55 },
      { name: 'in', description: '목록 포함(in)', rank: 60 },
    ],
  },
  {
    // master-detail 화면의 마스터↔자식 배치(detail_layout) — 소비처는 Phase B 엔진.
    name: 'VIEW_LAYOUT',
    description: '마스터-디테일 배치',
    bundle: 'system',
    details: [
      { name: 'left-right', description: '좌우 배치', rank: 10 },
      { name: 'top-bottom', description: '상하 배치', rank: 20 },
    ],
  },
  {
    // 버튼 4분면 위치(menu_buttons/menu_detail_buttons.position) — 그리드 묶음 기준 상/하 × 좌/우.
    name: 'BUTTON_POSITION',
    description: '버튼 위치(4분면)',
    bundle: 'system',
    details: [
      { name: 'top-left', description: '좌측 상단', rank: 10 },
      { name: 'top-right', description: '우측 상단', rank: 20 },
      { name: 'bottom-left', description: '좌측 하단', rank: 30 },
      { name: 'bottom-right', description: '우측 하단', rank: 40 },
    ],
  },
  {
    // 버튼 동작(menu_buttons/menu_detail_buttons.action) — 목록은 여기(DB)·실제 동작은 프론트 핸들러
    // 레지스트리(buttons.ts). 핸들러 없는 코드값(custom)은 빌더가 노출 안 한다(동작 없는 버튼 금지).
    name: 'BUTTON_ACTION',
    description: '버튼 동작',
    bundle: 'system',
    details: [
      { name: 'add', description: '행 추가', rank: 10 },
      { name: 'delete', description: '선택 삭제', rank: 20 },
      { name: 'save', description: '저장', rank: 30 },
      { name: 'refresh', description: '새로고침', rank: 40 },
      { name: 'export', description: '내보내기(CSV)', rank: 50 },
      { name: 'cache-clear', description: '캐시 초기화', rank: 60 },
      // 엔티티 self-hosting 엔진 — 활성 행의 엔티티에 DDL 게이트/화면 동기화를 실행한다.
      { name: 'entity-apply', description: '엔티티 생성/적용(DDL)', rank: 62 },
      { name: 'entity-sync', description: '화면 동기화', rank: 64 },
      { name: 'custom', description: '커스텀(핸들러 별도)', rank: 70 },
    ],
  },
  {
    // 버튼 시각 스타일(menu_buttons/menu_detail_buttons.style) — 코드값→shadcn variant 매핑은 프론트 코드.
    name: 'BUTTON_STYLE',
    description: '버튼 스타일',
    bundle: 'system',
    details: [
      { name: 'primary', description: '강조(포인트 채움)', rank: 10 },
      { name: 'default', description: '기본(중립)', rank: 20 },
      { name: 'danger', description: '위험(빨강)', rank: 30 },
    ],
  },
  {
    // 내장 화면 템플릿(menus.template) — 목록은 여기(DB)·키→컴포넌트 매핑은 template-registry(코드).
    // 레지스트리에 없는 코드값은 빌더가 노출 안 한다(렌더 불가 선택지 금지).
    name: 'SCREEN_TEMPLATE',
    description: '내장 화면 템플릿',
    bundle: 'system',
    details: [{ name: 'grid', description: '그리드(표)', rank: 10 }],
  },
  {
    // 잡 주기 종류(jobs.schedule_type) — 잡 스케줄러 화면 코드콤보의 선택지. 코드값마다 등록 전략
    // (ScheduleStrategy) 구현체가 하나씩 있다(死메타0 — 전략 없는 종류는 시드하지 않는다).
    name: 'SCHEDULE_TYPE',
    description: '잡 주기 종류',
    bundle: 'system',
    details: [
      { name: 'CRON', description: 'Cron(식)', rank: 10 },
      { name: 'FIXED_RATE', description: '고정 간격(ms)', rank: 20 },
      { name: 'FIXED_DELAY', description: '완료 후 지연(ms)', rank: 30 },
      { name: 'INITIAL_DELAY', description: '1회 지연 실행(ms)', rank: 40 },
    ],
  },
  {
    // 용어 분류(terminologies.category) — /settings/terms 분류 칸의 code-combo 바인딩용.
    // 코드값=백엔드 TermCategory 전수(menu/label/button) — 분류가 늘면 여기 코드값 행도 함께 추가한다.
    name: 'TERMINOLOGY_CATEGORY',
    description: '용어 분류',
    bundle: 'system',
    details: [
      { name: 'menu', description: '메뉴', rank: 10 },
      { name: 'label', description: '라벨', rank: 20 },
      { name: 'button', description: '버튼', rank: 30 },
    ],
  },
];

/**
 * 공통코드 그룹들을 멱등하게 시드한다 — 그룹은 name 으로 찾아 없으면 만들고, 코드값은 name 기준으로
 * 갱신 또는 추가한다(정의에 없는 코드값은 남겨 둔다 — 관리 화면에서 추가한 코드를 시드가 안 지움).
 * 여러 번 돌려도 중복이 안 쌓인다. 프레임워크 기본 그룹에 더해 소비 서비스가 자기 그룹을
 * extraGroups 로 합류시킨다(같은 멱등 규칙).
 */
export async function seedCommonCodes(
  app: INestApplicationContext,
  extraGroups: CodeGroupSpec[] = [],
): Promise<void> {
  const list = app.get<ListCommonCodesUseCase>(LIST_COMMON_CODES_USE_CASE);
  const manage = app.get<ManageCommonCodesUseCase>(MANAGE_COMMON_CODES_USE_CASE);

  for (const spec of [...CODE_GROUPS, ...extraGroups]) {
    const { details, ...groupRow } = spec;
    const groups = await list.listGroups();
    const existing = groups.find((group) => group.name === spec.name);
    // 그룹 머리: 있으면 설명·묶음을 정의로 수렴, 없으면 생성.
    const groupId = existing
      ? (await manage.updateGroup(existing.id, groupRow))!.id
      : (await manage.createGroup(groupRow)).id;

    // 코드값: name 기준 수렴 upsert — 있으면 갱신, 없으면 생성(bulk 한 번).
    const current = (await list.getGroup(groupId))?.details ?? [];
    const byName = new Map(current.map((detail) => [detail.name, detail.id]));
    await manage.saveDetails(groupId, {
      created: details.filter((detail) => !byName.has(detail.name)),
      updated: details
        .filter((detail) => byName.has(detail.name))
        .map((detail) => ({ id: byName.get(detail.name)!, patch: detail })),
      deleted: [],
    });
    logger.log(`공통코드 시드 완료 (${spec.name}: 코드값 ${details.length})`);
  }

  // 폐기 그룹 정리 — 정의에서 빠진 그룹은 원래 보존하지만(관리 화면에서 추가한 그룹 보호), 여기 명시된
  // 그룹은 플랫폼이 더 안 쓰므로 지운다(사유는 RETIRED_CODE_GROUPS 정의 주석).
  for (const name of RETIRED_CODE_GROUPS) {
    const retired = (await list.listGroups()).find((group) => group.name === name);
    if (!retired) continue;
    await manage.deleteGroup(retired.id);
    logger.log(`폐기 코드그룹 삭제 (${name})`);
  }
}

/**
 * 한 화면(메뉴+컬럼+버튼)을 멱등하게 시드한다 — 코드 정의를 메타+용어의 권위로 수렴시키는 공용 헬퍼.
 *
 * 멱등(수렴 upsert): 메뉴가 있으면 그 id 재사용, 컬럼은 name 기준·버튼은 name 기준으로 갱신 또는 추가하고,
 * 정의에 없는 버튼은 삭제한다. 각 라벨(label)은 용어 레지스트리(menu/label/button.{name})로 upsert 한다 —
 * 메타 행에는 label 을 안 넣고 name 만 넣는다(라벨 단일 출처=terminologies). 여러 번 돌려도 중복이 안 쌓인다.
 * (컬럼은 화면별로 이름이 안정적이라 삭제까지는 안 한다 — 필요해지면 그때.)
 */
export async function seedScreen(
  app: INestApplicationContext,
  menu: MenuSpec,
  columns: ColumnSpec[],
  buttons: ButtonSpec[],
  details: DetailSpec[] = [],
): Promise<string> {
  const getScreen = app.get<GetScreenMetaUseCase>(GET_SCREEN_META_USE_CASE);
  const manage = app.get<ManagePlatformUseCase>(MANAGE_PLATFORM_USE_CASE);

  const { label: menuLabel, ...menuRow } = menu;
  const existing = await getScreen.execute(menu.path);
  const menuId = existing?.menu.id ?? (await manage.createMenu(menuRow)).id;
  await manage.setTerminology('menu', menu.name, menuLabel);

  // 라벨 텍스트는 그 컬럼의 유효 용어 키 뒷부분으로 upsert 한다 — 명시 term 컬럼은 그 키로 갈라져
  // 같은 name 의 다른 화면 컬럼과 라벨이 안 섞인다('label.xxx' → 'xxx'). term 이 비면 관례 키와 동일.
  const putColumnLabel = (term: string | null | undefined, name: string, label: string) =>
    manage.setTerminology('label', (term ?? termKey('label', name)).replace(/^label\./, ''), label);

  const byColumnName = new Map((existing?.columns ?? []).map((column) => [column.name, column.id]));
  for (const [index, column] of columns.entries()) {
    // term 은 명시 키로 기록한다 — 스펙이 안 줬으면 관례 키 label.{name} 을 박아 넣는다(해석 폴백에 안 기댐).
    // rank(정의 순서)도 스펙이 안 줬으면 정의 배열 순서(1..N)로 백필한다 — 빌더 컬럼셋업 행 순서의 권위.
    const { label, ...row } = { term: termKey('label', column.name), rank: index + 1, ...column };
    await putColumnLabel(row.term, column.name, label);
    const id = byColumnName.get(column.name);
    if (id) await manage.updateColumn(id, row);
    else await manage.createColumn({ ...row, menuId });
  }

  // 상세(자식) 섹션 — 섹션은 name 기준, 그 컬럼·버튼도 name 기준으로 수렴 upsert 한다(멱등).
  const byDetailName = new Map(
    (existing?.details ?? []).map((section) => [section.detail.name, section]),
  );
  for (const spec of details) {
    const { columns: detailColumns, buttons: detailButtons, ...detailRow } = spec;
    const current = byDetailName.get(spec.name);
    const detailId = current
      ? (await manage.updateDetail(current.detail.id, detailRow))!.id
      : (await manage.createDetail({ ...detailRow, menuId })).id;

    const byName = new Map((current?.columns ?? []).map((column) => [column.name, column.id]));
    for (const [index, column] of detailColumns.entries()) {
      // 마스터 컬럼과 동형 — rank(정의 순서)는 스펙이 안 줬으면 정의 배열 순서로 백필.
      const { label, ...row } = { term: termKey('label', column.name), rank: index + 1, ...column };
      await putColumnLabel(row.term, column.name, label);
      const id = byName.get(column.name);
      if (id) await manage.updateDetailColumn(id, row);
      else await manage.createDetailColumn({ ...row, menuDetailId: detailId });
    }

    const byButton = new Map((current?.buttons ?? []).map((button) => [button.name, button.id]));
    for (const button of detailButtons) {
      const { label, ...row } = button;
      await manage.setTerminology('button', button.name, label);
      const id = byButton.get(button.name);
      if (id) await manage.updateDetailButton(id, row);
      else await manage.createDetailButton({ ...row, menuDetailId: detailId });
    }
  }

  const byButtonName = new Map((existing?.buttons ?? []).map((button) => [button.name, button.id]));
  for (const button of buttons) {
    const { label, ...row } = button;
    await manage.setTerminology('button', button.name, label);
    const id = byButtonName.get(button.name);
    if (id) await manage.updateButton(id, row);
    else await manage.createButton({ ...row, menuId });
  }
  // 정의에 없는 버튼은 지워 시드를 권위로 수렴시킨다(예: 메타→내장으로 옮긴 옛 버튼 정리).
  const desiredNames = new Set(buttons.map((button) => button.name));
  for (const button of existing?.buttons ?? []) {
    if (!desiredNames.has(button.name)) await manage.deleteButton(button.id);
  }

  logger.log(
    `화면 시드 완료 (${menu.path}: 메뉴 1, 컬럼 ${columns.length}, 버튼 ${buttons.length}, 상세 ${details.length})`,
  );
  // 만든/찾은 메뉴 id 를 돌려준다 — 호출자가 자식 메뉴의 parentId 로 쓸 수 있게(그룹 메뉴 하위 묶기).
  return menuId;
}

/**
 * 폐기 화면 경로들을 발견하면 메뉴와 부속 행 전부를 지운다(멱등 — 없으면 통과).
 * 메뉴 행만 지우면 컬럼·버튼·상세가 고아로 남으므로(모듈 간 ID 참조·FK 없음) 부속을 먼저 지운다.
 * 어떤 경로를 폐기하는지는 소비 서비스의 시드가 결정해 인자로 넘긴다(자식 경로를 그룹보다 먼저).
 */
export async function cleanupRetiredScreens(
  app: INestApplicationContext,
  retiredPaths: string[],
): Promise<void> {
  const getScreen = app.get<GetScreenMetaUseCase>(GET_SCREEN_META_USE_CASE);
  const manage = app.get<ManagePlatformUseCase>(MANAGE_PLATFORM_USE_CASE);

  for (const path of retiredPaths) {
    const existing = await getScreen.execute(path);
    if (!existing) continue;
    for (const column of existing.columns) await manage.deleteColumn(column.id);
    for (const button of existing.buttons) await manage.deleteButton(button.id);
    for (const section of existing.details) await manage.deleteDetail(section.detail.id);
    await manage.deleteMenu(existing.menu.id);
    logger.log(`폐기 화면 삭제 (${path})`);
  }
}

/**
 * 설정 그룹 + 메뉴 관리(빌더) + 공통코드 관리 + 엔티티 관리 화면을 멱등하게 시드한다.
 * 메뉴 관리는 전용 라우트 화면이라 메뉴 행만으로 트리에 노출되고, 공통코드·엔티티 관리는 master-detail
 * 엔진 위의 메타 화면이다 — 화면 코드 0: menus+menu_details 행만으로 좌(마스터)↔우(자식) 관리 화면이
 * 생기고(self-hosting), 엔티티 관리에서 정의한 엔티티는 [생성/적용]·[동기화] 버튼으로 풀스택이 된다.
 */
export async function seedSettingsScreens(app: INestApplicationContext): Promise<void> {
  const getScreen = app.get<GetScreenMetaUseCase>(GET_SCREEN_META_USE_CASE);

  await seedScreen(app, SETTINGS_GROUP_MENU, [], []);
  const group = await getScreen.execute(SETTINGS_GROUP_MENU.path);
  const parentId = group?.menu.id;

  await seedScreen(app, { ...MENUS_MENU, parentId }, [], MENUS_BUTTONS);
  await seedScreen(app, { ...CODES_MENU, parentId }, CODES_COLUMNS, CODES_BUTTONS, CODES_DETAILS);
  await seedScreen(app, { ...ENTITIES_MENU, parentId }, ENTITIES_COLUMNS, ENTITIES_BUTTONS, ENTITIES_DETAILS);
}

// terminology 편입(adopt) 엔티티 정의 — 이미 존재하는 terminologies 테이블을 제네릭 엔진에 등록해
// 화면만 코드 0 으로 얻는다. 비즈니스 컬럼=실존 컬럼과 동형(varchar 무제한·uniq 미선언=기존 인덱스
// 미러링에 맡김 → 편입 DDL 0). 저장 시 platform 캐시 전체 무효화(라벨이 화면 메타에 baked-in).
const TERMS_ENTITY = {
  name: 'terms',
  tableName: 'terminologies',
  description: '용어 관리',
  resourceUrl: '/data/terms',
  saveUrl: '/data/terms/bulk',
  idField: 'id',
  idType: 'uuid' as const,
  clearPlatformCacheOnSave: true,
};

const TERMS_COLUMNS: NewEntityColumnDef[] = [
  { name: 'category', description: '분류', colType: 'string', nullable: false, rank: 1, term: 'label.termCategory' },
  { name: 'name', description: '용어 키', colType: 'string', nullable: false, rank: 2, term: 'label.termName' },
  { name: 'locale', description: '언어', colType: 'string', nullable: false, rank: 3, term: 'label.termLocale' },
  { name: 'value', description: '표시값', colType: 'string', nullable: false, rank: 4, term: 'label.termValue' },
];

/**
 * 동적 엔티티 메타를 멱등하게 시드한다 — terminology 편입(adopt) 행. 엔티티는 name 으로 찾아 없으면
 * 만들고, 컬럼은 name 기준 수렴 upsert 한다(관리 화면에서 추가한 컬럼은 안 지움). 화면(/settings/terms)은
 * 손으로 시드하지 않고 [동기화]와 같은 유스케이스(sync)를 멱등 호출해 만든다 — 화면 산출 로직 단일 출처.
 * sync 는 빌더 편집 우선(있으면 새 컬럼만 추가)이라 깨끗한 재시드 후에도 화면이 늘 존재하고 중복이 안 쌓인다.
 */
export async function seedDynamicEntities(app: INestApplicationContext): Promise<void> {
  const defs = app.get<EntityDefRepository>(ENTITY_DEF_REPOSITORY);

  const existing = await defs.findByName(TERMS_ENTITY.name);
  if (existing) {
    await defs.applyEntityChanges({ created: [], updated: [{ id: existing.id, patch: TERMS_ENTITY }], deleted: [] });
  } else {
    await defs.applyEntityChanges({ created: [TERMS_ENTITY], updated: [], deleted: [] });
  }
  const entity = existing ?? (await defs.findByName(TERMS_ENTITY.name))!;

  // 컬럼: name 기준 수렴 upsert — 있으면 갱신, 없으면 생성(bulk 한 번).
  const current = await defs.findColumns(entity.id);
  const byName = new Map(current.map((column) => [column.name, column.id]));
  await defs.applyColumnChanges(entity.id, {
    created: TERMS_COLUMNS.filter((column) => !byName.has(column.name)),
    updated: TERMS_COLUMNS.filter((column) => byName.has(column.name)).map((column) => ({
      id: byName.get(column.name)!,
      patch: column,
    })),
    deleted: [],
  });
  // 관리 화면 생성 — [동기화] 버튼과 같은 유스케이스를 그대로 호출한다(멱등 — 기존 행·버튼·라벨 불변).
  const sync = app.get<SyncEntityScreenUseCase>(SYNC_ENTITY_SCREEN_USE_CASE);
  const result = await sync.sync(entity.id);
  logger.log(
    `동적 엔티티 시드 완료 (${TERMS_ENTITY.name}: 컬럼 ${TERMS_COLUMNS.length} — terminology 편입` +
      `, 화면 동기화 ${result ? `${result.path}(메뉴 ${result.createdMenu ? '생성' : '유지'}·컬럼 +${result.createdColumns})` : '실패'})`,
  );
}

/** 일반 데이터 엔티티 1건의 시드 입력 — 정의 + 컬럼 목록(둘 다 핵심 필드만, 나머지는 기본값). */
export interface EntitySeedSpec {
  entity: NewEntityDef;
  columns: NewEntityColumnDef[];
}

// 외부에서 adopt 컬럼을 정의할 때 쓰는 타입 재노출 — 다른 모듈이 dynamic-entity 내부 경로를 직접 import
// 하지 않고(경계 규칙) 이 헬퍼와 타입만으로 코드 소유 테이블을 편입하게 한다.
export type { NewEntityColumnDef, NewEntityDef } from './dynamic-entity/domain/port/out/entity-def-repository';

/**
 * 코드 소유 테이블을 제네릭 엔진에 편입(adopt)한다 — entity_defs/entity_columns 메타만 멱등 upsert(DDL 0).
 *
 * 무엇: seedDynamicEntities(terminology)의 편입 부분을 일반화한 헬퍼. 화면은 만들지 않는다 — 호출자가
 *       seedScreen 으로 자기 컬럼 구성(코드콤보·토글·버튼 등)을 시드한다. 테이블은 이미 코드가 소유하므로
 *       (TypeORM synchronize 생성) DDL 게이트를 타지 않는다.
 * 역할: jobs 처럼 StandardOrmEntity 를 상속한 코드 소유 테이블이 /data/:entity 표준 그리드 경로를 그대로
 *       타게 한다 — 표준 컬럼(id·domain_id·감사)은 엔진이 실존 컬럼만 자동 매핑하고 insert 가 채운다.
 * 운영: 부팅 컨텍스트에서 호출한다. 엔티티는 name 기준, 컬럼은 name 기준 수렴 upsert(관리 화면 추가분 보존).
 */
export async function seedAdoptEntity(app: INestApplicationContext, spec: EntitySeedSpec): Promise<void> {
  const defs = app.get<EntityDefRepository>(ENTITY_DEF_REPOSITORY);

  const existing = await defs.findByName(spec.entity.name);
  if (existing) {
    await defs.applyEntityChanges({ created: [], updated: [{ id: existing.id, patch: spec.entity }], deleted: [] });
  } else {
    await defs.applyEntityChanges({ created: [spec.entity], updated: [], deleted: [] });
  }
  const entity = existing ?? (await defs.findByName(spec.entity.name))!;

  const current = await defs.findColumns(entity.id);
  const byName = new Map(current.map((column) => [column.name, column.id]));
  await defs.applyColumnChanges(entity.id, {
    created: spec.columns.filter((column) => !byName.has(column.name)),
    updated: spec.columns
      .filter((column) => byName.has(column.name))
      .map((column) => ({ id: byName.get(column.name)!, patch: column })),
    deleted: [],
  });
  logger.log(`엔티티 편입 시드 완료 (${spec.entity.name}: 컬럼 ${spec.columns.length} — DDL 0)`);
}

/**
 * 일반 데이터 엔티티를 멱등하게 시드한다 — 정의·컬럼 upsert + DDL 게이트로 실 테이블 생성/정합 + 화면 동기화.
 *
 * 무엇: terminology 편입(seedDynamicEntities — 기존 테이블 adopt·DDL 0)과 달리 **새 테이블을 만든다**.
 *  엔티티 self-hosting 의 풀스택([생성/적용]→[동기화])을 코드로 그대로 돈다 — 부트스트랩 표본 화면이나
 *  소비 서비스(L2)의 초기 엔티티를 손 클릭 없이 만드는 공개 경로.
 * 역할: 엔티티는 name 으로 찾아 없으면 생성·있으면 patch, 컬럼은 name 기준 수렴 upsert(관리 화면에서
 *  추가한 컬럼은 안 지움), DDL 은 게이트가 변경분만 실행(이미 정합이면 no-op·가산적은 confirm 신뢰),
 *  화면 sync 는 빌더 편집 우선(중복 안 쌓임). 반복 실행 안전(멱등).
 * 운영: 부팅 컨텍스트에서 호출한다(시드 스크립트). DDL 게이트를 지나므로 직접 DDL·마이그레이션 없음.
 */
export async function seedEntities(app: INestApplicationContext, specs: EntitySeedSpec[]): Promise<void> {
  const defs = app.get<EntityDefRepository>(ENTITY_DEF_REPOSITORY);
  const applyDdl = app.get<ApplyEntityDdlUseCase>(APPLY_ENTITY_DDL_USE_CASE);
  const sync = app.get<SyncEntityScreenUseCase>(SYNC_ENTITY_SCREEN_USE_CASE);

  for (const spec of specs) {
    // 엔티티 정의 — name 으로 찾아 없으면 생성, 있으면 patch(수렴).
    const found = await defs.findByName(spec.entity.name);
    if (found) {
      await defs.applyEntityChanges({ created: [], updated: [{ id: found.id, patch: spec.entity }], deleted: [] });
    } else {
      await defs.applyEntityChanges({ created: [spec.entity], updated: [], deleted: [] });
    }
    const entity = found ?? (await defs.findByName(spec.entity.name))!;

    // 컬럼 — name 기준 수렴 upsert(bulk 한 번·관리 화면 추가분 보존).
    const current = await defs.findColumns(entity.id);
    const byName = new Map(current.map((column) => [column.name, column.id]));
    await defs.applyColumnChanges(entity.id, {
      created: spec.columns.filter((column) => !byName.has(column.name)),
      updated: spec.columns
        .filter((column) => byName.has(column.name))
        .map((column) => ({ id: byName.get(column.name)!, patch: column })),
      deleted: [],
    });

    // 실 테이블 생성/정합 — DDL 게이트가 메타와 테이블 차이를 계획·실행한다(가산적 즉시·정합이면 no-op).
    const ddl = await applyDdl.apply(entity.id, true);
    // 관리/그리드 화면 생성 — [동기화] 버튼과 같은 유스케이스(멱등).
    const result = await sync.sync(entity.id);
    logger.log(
      `데이터 엔티티 시드 완료 (${spec.entity.name}: 컬럼 ${spec.columns.length}` +
        `, DDL ${ddl?.applied ? `적용(${ddl.plan.length}문)` : '변경 없음'}` +
        `, 화면 ${result ? `${result.path}(메뉴 ${result.createdMenu ? '생성' : '유지'}·컬럼 +${result.createdColumns})` : '실패'})`,
    );
  }
}
