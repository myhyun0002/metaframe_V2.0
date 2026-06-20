/**
 * 잡의 주기 종류(jobs.schedule_type) — 공개 표면. 소비 서비스가 잡 행을 정의할 때 쓰는 값의 단일 출처다.
 *
 * 무엇: 한 잡을 어떤 방식으로 반복할지의 분류. 값마다 등록 전략(ScheduleStrategy) 구현체가 하나 있고,
 *       공통코드 그룹 SCHEDULE_TYPE 의 코드값과 1:1 로 맞춘다(화면 코드콤보가 이 값을 DB 로 열거).
 * 운영:
 *  - CRON          sched_value = cron 식. 그 시각마다 실행.
 *  - FIXED_RATE    sched_value = ms. 고정 간격마다 실행(이전 실행 완료와 무관).
 *  - FIXED_DELAY   sched_value = ms. 이전 실행이 끝난 뒤 그만큼 쉬고 다시 실행(겹침 없음).
 *  - INITIAL_DELAY sched_value = ms. 부팅 후 그만큼 뒤 한 번만 실행.
 */
export type ScheduleType = 'CRON' | 'FIXED_RATE' | 'FIXED_DELAY' | 'INITIAL_DELAY';

// 알려진 주기 종류 전수 — 화면 코드콤보 시드(SCHEDULE_TYPE)·전략 레지스트리 키와 정합을 맞추는 기준.
export const SCHEDULE_TYPES: readonly ScheduleType[] = [
  'CRON',
  'FIXED_RATE',
  'FIXED_DELAY',
  'INITIAL_DELAY',
];

/** 문자열이 알려진 주기 종류인지 — 잡 행의 schedule_type 가 유효한지 판정한다(미지값은 등록 거부). */
export function isScheduleType(value: string): value is ScheduleType {
  return (SCHEDULE_TYPES as readonly string[]).includes(value);
}
