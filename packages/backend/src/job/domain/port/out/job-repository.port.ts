import { Job, JobResultPatch } from '../../model/job';

export const JOB_REPOSITORY = Symbol('JOB_REPOSITORY');

/**
 * 잡 저장소 출력 포트 — jobs(SSOT) 행을 읽고 실행 결과를 기록하는 계약. DB 접근을 한 곳으로 모은다(§3.7).
 *
 * 역할: 스케줄러 엔진이 전 잡을 로드해 등록하고(findAll — 프로세스 전역이라 테넌트 무관 전체), 수동/스케줄
 *       실행이 단건을 찾아(findById) 결과 패치를 기록(recordResult)한다. 도메인은 이 포트만 알고,
 *       TypeORM 구현은 어댑터(TypeormJobRepository)에 가둔다.
 */
export interface JobRepository {
  /** 전 도메인의 잡 전체를 읽는다 — 스케줄러는 프로세스 전역 실행이라 테넌트로 좁히지 않는다. */
  findAll(): Promise<Job[]>;
  /** 잡 한 건을 id 로 찾는다(없으면 null) — 실행 직전 최신 카운터 확보용. */
  findById(id: string): Promise<Job | null>;
  /** 활성 상태만 갱신한다 — 화면 [실행/중지] 토글이 is_active 를 뒤집어 저장한다(다른 컬럼 불변). */
  setActive(id: string, isActive: boolean): Promise<void>;
  /** 실행/스킵 결과 패치를 기록한다 — 변한 카운터와 최근결과만 갱신(updated_at 은 자동). */
  recordResult(id: string, patch: JobResultPatch): Promise<void>;
}
