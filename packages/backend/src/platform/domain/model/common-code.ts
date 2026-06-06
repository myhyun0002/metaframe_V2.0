import { GridQueryOptions } from '../../../shared/query/grid-query';

/**
 * 공통코드의 순수 도메인 표현 — 선택지(enum·상태값)를 DB 행으로 관리하는 2단계 레지스트리.
 *
 * 무엇: CommonCode=그룹(마스터, 예: 'ALIGNMENT'), CommonCodeDetail=코드값(디테일, 예: left/center/right).
 * 역할: 드롭다운 선택지와 code-combo 양방향 변환(코드값↔표시명)의 단일 출처. 새 선택지는 코드 수정 없이
 *       행 추가로 늘어난다(데이터 주도).
 * 운영: 화면 메타 조립·빌더가 그룹명으로 코드값 목록(rank 순)을 읽는다. 코드 폐기=행 삭제 —
 *       기존 데이터의 미매칭 코드값은 원시값 그대로 렌더된다(침묵 금지·title 안내는 프론트 소관).
 */

export interface CommonCode {
  // 행 식별자(PK).
  id: string;
  // 그룹 코드(테넌트 내 유일) — 컬럼 메타 refName·캐시 키가 이 이름으로 그룹을 가리킨다.
  name: string;
  // 그룹 설명(관리 화면 참고용).
  description: string | null;
  // 그룹 분류 묶음(관리 화면에서 갈래로 모아 보는 용도).
  bundle: string | null;
}

export interface CommonCodeDetail {
  // 행 식별자(PK).
  id: string;
  // 소속 그룹(CommonCode.id) 참조.
  parentId: string;
  // 코드값 — DB 에 저장되는 값의 문자열 표현. 그룹 내 유일.
  name: string;
  // 표시명 — 드롭다운·셀에 렌더되는 라벨.
  description: string;
  // 드롭다운 나열 순서(작을수록 위).
  rank: number;
}

/** 그룹명→코드값 목록(rank 순) 맵 — 화면 메타 조립이 code-combo 옵션을 bake-in 할 때 쓰는 형태. */
export type CodeMap = Record<string, CommonCodeDetail[]>;

/**
 * 그룹 목록 그리드 쿼리 화이트리스트 — 메타 화면의 마스터 그리드(GET /common-codes/grid)가 쓰는
 * 검색·정렬 허용 필드. 여기 없는 필터·정렬 키는 무시된다(클라 필드명 불신).
 */
export const COMMON_CODE_GRID_OPTIONS: GridQueryOptions<CommonCode> = {
  filterable: {
    name: { op: 'like', extract: (group) => group.name },
    description: { op: 'like', extract: (group) => group.description ?? '' },
    bundle: { op: 'eq', extract: (group) => group.bundle ?? '' },
  },
  sortKeys: {
    name: (group) => group.name,
    description: (group) => group.description ?? '',
    bundle: (group) => group.bundle ?? '',
  },
  defaultSort: 'name',
  defaultDir: 'asc',
  defaultSize: 20,
};
