import { ScheduledRun, SchedulerPort } from '../domain/port/out/scheduler.port';
import { ScheduleType } from '../domain/model/schedule-type';

/** 한 주기 종류의 등록 방법 — 잡 이름·주기 값·발화 콜백을 받아 스케줄러 포트에 등록한다. */
export type ScheduleStrategy = (
  scheduler: SchedulerPort,
  name: string,
  schedValue: string,
  fn: ScheduledRun,
) => void;

/** ms 주기 값을 양수로 해석한다 — 비수치·0 이하는 등록 거부를 위해 던진다(死메타 방지). */
function toMillis(schedValue: string): number {
  const ms = Number(schedValue);
  if (!Number.isFinite(ms) || ms <= 0) {
    throw new Error(`주기 값(ms)이 올바르지 않아요: '${schedValue}'. 0보다 큰 숫자여야 합니다.`);
  }
  return ms;
}

/**
 * 주기 종류 → 등록 전략 레지스트리 — schedule_type 분기(if/switch) 없이 룩업 한 번으로 등록한다(§3.2).
 *
 * 무엇: ScheduleType 키마다 SchedulerPort 의 어떤 등록 메서드를 부를지 한 곳에 모은 맵. 새 주기 종류는
 *       분기 추가가 아니라 이 맵에 한 줄(전략 구현체)을 더해 늘린다.
 * 운영: SyncJobsUseCase 가 잡의 schedule_type 으로 전략을 찾는다. 없는 종류(맵 밖)는 등록 거부 신호다.
 */
export const SCHEDULE_STRATEGIES: Record<ScheduleType, ScheduleStrategy> = {
  CRON: (scheduler, name, schedValue, fn) => scheduler.addCron(name, schedValue, fn),
  FIXED_RATE: (scheduler, name, schedValue, fn) => scheduler.addInterval(name, toMillis(schedValue), fn),
  FIXED_DELAY: (scheduler, name, schedValue, fn) => scheduler.addFixedDelay(name, toMillis(schedValue), fn),
  INITIAL_DELAY: (scheduler, name, schedValue, fn) => scheduler.addTimeout(name, toMillis(schedValue), fn),
};

/** 주기 종류의 전략을 찾는다(미지 종류면 null) — 잡 행 schedule_type 으로 조회. */
export function findScheduleStrategy(scheduleType: string): ScheduleStrategy | null {
  return (SCHEDULE_STRATEGIES as Record<string, ScheduleStrategy>)[scheduleType] ?? null;
}
