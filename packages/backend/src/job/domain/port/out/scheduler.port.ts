export const SCHEDULER_PORT = Symbol('SCHEDULER_PORT');

/** 등록된 잡이 발화될 때 실행되는 콜백 — 단건 실행을 돌린다(결과 기록·예외 격리는 콜백 안에서). */
export type ScheduledRun = () => Promise<void> | void;

/**
 * 동적 스케줄러 출력 포트 — 런타임 add/remove 를 추상화한다. 도메인은 이 포트만 알고,
 * SchedulerRegistry·cron 같은 프레임워크 구현은 어댑터(NestSchedulerAdapter)에 가둔다(도메인 순수성).
 *
 * 역할: 주기 종류별 등록(전략이 호출)·이름 단위 해제·현재 등록 이름 열거를 제공한다. 잡 이름은 잡 id(uuid)
 *       를 쓴다(전역 유일). 모든 등록은 같은 이름의 기존 등록이 없다고 가정한다 — 재동기화가 remove 를 먼저 한다.
 */
export interface SchedulerPort {
  /** cron 식으로 등록한다 — 그 시각마다 fn 발화. */
  addCron(name: string, cronExpr: string, fn: ScheduledRun): void;
  /** 고정 간격(ms)으로 등록한다 — 이전 실행 완료와 무관하게 간격마다 fn 발화. */
  addInterval(name: string, ms: number, fn: ScheduledRun): void;
  /** 1회 지연(ms) 후 한 번만 발화하도록 등록한다. */
  addTimeout(name: string, ms: number, fn: ScheduledRun): void;
  /** 완료 후 지연(ms) 자기 재예약으로 등록한다 — 이전 실행이 끝난 뒤 그만큼 쉬고 다시 발화(겹침 0). */
  addFixedDelay(name: string, ms: number, fn: ScheduledRun): void;
  /** 이름으로 등록을 해제한다(종류 무관·없으면 통과). */
  remove(name: string): void;
  /** 현재 등록된 이름 전체 — 재동기화가 전부 remove 할 때 쓴다. */
  names(): string[];
}
