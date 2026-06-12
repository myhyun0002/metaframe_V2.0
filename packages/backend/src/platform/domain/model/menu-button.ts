/**
 * 화면별 액션 버튼 메타 1건의 순수 도메인 표현 — 그리드 4분면 액션 버튼의 설정.
 *
 * 무엇: DB(menu_buttons 테이블) 한 행. 한 SCREEN 메뉴에 여러 버튼이 딸린다(menuId 로 묶임).
 * 역할: 행추가·삭제·저장·내보내기·새로고침 등 화면 액션을 데이터로 정의 — 엔진이 그리드 묶음의
 *       4분면(상/하 × 좌/우)에 버튼을 그린다. 메타에 버튼이 없으면 그 그리드는 버튼 0개(읽기 전용)다.
 * 운영: action 키가 프론트 액션 핸들러 레지스트리에 매핑된다. 새 액션 종류는 코드(핸들러)로 한 번 등록.
 */

/** 버튼이 일으키는 동작 키 — 선택지 목록은 공통코드 그룹 BUTTON_ACTION(DB)이 권위고, 실제 동작은
 *  프론트 핸들러 레지스트리(코드)가 매핑한다. 그래서 닫힌 union 이 아니라 열린 문자열로 둔다. */
export type ButtonAction = string;
/** 버튼이 놓이는 4분면 위치 — 그리드 묶음(검색폼·표·페이저) 기준 상/하 × 좌/우. 코드그룹 BUTTON_POSITION 과 동일 값. */
export type ButtonPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
/** 버튼이 수행하는 데이터 동작 분류(권한 게이트용) — 이 버튼을 누르려면 그 화면의 {권한베이스}:{동작} 권한이
 *  필요하다. 읽기(read)는 메뉴 가시성이 담당하므로 버튼 분류엔 없다. null=권한과 무관(항상 보임). */
export type ButtonPermissionAction = 'create' | 'update' | 'delete';
/** 버튼 시각 스타일 키 — 목록은 공통코드 그룹 BUTTON_STYLE(DB)이 권위고, 시각 매핑은 프론트 코드가 한다. */
export type ButtonStyle = string;

export interface MenuButton {
  // 행 식별자(PK).
  id: string;
  // 소속 화면(menus.id) 참조(모듈 내부).
  menuId: string;
  // 안정적 식별 이름(같은 메뉴 안에서 유일). 용어 레지스트리 키 button.{name} 의 뒷부분 — action 만으론
  // 한 화면에 같은 동작 버튼이 여럿일 때(예 export 3개) 구별이 안 되므로 별도 name 으로 라벨을 가른다.
  name: string;
  // 명시 용어 키(예 'button.save') — 표시 문구를 이 키로 해석한다. null=관례 키 button.{name} 파생(컬럼 term 동형).
  term: string | null;
  // 같은 위치(분면) 안에서의 표시 순서(작을수록 왼쪽).
  rank: number;
  // lucide 아이콘 키. 없으면 null(텍스트만).
  icon: string | null;
  // 버튼 표시 문구. DB 에 저장하지 않고 용어 레지스트리에서 유효 키(term ?? button.{name})로 해석해 채운다(미등록=⚠ 마커).
  text: string;
  // 동작 키(프론트 핸들러 매핑) — 버튼이 화면에서 무슨 일을 하는지. 권한 분류와는 별개다.
  action: ButtonAction;
  // 놓이는 4분면 위치.
  position: ButtonPosition;
  // 시각 스타일.
  style: ButtonStyle;
  // 버튼 단위 권한 코드(명시 override). 지정 시 이 키를 그대로 요구한다. null=permissionAction 으로 환원하거나 무제한.
  auth: string | null;
  // 이 버튼이 수행하는 데이터 동작 분류(create|update|delete). 화면의 권한 베이스와 합쳐 {베이스}:{동작} 키로
  // 환원돼 서버가 권한 없는 버튼을 화면 메타 응답에서 제거한다. null=권한 무관(항상 노출). action(동작 키)·
  // name(이름)으로 추론하지 않고 메타에 명시 선언한다 — "저장" 버튼이라고 자동으로 수정 권한이 되지 않는다.
  permissionAction: ButtonPermissionAction | null;
}
