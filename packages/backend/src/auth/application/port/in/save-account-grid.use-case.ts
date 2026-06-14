export const SAVE_ACCOUNT_GRID_USE_CASE = Symbol('SAVE_ACCOUNT_GRID_USE_CASE');

/**
 * 그리드 bulk 저장 와이어 — 표준 grid/master-detail 이 보내는 {created, updated, deleted} 엔벨로프.
 * 행값은 자유 객체(컬럼 + 캐리 hidden 필드). created/updated 는 행값, deleted 는 행 id.
 */
export interface AccountGridEnvelope {
  created: Record<string, unknown>[];
  updated: Record<string, unknown>[];
  deleted: string[];
}

/**
 * 계정 관리 화면(메타 master-detail)의 전용 저장 입력 포트 — 표준 bulk 엔벨로프를 받아 전용 use-case 로 팬아웃한다.
 *
 * 역할: 계정 관리는 표시(그리드)는 메타로 되지만 저장만 전용(레벨/도메인/활성이 서로 다른 use-case)이라, 화면을
 *       커스텀으로 끌어내리지 않도록 저장 쪽을 메타가 가리킬 수 있는 모양(표준 bulk 엔드포인트)으로 바꾼다.
 *       그리드가 보내는 {created, updated, deleted} 를 그대로 받아 op 별로 라우팅한다.
 * 운영: escalation 0 — 평문 bulk 를 받으므로 op 별 권한을 application 계층에서 직접 단언한다(level/domain=super·
 *       status=accounts:update). 단언 primitive 는 typed 엔드포인트(Authorization·principal.isSuper)와 같은
 *       단일 출처를 재사용한다. 클라가 무엇을 보내든 서버가 최종 강제한다.
 */
export interface SaveAccountGridUseCase {
  /**
   * 좌측 master 그리드 저장 — updated 행마다 isAdmin·active 를 캐리 level·status 와 diff 해 라우팅한다.
   * isAdmin 변동→레벨 변경(super 독점)·active 변동→상태 변경(accounts:update). created/deleted 가 오면 400.
   */
  saveAccounts(envelope: AccountGridEnvelope): Promise<void>;
  /**
   * 우측 detail(도메인 배정) 저장 — checked 가 정확히 1건이면 그 도메인으로 이동(super 독점), 아니면 400.
   * accountId 는 master 행 바인딩(:id)으로 들어온다. 이미 그 도메인이면 use-case 가 멱등 처리한다.
   */
  saveDomain(accountId: string, envelope: AccountGridEnvelope): Promise<void>;
}
