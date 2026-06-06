/**
 * 빌더 셋업 드롭다운이 열거하는 공통코드 그룹명 — 단일 출처('use client' 경계 없는 공용 모듈).
 *
 * 역할: 어느 드롭다운이 어느 코드그룹을 그리는지의 매핑. 빌더 페이지(RSC)는 BUILDER_CODE_GROUPS 로
 *  1회 로드하고, 컬럼셋업(클라)은 CODE_GROUP.{필드} 로 같은 이름을 참조한다 — 이름이 두 곳에서 어긋나지 않게.
 * 운영: 새 드롭다운을 DB 열거로 바꿀 때 여기 한 줄 추가가 곧 로드 대상 등록이다.
 */
export const CODE_GROUP = {
  colType: 'ENTITY_FIELD_TYPE', // 값 종류
  gridAlign: 'ALIGNMENT', // 셀 가로 정렬
  gridEditor: 'GRID_COLUMN_EDITOR', // 그리드 편집 위젯
  searchEditor: 'SEARCH_FIELD_EDITOR', // 검색 폼 위젯
  searchOper: 'SEARCH_OPER', // 검색 연산자
  viewLayout: 'VIEW_LAYOUT', // master-detail 배치(상세 탭의 detail_layout 선택)
  buttonPosition: 'BUTTON_POSITION', // 버튼 4분면 위치(버튼셋업의 position 선택)
  buttonAction: 'BUTTON_ACTION', // 버튼 동작(버튼셋업의 action 선택 — 핸들러 있는 것만 노출)
  buttonStyle: 'BUTTON_STYLE', // 버튼 스타일(버튼셋업의 style 선택)
  screenTemplate: 'SCREEN_TEMPLATE', // 내장 화면 템플릿(메뉴 폼 — 레지스트리 키 있는 것만 노출)
} as const;

/** 빌더 진입 시 한 번에 로드할 그룹명 목록. */
export const BUILDER_CODE_GROUPS: string[] = Object.values(CODE_GROUP);

/** 한 코드그룹 → select 선택지(코드값=value·표시명=label, rank 순은 백엔드가 보장). noneLabel 을 주면
 *  빈 값('') 선택지를 머리에 단다. 그룹이 비면(미시드·로드 실패) '없음'만 남는다 — 시드부터 확인. */
export const codeOptions = (
  codes: import('@metaframe/web/lib/api').CodeMap,
  group: string,
  noneLabel?: string,
) => [
  ...(noneLabel !== undefined ? [{ value: '', label: noneLabel }] : []),
  ...(codes[group] ?? []).map((d) => ({ value: d.name, label: d.description })),
];
