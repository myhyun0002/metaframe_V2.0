export const TOGGLE_JOB_USE_CASE = Symbol('TOGGLE_JOB_USE_CASE');

/**
 * 잡 활성 토글 결과 — 화면 [실행/중지] 버튼이 부르는 서버 액션의 응답.
 *  - 'ok'       토글 성공(is_active 가 isActive 로 뒤집혀 저장·스케줄러 재동기화됨).
 *  - 'rejected' 잡이 없어 토글 자체를 거부(수동은 400으로 변환).
 */
export interface JobToggleOutcome {
  status: 'ok' | 'rejected';
  // 토글 후의 활성 상태(true=활성화됨·false=중지됨). 거부 시 의미 없음(false).
  isActive: boolean;
  // 사용자/로그에 보일 한 줄 — 결과 또는 거부 사유(§7.6).
  message: string;
}

/**
 * 잡 활성 토글 입력 포트 — 화면 토글 버튼(▶ 실행 ↔ ■ 중지)이 한 잡의 is_active 를 뒤집는다.
 *
 * 역할: 잡 id 로 행을 읽어 is_active 를 반전 저장하고 스케줄러를 재동기화한다(등록/해제 즉시 반영).
 *       jobs 가 SSOT 라 토글이 곧 스케줄 시작/정지다. 잡이 없으면 실행하지 않고 거부한다.
 */
export interface ToggleJobUseCase {
  toggle(jobId: string): Promise<JobToggleOutcome>;
}
