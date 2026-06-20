import type * as React from 'react';
import type { LookupSource } from '@metaframe/web/lib/grid/lookup';

/**
 * 필드 타입 레지스트리 — fieldType 키 → FieldTypeDef(표시·편집·붙여넣기·복사·검색·검증) 단일 계약.
 *
 * 역할: 그리드의 모든 타입별 동작을 한 곳(defs.tsx 등록)에 모은다. 읽기 그리드(표시)·편집 그리드(편집/
 *  붙여넣기)·검색폼(위젯/URL 키)은 전부 이 레지스트리로만 렌더한다 — 새 타입 추가는 registerFieldType
 *  1회이고 화면 코드는 수정하지 않는다. (빌더 위젯 드롭다운 열거는 공통코드 DB 그룹이 맡는다.)
 * 운영: 메타(searchEditor·gridEditor·빌더 editor)가 이 키를 참조한다. select 류의 선택지는 메타의
 *  refType/refName 바인딩이 지정한다(키 자체는 순수 위젯 이름). 미등록 키는 text 폴백+경고로 화면이
 *  죽지 않게 한다. 별칭(checkbox→boolean 등)으로 기존 메타·코드 키를 회귀 없이 해석한다.
 */

/** 셀 값 — 편집 그리드 드래프트와 동일(text/number/select=원시 문자열·boolean=불리언). */
export type CellValue = string | boolean;

/** select 류 선택지 1개 — value 는 저장 값, label 은 화면 표시. */
export interface Option {
  value: string;
  label: string;
}

/** 표시 렌더 문맥 — read=서버 값+gridFormat 포맷, draft=편집 그리드 드래프트(원시 문자열 그대로). */
export interface DisplayCtx {
  mode: 'read' | 'draft';
  format?: string | null; // gridFormat 키(read 포맷 — 예: 'number'=천단위)
  options?: Option[]; // select 류 값→라벨 매핑
  rowId?: string; // 행 식별자(idField 값) — 버튼 컬럼이 자기 컬럼명과 무관하게 행 동작 대상을 디스패치할 때 쓴다
}

/** 커밋 후 활성 셀 이동 방향(Enter=아래·Tab=좌우·null=제자리). */
export type CommitMove = 'down' | 'right' | 'left' | null;

/** 편집 진입 방식 — 타이핑=값 대체, Enter/F2=전체 선택, 더블클릭=캐럿 끝. */
export type EditEntry = 'replace' | 'selectAll' | 'caretEnd';

/** 편집 위젯 렌더 프롭 — 그리드가 값·커밋/취소·진입 방식을 배선해 준다. */
export interface EditRenderProps {
  value: CellValue;
  onChange: (value: CellValue) => void;
  onCommit: (move: CommitMove) => void;
  onCancel: () => void;
  invalid: boolean; // 검증 위반 셀 — 위젯이 destructive 링으로 보인다
  entry: EditEntry;
  options?: Option[];
  autoFocusOpen?: boolean; // 편집 진입 즉시 피커 자동 열기(picker 타입)
  ariaLabel: string;
  disabled?: boolean; // modeless(토글) 위젯 전용 — 잠금 셀 비활성
  title?: string; // 잠금 사유 툴팁
  lookup?: LookupSource | null; // lookup 위젯 전용 — 팝업 그리드 소스(참조 메타 해석 결과·미설정이면 안내)
  // lookup 위젯 전용 — 선택 행을 현재 편집 행 여러 컬럼에 한 번에 쓴다(동명+ref_field_map). 미전달=단일값만.
  mergeRow?: (values: Record<string, CellValue>) => void;
  gridColumnKeys?: string[]; // 현재 그리드 컬럼 key 목록 — lookup 다중 채움의 동명 매칭 대상(mergeRow 동반)
  refFieldMap?: Record<string, string> | null; // lookup 다중 채움 명시 매핑(현재컬럼→팝업필드)
}

/** 검색 위젯 렌더 프롭 — 한 컬럼이 URL 키 1~2개(keys)의 값을 키별로 읽고 쓴다. */
export interface SearchRenderProps {
  id: string;
  keys: string[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  options?: Option[];
  placeholder: string;
  lookup?: LookupSource | null; // lookup 검색 위젯 전용 — 팝업 소스(참조 메타 해석 결과·미설정이면 안내)
}

/** 한 필드 타입의 모든 표면 정의. capability(edit·paste·search·validate)는 옵셔널 — 없으면 그 표면에 안 나온다. */
export interface FieldTypeDef {
  /** 레지스트리 키. 메타 searchEditor(검색)·gridEditor(표시)·빌더 editor(편집)가 이 키를 참조한다 */
  key: string;

  /** 셀 잠금 규칙 — 'always'=항상 잠금(readonly), 'savedRow'=서버 id 있는 행만 잠금(key). 없으면 잠금 없음 */
  lock?: 'always' | 'savedRow';

  /** 표시 렌더 — 읽기 그리드와 편집 그리드 표시 모드가 공유(ctx.mode 로 의미 구분) */
  display(value: unknown, ctx: DisplayCtx): React.ReactNode;
  /** 표시 텍스트(문자열) — truncate title·검증 표시용. display 와 같은 규칙 */
  displayText(value: unknown, ctx: DisplayCtx): string;

  /** 셀 편집(없으면 편집 불가 타입 — badge/link/image/tag/range/dateRange) */
  edit?: {
    render(props: EditRenderProps): React.ReactNode;
    /** true=피커 류(select·date) — 편집 진입(재클릭·Enter·더블클릭·타이핑) 시 드롭다운/달력을 자동으로 연다.
     *  첫 클릭은 어느 타입이든 선택만 한다(첫 클릭 강제 오픈 금지) */
    picker?: boolean;
    /** true=모드 전이 없는 직접 조작(boolean 토글) — 그리드는 진입/커밋 대신 토글만 배선 */
    modeless?: boolean;
    /** true=단일선택(라디오) — 한 셀을 true 로 켜면 그리드가 같은 컬럼 타 행을 모두 false 로 해제(데이터 주도) */
    exclusiveSelection?: boolean;
    /** Delete 비우기·신규 행 기본에 쓰는 빈 값(text=''·boolean=false) */
    emptyValue: CellValue;
  };

  /** 붙여넣기 타입 강제 — 클립보드 문자열→셀 값. null=불일치 스킵(+카운트). 편집 가능 타입만 가진다 */
  paste?(cell: string, ctx: { options?: Option[] }): CellValue | null;
  /** 저장(커밋) 와이어 값 변환 — 드래프트 셀 문자열을 컬럼 colType 권위로 역직렬화한다(예: code-combo 가
   *  number 컬럼의 코드값 '10'→10). 없으면 셀 값 그대로 나간다 */
  commitValue?(value: CellValue, ctx: { colType?: string | null }): unknown;
  /** 복사 원시 값(포맷 금지). 생략하면 String(value) */
  copy?(value: unknown): string;

  /** 검색 위젯(없으면 검색 불가 타입). 한 컬럼이 URL 키 1~2개를 만든다 */
  search?: {
    /** 빌더 searchOper 미지정 시 기본 연산자 */
    defaultOp: string;
    /** 컬럼명+연산자 → URL 키(들) — between 류 composite 만 2키(_gte/_lte) */
    urlKeys(name: string, op: string): string[];
    render(props: SearchRenderProps): React.ReactNode;
    /** true=선택지 소스가 필요한 위젯(select 류) — 메타의 refType/refName 바인딩이 세트를 지정한다 */
    optionSource?: boolean;
  };

  /** 셀 값 검증(타입 고유 — 예: number 정수). 호출측 도메인 검증(중복 등)과 합성된다 */
  validate?(value: CellValue): string | null;

  /** 셀(td)에 더할 표시 클래스 — 예: 숫자 등폭(tabular-nums) */
  cellClass?: string;
}

// 키 별칭 — 기존 메타·빌더 코드의 키를 통일 키로 해석한다(기존 화면 회귀 0).
const ALIASES: Record<string, string> = {
  checkbox: 'boolean', // 빌더 셋업 컬럼 editor 의 옛 키
  string: 'text', // colType 폴백
};

const registry = new Map<string, FieldTypeDef>();
// 같은 미등록 키 경고는 1회만(렌더 루프 콘솔 도배 방지).
const warned = new Set<string>();

export function registerFieldType(def: FieldTypeDef): void {
  registry.set(def.key, def);
}

/** 키 정규화(별칭 해석). 빈 키는 text. */
function resolveKey(key: string | null | undefined): string {
  if (!key) return 'text';
  return ALIASES[key] ?? key;
}

/** 키로 def 를 찾는다 — 미등록 키는 text 폴백+경고(깨진 메타로 화면이 죽지 않게). */
export function fieldType(key: string | null | undefined): FieldTypeDef {
  const k = resolveKey(key);
  const def = registry.get(k);
  if (def) return def;
  if (!warned.has(k)) {
    warned.add(k);
    console.warn(`알 수 없는 필드 타입 '${k}' — text 로 대체합니다. field-types/defs.tsx 등록을 확인하세요.`);
  }
  return registry.get('text')!;
}

/** 등록 여부만 판정(폴백·경고 없음) — 빌더의 미구현 위젯 안내 등 판단용. */
export function hasFieldType(key: string | null | undefined): boolean {
  return key != null && key !== '' && registry.has(resolveKey(key));
}

/**
 * searchOper → 컬럼별 URL 키(들) — like/eq=컬럼명, gte/lte=접미사, between=_gte+_lte 2키(gte AND lte),
 * notBetween=_nbtw 단일 키. notBetween 은 "구간 밖"(< 시작 OR > 끝)이라 AND 결합인 gte/lte 두 키로 못 풀고,
 * 두 값을 한 키에 `시작~끝` 으로 실어 백엔드 notBetween 연산자로 보낸다(단일 키).
 */
export function urlKeysByOp(name: string, op: string): string[] {
  switch (op) {
    case 'gte':
      return [`${name}_gte`];
    case 'lte':
      return [`${name}_lte`];
    case 'between':
      return [`${name}_gte`, `${name}_lte`];
    case 'notBetween':
      return [`${name}_nbtw`];
    default:
      return [name];
  }
}
