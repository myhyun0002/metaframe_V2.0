export const SYNC_ENTITY_SCREEN_USE_CASE = Symbol('SYNC_ENTITY_SCREEN_USE_CASE');

/** 동기화 결과 — 무엇이 새로 생겼는지(이미 있던 행은 안 덮으므로 0 일 수 있다)와 화면 경로. */
export interface SyncScreenResult {
  /** 메뉴 행을 새로 만들었는지(false=이미 있던 화면 — 새 컬럼만 추가). */
  createdMenu: boolean;
  /** 새로 추가한 컬럼 행 수. */
  createdColumns: number;
  /** 새로 추가한 버튼 행 수(메뉴 신규 생성 때만 0 보다 크다). */
  createdButtons: number;
  /** 화면 경로 — 프론트가 동기화 후 안내·이동에 쓴다. */
  path: string;
}

/**
 * 화면 동기화 입력 포트 — [동기화] 버튼이 엔티티의 관리 화면(menus/menu_columns/menu_buttons 행)을
 * 만든다. 빌더 편집 우선: 메뉴가 없으면 통째로 생성, 있으면 새 컬럼 행만 추가(기존 행 안 덮음).
 */
export interface SyncEntityScreenUseCase {
  /** 엔티티의 화면을 동기화한다 — 엔티티가 없으면 null. */
  sync(entityId: string): Promise<SyncScreenResult | null>;
}
