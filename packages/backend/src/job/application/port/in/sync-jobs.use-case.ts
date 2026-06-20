export const SYNC_JOBS_USE_CASE = Symbol('SYNC_JOBS_USE_CASE');

/**
 * 잡→스케줄러 재동기화 입력 포트 — jobs(SSOT)를 스케줄러 레지스트리에 반영한다.
 *
 * 역할: 부팅 시·CRUD 저장 후 호출된다. 현재 등록을 모두 해제하고 jobs 를 다시 읽어 is_active=true 이며
 *       화이트리스트를 통과하고 주기 종류가 유효한 잡만 등록한다. 등록 못 한 활성 잡은 last_result 에
 *       사유를 남겨 가시화한다(침묵 금지). 레지스트리는 jobs 의 파생이라 항상 jobs 가 권위다.
 */
export interface SyncJobsUseCase {
  resync(): Promise<void>;
}
