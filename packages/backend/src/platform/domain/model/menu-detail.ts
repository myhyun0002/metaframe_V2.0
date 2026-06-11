import { MenuColumn } from './menu-column';
import { ButtonAction, ButtonPosition, ButtonStyle } from './menu-button';

/**
 * master-detail 화면의 상세(자식) 섹션 메타의 순수 도메인 표현.
 *
 * 무엇: 한 SCREEN 메뉴(마스터)에 딸린 자식 그리드 한 개의 정의(menu_details 테이블 한 행).
 * 역할: 마스터 행 선택 → masterField 값을 searchUrl 에 바인딩해 자식 데이터를 조회하고,
 *       자식 컬럼(MenuDetailColumn)·버튼(MenuDetailButton)으로 자식 그리드를 그린다 — 화면 코드 0.
 * 운영: 화면 메타(details[])로 함께 서빙된다. 지금은 스키마+shape 확립 단계라 빈 목록이 보통이고,
 *       실제 마스터→자식 연결 동작은 엔진 슬라이스(B2)가 잇는다.
 */
export interface MenuDetail {
  // 행 식별자(PK). 자식 컬럼·버튼의 menuDetailId 가 가리키는 대상.
  id: string;
  // 소속 마스터 화면(menus.id) 참조(모듈 내부 ID 참조, FK 없음).
  menuId: string;
  // 섹션 식별 이름(메뉴 내 유일). 용어·표시 구분의 기준.
  name: string;
  // 섹션이 놓이는 표시 영역 식별(레이아웃 안에서의 자리 힌트). null=기본.
  viewSection: string | null;
  // 자식 엔티티 식별 힌트(참조 동형). null=미지정.
  entityId: string | null;
  // 자식 데이터가 행 객체의 어느 속성에 있는지(중첩 응답 힌트). null=루트.
  dataProp: string | null;
  // 마스터-디테일 관계 종류(공통코드 ASSOCIATION 바인딩 예정). null=기본.
  association: string | null;
  // 자식 조회 API URL — 마스터 행의 masterField 값을 :id 등으로 바인딩해 호출한다. null=조회 없음.
  searchUrl: string | null;
  // 자식 bulk 저장 API URL. null=읽기 전용(편집은 휘발).
  saveUrl: string | null;
  // 마스터 행에서 자식 조회 키로 쓸 필드명. null=기본(idField).
  masterField: string | null;
  // 커스텀 렌더 파일 경로(자식을 그리드가 아닌 커스텀 뷰로 그릴 때). null=기본 그리드.
  customView: string | null;
}

/**
 * 자식 그리드 컬럼 메타 — menu_columns 와 전 컬럼 동형이고 소속만 menuDetailId 로 다르다.
 * 메타 그리드 파이프라인(용어 해석·옵션 bake-in·렌더 모델 변환)을 마스터 컬럼과 그대로 공유한다.
 */
export type MenuDetailColumn = Omit<MenuColumn, 'menuId'> & {
  // 소속 상세 섹션(menu_details.id) 참조(모듈 내부 ID 참조, FK 없음).
  menuDetailId: string;
};

/**
 * 자식 그리드 액션 버튼 메타(menu_detail_buttons 테이블 한 행)의 순수 도메인 표현.
 * 마스터 버튼(menu_buttons)과 동형(동작·4분면 위치·순서) — 자식 그리드도 같은 버튼 체계로 그린다.
 */
export interface MenuDetailButton {
  // 행 식별자(PK).
  id: string;
  // 소속 상세 섹션(menu_details.id) 참조.
  menuDetailId: string;
  // 섹션 내 안정적 식별 이름 — 용어 키 button.{name} 의 뒷부분.
  name: string;
  // 명시 용어 키(예 'button.save') — 표시 문구를 이 키로 해석한다. null=관례 키 button.{name} 파생(마스터 동형).
  term: string | null;
  // 버튼 표시 문구. DB 에 없고 용어 레지스트리에서 유효 키(term ?? button.{name})로 해석해 채운다(미등록=⚠ 마커).
  text: string;
  // 같은 위치(분면) 안에서의 표시 순서(작을수록 왼쪽).
  rank: number;
  // lucide 아이콘 키. 없으면 null.
  icon: string | null;
  // 동작 키(프론트 핸들러 매핑 — 마스터와 동일 체계).
  action: ButtonAction;
  // 놓이는 4분면 위치(자식 그리드 묶음 기준).
  position: ButtonPosition;
  // 시각 스타일(마스터 버튼과 같은 키 체계).
  style: ButtonStyle;
  // 커스텀 동작 정의(스크립트/핸들러 키 — 참조 동형, 소비처는 엔진 확장에서). null=없음.
  logic: string | null;
  // 버튼 단위 권한 코드(필요 permission key — 마스터 버튼 auth 와 대칭). null=무제한.
  auth: string | null;
}
