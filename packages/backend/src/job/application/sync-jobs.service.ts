import { Inject, Injectable, Logger } from '@nestjs/common';
import { skipPatch } from '../domain/model/job';
import { JOB_REPOSITORY, JobRepository } from '../domain/port/out/job-repository.port';
import { SCHEDULER_PORT, SchedulerPort } from '../domain/port/out/scheduler.port';
import { SchedulableRegistry } from './schedulable-registry';
import { findScheduleStrategy } from './schedule-strategy';
import { RUN_JOB_USE_CASE, RunJobUseCase } from './port/in/run-job.use-case';
import { SyncJobsUseCase } from './port/in/sync-jobs.use-case';

/**
 * 잡→스케줄러 재동기화 서비스 — jobs(SSOT)를 스케줄러 레지스트리에 반영하는 입력 포트 구현.
 *
 * 역할: 부팅·CRUD 저장 후 호출된다. 현재 등록을 모두 해제하고 jobs 전체를 다시 읽어, is_active=true 이며
 *       주기 종류가 유효하고 @Schedulable 화이트리스트를 통과한 잡만 전략 레지스트리로 등록한다(분기 0).
 *       등록 못 한 활성 잡은 last_result 에 사유를 남겨 가시화한다(침묵 금지). 발화 콜백은 RunJobUseCase
 *       단건 실행으로 위임한다(결과 기록·예외 격리는 거기서).
 * 운영: 잡 이름 = 잡 id(uuid·전역 유일). 레지스트리는 jobs 의 파생이라 매 동기화가 jobs 를 권위로 수렴시킨다.
 *       프로세스 전역 동작이다 — 한 잡의 등록 실패가 다른 잡 등록을 막지 않는다(개별 격리).
 */
@Injectable()
export class SyncJobsService implements SyncJobsUseCase {
  private readonly logger = new Logger(SyncJobsService.name);

  constructor(
    @Inject(JOB_REPOSITORY) private readonly jobs: JobRepository,
    @Inject(SCHEDULER_PORT) private readonly scheduler: SchedulerPort,
    private readonly schedulable: SchedulableRegistry,
    @Inject(RUN_JOB_USE_CASE) private readonly runJob: RunJobUseCase,
  ) {}

  async resync(): Promise<void> {
    // 현재 등록을 전부 해제한다 — jobs 를 권위로 깨끗이 재구성한다(파생 일치).
    for (const name of this.scheduler.names()) this.scheduler.remove(name);

    const all = await this.jobs.findAll();
    let registered = 0;
    for (const job of all) {
      if (!job.isActive) continue;
      const strategy = findScheduleStrategy(job.scheduleType);
      if (!strategy) {
        await this.reject(job.id, `알 수 없는 주기 종류 '${job.scheduleType}'`);
        continue;
      }
      const handle = this.schedulable.lookup(job.service, job.method);
      if (!handle) {
        await this.reject(job.id, `화이트리스트 밖 호출: ${job.service}.${job.method} 에 @Schedulable 이 없어요`);
        continue;
      }
      try {
        // 발화 콜백은 단건 실행으로 위임한다 — 매 발화마다 최신 잡을 다시 읽어 결과를 기록한다.
        // 완료를 await 해 FIXED_DELAY 가 "완료 후 지연"으로 다음을 예약하게 한다(결과는 내부 기록·여기선 버린다).
        strategy(this.scheduler, job.id, job.schedValue, async () => {
          await this.runJob.run(job.id);
        });
        registered += 1;
      } catch (error) {
        // 주기 값 오류 등 등록 자체 실패도 사유를 남기고 다음 잡으로 넘어간다(부분 격리).
        await this.reject(job.id, `등록 실패: ${(error as Error).message}`);
      }
    }
    this.logger.log(`잡 재동기화 — 활성 등록 ${registered}/${all.length}`);
  }

  /** 등록 거부 — 카운터는 건드리지 않고 last_result 에 사유만 남긴다(가시화). */
  private async reject(jobId: string, reason: string): Promise<void> {
    await this.jobs.recordResult(jobId, skipPatch(new Date().toISOString(), reason));
    this.logger.warn(`잡 등록 스킵 (id=${jobId}): ${reason}`);
  }
}
