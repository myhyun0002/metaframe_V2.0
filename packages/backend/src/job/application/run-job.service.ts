import { Inject, Injectable, Logger } from '@nestjs/common';
import { TENANT_CONTEXT } from '../../shared/tenant/tenant-context';
import { RequestTenantContext } from '../../shared/tenant/request-tenant-context';
import { failurePatch, skipPatch, successPatch } from '../domain/model/job';
import { JOB_REPOSITORY, JobRepository } from '../domain/port/out/job-repository.port';
import { SchedulableRegistry } from './schedulable-registry';
import { JobRunOutcome, RunJobUseCase } from './port/in/run-job.use-case';

/**
 * 단건 잡 실행 서비스 — 스케줄 발화와 수동 실행(▶)이 공유하는 입력 포트 구현.
 *
 * 역할: 잡을 id 로 읽어 @Schedulable 화이트리스트를 확인하고(밖이면 실행하지 않고 거부 — RCE 차단),
 *       통과하면 잡의 domainId 로 테넌트 컨텍스트를 감아(ALS run) 메서드를 호출한다. 성공/실패를
 *       카운터·last_result(UTC 시각)에 기록하고 예외를 격리한다 — 한 잡의 실패가 엔진·다른 잡을 흔들지
 *       않는다. 결과(JobRunOutcome)는 호출자(스케줄러는 무시·수동은 토스트/400 변환)가 해석한다.
 * 운영: 스케줄러는 프로세스 전역 실행이라 요청 테넌트가 없다 — 잡 행의 domainId 를 명시적으로 감아
 *       잡이 접근하는 테넌트 스코프 데이터가 깨지지 않게 한다.
 */
@Injectable()
export class RunJobService implements RunJobUseCase {
  private readonly logger = new Logger(RunJobService.name);

  constructor(
    @Inject(JOB_REPOSITORY) private readonly jobs: JobRepository,
    @Inject(TENANT_CONTEXT) private readonly tenant: RequestTenantContext,
    private readonly schedulable: SchedulableRegistry,
  ) {}

  async run(jobId: string): Promise<JobRunOutcome> {
    const job = await this.jobs.findById(jobId);
    if (!job) return { status: 'rejected', message: `잡 '${jobId}' 가 없어요.` };

    const handle = this.schedulable.lookup(job.service, job.method);
    if (!handle) {
      // 화이트리스트 밖은 실행하지 않는다 — 사유를 남기고 거부(수동 실행은 이 결과를 400으로 바꾼다).
      const reason = `화이트리스트 밖 호출 차단: ${job.service}.${job.method} 에 @Schedulable 이 없어요`;
      await this.jobs.recordResult(jobId, skipPatch(this.nowIso(), reason));
      return { status: 'rejected', message: reason };
    }

    try {
      // 잡의 테넌트로 컨텍스트를 감아 메서드를 호출한다 — 비동기 흐름 전체가 이 domainId 로 스코프된다.
      await this.tenant.run(job.domainId, async () => handle.invoke(job.methodParam));
      await this.jobs.recordResult(jobId, successPatch(job, this.nowIso()));
      return { status: 'ok', message: `실행 완료: ${job.service}.${job.method}` };
    } catch (error) {
      // 실행 예외 격리 — ng_count 와 사유만 기록하고 던지지 않는다(엔진·타 잡 보호).
      const reason = (error as Error).message ?? '알 수 없는 오류';
      await this.jobs.recordResult(jobId, failurePatch(job, this.nowIso(), reason));
      this.logger.error(`잡 실행 실패 (id=${jobId}, ${job.service}.${job.method}): ${reason}`);
      return { status: 'failed', message: `실행 실패: ${reason}` };
    }
  }

  /** 결과 기록용 현재 시각(UTC ISO 8601) — 표시 변환은 화면이 한다(§3.18). */
  private nowIso(): string {
    return new Date().toISOString();
  }
}
