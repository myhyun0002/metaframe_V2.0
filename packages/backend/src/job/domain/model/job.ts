/**
 * 잡 도메인 모델 — 한 주기 작업(jobs 행 1건)의 순수 표현 + 실행 결과 집계 규칙. 프레임워크를 모른다.
 *
 * 무엇: "어느 service 의 어떤 method 를 어떤 주기로 실행하고, 지금까지 몇 번 성공/실패했나"를 담는다.
 *       실행 후 카운터·최근결과를 어떻게 갱신할지의 규칙(successPatch/failurePatch/skipPatch)은
 *       부수효과 없는 순수 함수라 DB·시계 없이 단위 테스트된다(실행 시각만 인자로 받는다).
 * 운영: 저장소(JobRepository)가 이 형상으로 행을 읽어 오고, 패치 함수가 만든 결과 패치를 다시 기록한다.
 */
export interface Job {
  // 잡 식별자(uuid). 스케줄러 레지스트리의 등록 이름이자 수동 실행 입력의 키.
  id: string;
  // 소속 테넌트(domains.id). 실행 시 이 값으로 테넌트 컨텍스트를 감는다(잡이 접근하는 데이터 스코프).
  domainId: number;
  // 호출 대상 provider 키(@Schedulable service 키). 화이트리스트 안일 때만 등록·실행한다.
  service: string;
  // 호출 메서드명(@Schedulable method 키).
  method: string;
  // 메서드 단일 문자열 인자(없으면 null) — 호출 메서드가 해석한다.
  methodParam: string | null;
  // 사람이 읽는 설명(없으면 null).
  description: string | null;
  // 성공 누적 횟수.
  okCount: number;
  // 실패 누적 횟수.
  ngCount: number;
  // true 인 잡만 스케줄러에 등록된다(기본 false=등록 안전).
  isActive: boolean;
  // 주기 종류(ScheduleType 문자열) — 등록 전략을 고르는 키.
  scheduleType: string;
  // 주기 값 — CRON 이면 cron 식, 나머지는 ms.
  schedValue: string;
  // 최근 실행 결과 요약(성공/실패/스킵 + UTC 시각). 없으면 null(아직 안 돈 잡).
  lastResult: string | null;
}

/** 실행/스킵 후 저장소에 기록할 결과 패치 — 변한 카운터(있을 때만)와 최근결과 문자열. */
export interface JobResultPatch {
  // 성공 기록일 때만 채워지는 새 ok_count.
  okCount?: number;
  // 실패 기록일 때만 채워지는 새 ng_count.
  ngCount?: number;
  // 항상 채워지는 최근 실행 결과 문자열(255자 이내로 자른다).
  lastResult: string;
}

// jobs.last_result 컬럼 길이 한도 — 결과 문자열을 이 길이로 자른다(DB 제약과 일치하는 고정 상수).
const LAST_RESULT_MAX = 255;

/** 결과 문자열을 컬럼 길이로 자른다 — 긴 예외 메시지가 저장 거부를 일으키지 않게 한다. */
function trim(text: string): string {
  return text.length > LAST_RESULT_MAX ? text.slice(0, LAST_RESULT_MAX) : text;
}

/** 성공 결과 패치 — ok_count 를 1 늘리고 최근결과에 성공 요약과 UTC 시각을 남긴다. */
export function successPatch(job: Job, nowIso: string): JobResultPatch {
  return { okCount: job.okCount + 1, lastResult: trim(`OK ${job.service}.${job.method} ${nowIso}`) };
}

/** 실패 결과 패치 — ng_count 를 1 늘리고 최근결과에 실패 사유와 UTC 시각을 남긴다. */
export function failurePatch(job: Job, nowIso: string, reason: string): JobResultPatch {
  return { ngCount: job.ngCount + 1, lastResult: trim(`ERR ${reason} ${nowIso}`) };
}

/** 스킵 결과 패치 — 카운터는 그대로 두고 최근결과에만 스킵 사유와 UTC 시각을 남긴다(등록/실행 거부 가시화). */
export function skipPatch(nowIso: string, reason: string): JobResultPatch {
  return { lastResult: trim(`SKIP ${reason} ${nowIso}`) };
}
