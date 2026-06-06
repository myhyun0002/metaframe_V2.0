export const APPLY_ENTITY_DDL_USE_CASE = Symbol('APPLY_ENTITY_DDL_USE_CASE');

/** DDL 게이트 적용 결과 — 무엇이 계획됐고, 실행됐는지, 안 됐다면 왜·어떻게 하면 되는지(§7.6). */
export interface ApplyDdlResult {
  /** 대상 테이블 스코프의 계획 SQL(실행 여부와 무관하게 항상 보여준다) */
  plan: string[];
  /** plan 과 같은 순서의 평이한 한국어 변경 요약 — 확인 다이얼로그가 사용자에게 보여준다 */
  summary: string[];
  /** 파괴적 문장 포함 여부(true 면 confirm 없이 실행 안 됨) */
  destructive: boolean;
  /** 이번 호출에서 실제 실행됐는지 */
  applied: boolean;
  /** 파괴적 변경이 닿는 테이블의 현재 행 수(소실 추정) — 해당 없으면 null */
  lossEstimate: number | null;
  /** 사용자 행동 안내 — 변경 없음/confirm 방법/rename 절차 등(§7.6) */
  guidance: string | null;
}

/**
 * 동적 엔티티 DDL 적용 입력 포트 — [엔티티 생성/적용] 버튼의 백엔드 계약(안전 게이트).
 *
 * 역할: schemaBuilder().log() 계획을 대상 테이블로 스코프해 가산적=즉시 실행, 파괴적=차단 후
 *       confirm 재호출로만 실행, rename 의심=confirm 으로도 실행하지 않고 절차를 안내한다.
 * 운영: 동적 테이블의 스키마 변경은 전부 이 게이트를 지난다(직접 DDL 금지·마이그레이션 없음).
 */
export interface ApplyEntityDdlUseCase {
  /** 엔티티 id 의 메타와 실 테이블의 차이를 계획·분류·(조건부)실행한다 — 없는 id 면 null. */
  apply(entityId: string, confirm: boolean): Promise<ApplyDdlResult | null>;
}
