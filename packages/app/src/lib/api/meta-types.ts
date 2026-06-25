/*
 * 앱이 소비하는 백엔드 메타 와이어 타입 — 모바일 셸이 읽는 메뉴·화면·그리드 응답 형상.
 *
 * 왜 web 에서 안 가져오나: @metaframe/web/lib/api 는 Next(RSC·next/headers)에 커플링돼 있어, 앱이 JS 로
 * import 하면 모바일 번들에 Next 의존이 새어든다(ADR 0113 §4 — 토큰은 CSS 만 공유·JS 커플링 0). 그래서
 * 앱이 쓰는 와이어 형상을 여기 따로 둔다 — 진짜 출처는 백엔드 도메인이고, 이 파일은 그 HTTP 형상의 소비측 뷰다.
 * (백엔드 계약이 바뀌면 §8.3 절차로 양쪽을 같이 갱신한다.)
 */

/** 메뉴/화면 메타 1건(백엔드 platform Menu 와 동형·셸이 쓰는 필드). */
export interface Menu {
  id: string;
  name: string;
  label: string;
  description: string | null;
  // 표면 분류(menus.category·3-버킷) — null=기본 표면(웹/데스크톱)·'*'=전 표면 공용·<코드>=그 표면 전용.
  // device 쿼리(모바일)는 '*'+해당 표면만 받는다(null·타 표면 제외 → 웹 메뉴 누수 0·ADR 0115).
  category: string | null;
  parentId: string | null;
  rank: number;
  menuType: 'MENU' | 'SCREEN';
  icon: string | null;
  path: string;
  // 화면 컴포넌트 해석 키(레지스트리 키). 그룹이면 null.
  template: string | null;
  resourceUrl: string | null;
  gridSaveUrl: string | null;
  idField: string;
  pageSize: number;
  fixedColumns: number | null;
  detailLayout: string | null;
  splitRatio: number | null;
  authority: string[] | null;
  visible: boolean;
}

/** 메뉴 트리 노드 — Menu + 정렬된 자식(네비 렌더용). */
export interface MenuNode extends Menu {
  children: MenuNode[];
}

/** 화면 한 장의 렌더 메타 — L2 화면이 자기 렌더에 쓸 수 있게 그대로 전달한다(셸은 내부를 안 본다). */
export interface ScreenMeta {
  menu: Menu;
  columns: unknown[];
  buttons: unknown[];
  details: unknown[];
}

/** 리스트 계약 응답 한 페이지(현재 페이지 행 + 필터 후 전체 건수). */
export interface GridPage<T> {
  items: T[];
  total: number;
}

/** 리스트 행 — 화면마다 형상이 달라 키-값 맵으로 받는다. */
export type GridRow = Record<string, unknown>;

/** 그리드 쿼리(미지정 칸은 백엔드 기본값). */
export interface GridQuery {
  filters?: Record<string, string>;
  sort?: string;
  dir?: 'asc' | 'desc';
  page?: number;
  size?: number;
}

/** 비전 분석 요청 — 이미지(base64+media type)와 선택 프롬프트. 백엔드 VisionInput 의 소비측 와이어 뷰. */
export interface VisionAnalyzeInput {
  imageBase64: string;
  mediaType: string;
  prompt?: string;
}

/** 비전 분석 응답 — 분석 텍스트·모델·mock 여부. 백엔드 VisionResult 의 소비측 와이어 뷰. */
export interface VisionAnalyzeResult {
  text: string;
  model: string;
  // 키가 없어 mock 결과인지 — 화면이 "데모 결과·키 설정 안내" 배지를 띄울지 판단.
  mock: boolean;
}

/** 현재 로그인 사용자(principal) — 셸 계정 표기·운영 영역 진입 판단. */
export interface AuthPrincipal {
  userId: string;
  domainId: number;
  loginId: string;
  name: string;
  isSuper: boolean;
  isAdmin: boolean;
}
