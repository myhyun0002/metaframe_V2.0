export const SAVE_DOMAIN_GRID_USE_CASE = Symbol('SAVE_DOMAIN_GRID_USE_CASE');

/**
 * 도메인 그리드 bulk 저장 와이어 — 표준 grid 가 보내는 {created, updated, deleted} 엔벨로프.
 * created/updated 는 행값({name, description}·updated 는 id 동반), deleted 는 행 id(도메인 id).
 */
export interface DomainGridEnvelope {
  created: Record<string, unknown>[];
  updated: Record<string, unknown>[];
  deleted: string[];
}

/**
 * 도메인 관리 화면(메타 grid)의 전용 저장 입력 포트 — 표준 bulk 엔벨로프를 받아 도메인 CRUD 로 팬아웃한다.
 *
 * 역할: 도메인은 멀티테넌트 루트라 생성·수정·삭제가 super 독점이다. 화면을 커스텀으로 끌어내리지 않도록
 *       저장을 메타가 가리킬 수 있는 표준 bulk 엔드포인트로 두고, 여기서 op 별로 라우팅한다 — created=생성·
 *       updated=수정은 platform ManageDomains 로, deleted=삭제는 "빈 도메인만"(계정 0·역할 0)을 강제한 뒤
 *       ManageDomains.remove 로. 빈 도메인 판정은 계정/역할(auth 소유)을 봐야 하므로 이 auth 영역이 맡는다
 *       (platform→auth 역의존 0 — platform 은 정책 없는 삭제 primitive 만 제공).
 * 운영: escalation 0 — 평문 bulk 라 op 별 권한을 application 계층에서 직접 단언한다(전부 super 독점·
 *       principal.isSuper 단일 출처 재사용). 라우트(@RequireSuper)와 이중. 클라가 무엇을 보내든 서버가 최종 강제.
 */
export interface SaveDomainGridUseCase {
  /**
   * created→도메인 생성·updated→수정·deleted→삭제(빈 도메인만, 아니면 400)로 팬아웃한다.
   * 전 op super 독점 — 비-super 면 ForbiddenException. 계정·역할이 남은 도메인 삭제는 BadRequest.
   */
  saveDomains(envelope: DomainGridEnvelope): Promise<void>;
}
