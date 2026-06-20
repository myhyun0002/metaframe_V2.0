import { ScheduledRun, SchedulerPort } from '../domain/port/out/scheduler.port';
import { SCHEDULE_TYPES, isScheduleType } from '../domain/model/schedule-type';
import { SCHEDULE_STRATEGIES, findScheduleStrategy } from './schedule-strategy';

/** 호출만 기록하는 가짜 스케줄러 포트 — 전략이 올바른 등록 메서드를 부르는지 검증한다. */
function fakeScheduler() {
  const calls: { fn: string; name: string; arg: unknown }[] = [];
  const noop: ScheduledRun = () => undefined;
  const port: SchedulerPort = {
    addCron: (name, expr) => calls.push({ fn: 'addCron', name, arg: expr }),
    addInterval: (name, ms) => calls.push({ fn: 'addInterval', name, arg: ms }),
    addTimeout: (name, ms) => calls.push({ fn: 'addTimeout', name, arg: ms }),
    addFixedDelay: (name, ms) => calls.push({ fn: 'addFixedDelay', name, arg: ms }),
    remove: () => undefined,
    names: () => [],
  };
  return { port, calls, noop };
}

describe('schedule-strategy (주기 종류 → 등록·분기 0)', () => {
  it('CRON → addCron(식 그대로)', () => {
    const { port, calls, noop } = fakeScheduler();
    findScheduleStrategy('CRON')!(port, 'j1', '0 * * * *', noop);
    expect(calls).toEqual([{ fn: 'addCron', name: 'j1', arg: '0 * * * *' }]);
  });

  it('FIXED_RATE → addInterval(ms 숫자 변환)', () => {
    const { port, calls, noop } = fakeScheduler();
    findScheduleStrategy('FIXED_RATE')!(port, 'j1', '1500', noop);
    expect(calls).toEqual([{ fn: 'addInterval', name: 'j1', arg: 1500 }]);
  });

  it('FIXED_DELAY → addFixedDelay(ms)', () => {
    const { port, calls, noop } = fakeScheduler();
    findScheduleStrategy('FIXED_DELAY')!(port, 'j1', '2000', noop);
    expect(calls).toEqual([{ fn: 'addFixedDelay', name: 'j1', arg: 2000 }]);
  });

  it('INITIAL_DELAY → addTimeout(ms)', () => {
    const { port, calls, noop } = fakeScheduler();
    findScheduleStrategy('INITIAL_DELAY')!(port, 'j1', '500', noop);
    expect(calls).toEqual([{ fn: 'addTimeout', name: 'j1', arg: 500 }]);
  });

  it('비수치·0 이하 ms 는 등록 거부(死메타 방지)', () => {
    const { port, noop } = fakeScheduler();
    expect(() => findScheduleStrategy('FIXED_RATE')!(port, 'j1', 'abc', noop)).toThrow();
    expect(() => findScheduleStrategy('INITIAL_DELAY')!(port, 'j1', '0', noop)).toThrow();
  });

  it('알 수 없는 주기 종류는 전략 없음(null) — 등록 거부 신호', () => {
    expect(findScheduleStrategy('WEEKLY')).toBeNull();
  });

  it('모든 ScheduleType 에 전략이 하나씩 있다(死메타 0 — 코드값과 전략 정합)', () => {
    for (const type of SCHEDULE_TYPES) {
      expect(SCHEDULE_STRATEGIES[type]).toBeDefined();
      expect(isScheduleType(type)).toBe(true);
    }
    expect(isScheduleType('NOPE')).toBe(false);
  });
});
