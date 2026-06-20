export const RUN_JOB_USE_CASE = Symbol('RUN_JOB_USE_CASE');

/**
 * 단건 실행 결과 — 스케줄 발화·수동 실행이 공유한다.
 *  - 'ok'       실행 성공(ok_count++ 기록).
 *  - 'failed'   메서드가 예외를 던짐(ng_count++ 기록·격리).
 *  - 'rejected' 화이트리스트 밖이거나 잡이 없어 실행 자체를 거부(카운터 불변·수동은 400으로 변환).
 */
export interface JobRunOutcome {
  status: 'ok' | 'failed' | 'rejected';
  // 사용자/로그에 보일 한 줄 — 성공 요약 또는 거부/실패 사유(§7.6).
  message: string;
}

/**
 * 단건 잡 실행 입력 포트 — 스케줄 발화와 수동 실행(▶)이 같은 경로로 돈다.
 *
 * 역할: 잡 id 로 화이트리스트(@Schedulable)를 확인하고, 통과하면 잡의 domainId 로 테넌트 컨텍스트를 감아
 *       메서드를 호출한다. 성공/실패를 카운터·last_result 에 기록하고 예외를 격리한다(한 잡 실패가 엔진·타
 *       잡을 흔들지 않게). 화이트리스트 밖이면 실행하지 않고 거부 결과를 돌려준다(RCE 차단).
 */
export interface RunJobUseCase {
  run(jobId: string): Promise<JobRunOutcome>;
}
