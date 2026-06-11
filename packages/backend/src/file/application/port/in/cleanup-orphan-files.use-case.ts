export const CLEANUP_ORPHAN_FILES = Symbol('CLEANUP_ORPHAN_FILES');

/**
 * 고아 파일 회수 입력 포트 — TTL 이 지난 temp 파일(업로드됐지만 행 저장 안 된)을 회수한다.
 *
 * 역할: 즉시 업로드 특성상 구조적으로 생기는 고아(temp)를 한 곳에서 정리한다. committed 는 절대
 *       자동 회수하지 않는다(안전). 트리거(주기 실행)는 호스트가 소유한다 — L1 은 유스케이스만 제공.
 * 운영: 멱등·재실행 안전. 한 건 실패는 격리하고 나머지는 계속한다(§3.12).
 */
export interface CleanupOrphanFiles {
  /** 회수한 고아 파일 수를 돌려준다. */
  run(): Promise<number>;
}
