/**
 * 메뉴/화면 메타 1건의 순수 도메인 표현 — 어드민 플랫폼의 메뉴 트리와 화면 엔진이 읽는 설정 단위.
 *
 * 무엇: DB(menus 테이블)에 저장되는 메뉴·화면 한 건을 영속/프레임워크 무지의 평문 타입으로 나타낸다.
 * 역할: 그룹(MENU)이면 네비 트리의 가지, 화면(SCREEN)이면 제네릭 화면 엔진이 렌더할 한 페이지의 메타.
 * 운영: 새 표/목록 화면은 코드가 아니라 이 메타 한 행으로 정의된다 — template·resourceUrl 이 "무엇으로
 *       어디서 데이터를 받아 그릴지"를, path 가 네비 링크이자 엔진 조회 키를 정한다.
 */

/** 메뉴 종류 — 렌더 없는 그룹(MENU) vs 실제 화면(SCREEN). */
export type MenuType = 'MENU' | 'SCREEN';

export interface Menu {
  // 행 식별자(PK). 자식 메뉴의 parentId 가 가리키는 대상.
  id: string;
  // 안정적 식별 이름(메뉴 전체에서 유일). 용어 레지스트리 키 menu.{name} 의 뒷부분이자 라벨 해석 기준.
  name: string;
  // 메뉴·페이지 표시명(사이드바·브레드크럼·탭에 보이는 이름). DB 에 저장하지 않고 용어 레지스트리에서
  // menu.{name} 으로 해석해 트리 조립 때 채운다 — 미해석 원본 행에서는 빈 문자열, 미등록이면 ⚠ 마커.
  label: string;
  // 설명(관리 UI 툴팁용). 없으면 null.
  description: string | null;
  // 표면(surface) 분류 — 이 메뉴가 어느 표면(디바이스 클래스 등)에 노출되는지. null=전 표면(웹 포함·현행).
  // 값이 있으면 해당 표면 전용. 표면 코드값은 데이터(공통코드 그룹)이며 소비측이 시드한다(L1 에 코드 0).
  category: string | null;
  // 상위 메뉴 id(중첩 트리). null 이면 루트 메뉴.
  parentId: string | null;
  // 같은 부모 아래 형제 정렬 순서(작을수록 위).
  rank: number;
  // 그룹인지 화면인지. SCREEN 만 엔진이 렌더한다.
  menuType: MenuType;
  // lucide 아이콘 키(사이드바 아이콘). 없으면 null.
  icon: string | null;
  // Next 라우트 문자열. 네비 링크이자 엔진의 화면 조회 키(메뉴 전체에서 유일).
  path: string;
  // 렌더러 키(SCREEN). 프론트 템플릿 레지스트리에 매핑(지금 'grid'). 그룹이면 null.
  template: string | null;
  // 리스트 계약 API URL(SCREEN+grid). 엔진이 q/sort/dir/page/size 로 호출해 {items,total} 를 받는다.
  resourceUrl: string | null;
  // bulk 저장 API URL(쓰기 화면일 때). 읽기 전용 화면이면 null.
  gridSaveUrl: string | null;
  // 행 식별 필드명(기본 'id'). 그리드가 행 키로 쓴다.
  idField: string;
  // 기본 페이지 크기(기본 20).
  pageSize: number;
  // 그리드 좌측 틀고정 컬럼 수 — N 이면 좌측 N개 컬럼이 가로 스크롤에 고정된다(엑셀 틀고정). null=고정 없음.
  fixedColumns: number | null;
  // master-detail 배치 키(공통코드 VIEW_LAYOUT 코드값 — 예 'left-right'·'top-bottom'). null=상세 섹션 없음/기본.
  detailLayout: string | null;
  // master-detail 분리 비율(마스터 영역 백분율 0~100·상세 그룹은 100-비율). null=기본 50(5:5). 좌우·상하 공통.
  splitRatio: number | null;
  // 접근 허용 role 목록. 강제는 인증(H) 도입 시 — 지금은 정의만(null=무제한).
  authority: string[] | null;
  // 메뉴 노출 여부. false 면 네비 트리에서 숨기되 라우트(엔진 조회)는 살아 있다.
  visible: boolean;
}

/** 트리 조립 결과 노드 — Menu 에 정렬된 자식 배열을 더한 형태(네비 렌더용). */
export interface MenuNode extends Menu {
  children: MenuNode[];
}
