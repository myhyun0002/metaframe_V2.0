import { Inject, Injectable, Logger } from '@nestjs/common';
import { JOB_REPOSITORY, JobRepository } from '../domain/port/out/job-repository.port';
import { JobToggleOutcome, ToggleJobUseCase } from './port/in/toggle-job.use-case';
import { SYNC_JOBS_USE_CASE, SyncJobsUseCase } from './port/in/sync-jobs.use-case';

/**
 * 잡 활성 토글 서비스 — 화면 [실행/중지] 버튼이 부르는 입력 포트 구현.
 *
 * 역할: 잡을 id 로 읽어 is_active 를 반전 저장하고, 스케줄러를 jobs 기준으로 재동기화한다(등록/해제 즉시
 *       반영). jobs 가 SSOT 라 토글이 곧 스케줄 시작(▶)/정지(■)다. 잡이 없으면 실행하지 않고 거부한다
 *       (수동 호출은 이 거부를 400으로 변환). 카운터·last_result 는 건드리지 않는다(실행이 아니라 상태 변경).
 * 운영: jobs 는 코드 소유 테이블(엔진 전역)이라 토글 저장·재동기화는 테넌트 스코프와 무관하다 — 실행
 *       메서드를 호출하지 않으므로 테넌트 컨텍스트를 감지 않는다(RunJobService 와 다른 점).
 */
@Injectable()
export class ToggleJobService implements ToggleJobUseCase {
  private readonly logger = new Logger(ToggleJobService.name);

  constructor(
    @Inject(JOB_REPOSITORY) private readonly jobs: JobRepository,
    @Inject(SYNC_JOBS_USE_CASE) private readonly sync: SyncJobsUseCase,
  ) {}

  async toggle(jobId: string): Promise<JobToggleOutcome> {
    const job = await this.jobs.findById(jobId);
    if (!job) return { status: 'rejected', isActive: false, message: `잡 '${jobId}' 가 없어요.` };

    const next = !job.isActive; // 현재 상태를 반전 — true=스케줄 시작·false=정지
    await this.jobs.setActive(jobId, next);
    // 저장 직후 스케줄러를 jobs 기준으로 다시 맞춘다 — 활성이면 등록, 비활성이면 해제(즉시 반영).
    await this.sync.resync();
    this.logger.log(`잡 토글 (id=${jobId}): is_active=${next}`);
    return { status: 'ok', isActive: next, message: next ? '활성화됨' : '중지됨' };
  }
}
