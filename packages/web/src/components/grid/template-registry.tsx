import { GridScreen, type TemplateProps } from '@metaframe/web/components/grid/grid-screen';

/**
 * 내장 화면 템플릿 레지스트리 — 메타의 template 키 → 내장 렌더 컴포넌트 매핑(진짜 제네릭 화면 종류의 단일 출처).
 *
 * 역할: 화면 엔진이 메뉴 메타의 template 값이 이 맵의 키면 그 내장 컴포넌트를 그린다(현재 grid, 향후 form·master-detail 등).
 * 규약(협상불가): 모든 화면 컴포넌트는 동일 입력 TemplateProps{ meta, searchParams }를 받는다 —
 * 엔진이 화면 종류를 모른 채 위임할 수 있어야 하기 때문이다.
 *
 * 커스텀 화면은 여기 등록하지 않는다:
 *  - 제네릭 'grid'(코드 0): GridScreen 이 menu_columns 메타만으로 표를 렌더한다 → 새 표 화면 = 메타 행.
 *  - 커스텀(비-grid: 대시보드·차트 등): web/screens/ 에 파일을 두고 메뉴 메타 template 에 그 상대경로를 적는다.
 *    엔진이 codegen pageMap 으로 그 파일을 직접 렌더한다(레지스트리 편집 0). 커스텀 화면은 menu_columns·Grid 가
 *    필요 없고(완전 커스텀 가능), 같은 TemplateProps 만 받는다. 그리드 기반이 필요하면 단일 Grid 를 재사용할 수 있다(선택).
 */
export type ScreenTemplate = (props: TemplateProps) => Promise<React.ReactElement>;

export const templates: Record<string, ScreenTemplate> = {
  grid: GridScreen,
  // 새 *내장* 화면 종류(form·master-detail 등)만 여기 등록한다. 커스텀 화면은 web/screens/ 파일 + 메타 경로로.
};
