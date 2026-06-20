import { BadRequestException, Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ActionRegistry } from '../shared/action/action-registry';
import { SchedulableRegistry } from './application/schedulable-registry';
import { RUN_JOB_USE_CASE, RunJobUseCase } from './application/port/in/run-job.use-case';
import { SYNC_JOBS_USE_CASE, SyncJobsUseCase } from './application/port/in/sync-jobs.use-case';
import { TOGGLE_JOB_USE_CASE, ToggleJobUseCase } from './application/port/in/toggle-job.use-case';
import { EntityWriteNotifier } from '../shared/dynamic-write/entity-write-notifier';

// jobs adopt 엔티티 이름 — /data/jobs 쓰기 후속(재동기화) 구독과 시드의 단일 출처.
export const JOB_ENTITY_NAME = 'jobs';
// 수동 실행 서버 액션 키 — 화면 [실행] 버튼(action='custom', logic 이 이 키)이 가리킨다.
export const JOB_RUN_ACTION_KEY = 'job.run';
// 활성 토글 서버 액션 키 — 화면 맨 앞 [실행/중지] 토글 버튼(toggle-action 필드타입)이 가리킨다.
export const JOB_TOGGLE_ACTION_KEY = 'job.toggle';

/** 수동 실행 입력에서 잡 id 를 뽑는다 — 선택 행(row.id) 우선, 직접 input.id 허용. 없으면 null. */
function extractJobId(input: Record<string, unknown>): string | null {
  const row = input.row as Record<string, unknown> | undefined;
  const id = (row?.id ?? input.id) as unknown;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/**
 * 잡 엔진 부팅 — 화이트리스트 수집 → 수동 실행 액션 등록 → 쓰기 후속 구독 → 초기 재동기화를 한 곳에서 한다.
 *
 * 무엇: OnApplicationBootstrap 에서 @Schedulable 을 수집하고(먼저), 화면 [실행] 버튼이 부를 서버 액션
 *       (job.run)을 ActionRegistry 에 등록하고, /data/jobs 저장 후 재동기화를 EntityWriteNotifier 에
 *       구독한 뒤, is_active=true 잡을 스케줄러에 등록한다(초기 동기화).
 * 역할: 수집과 동기화의 순서를 한 부트스트랩이 보장한다(화이트리스트가 먼저 차야 등록 판정이 옳다).
 * 운영: 수동 실행이 화이트리스트 밖이면 400(BadRequest)으로, 실행 실패면 200+실패 메시지로 응답한다.
 */
@Injectable()
export class JobBootstrap implements OnApplicationBootstrap {
  private readonly logger = new Logger(JobBootstrap.name);

  constructor(
    private readonly schedulable: SchedulableRegistry,
    private readonly actions: ActionRegistry,
    private readonly writes: EntityWriteNotifier,
    @Inject(RUN_JOB_USE_CASE) private readonly runJob: RunJobUseCase,
    @Inject(SYNC_JOBS_USE_CASE) private readonly sync: SyncJobsUseCase,
    @Inject(TOGGLE_JOB_USE_CASE) private readonly toggle: ToggleJobUseCase,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.schedulable.collect();
    this.registerRunAction();
    this.registerToggleAction();
    // jobs 저장(추가/삭제/토글/주기 변경) 직후 스케줄러를 jobs 기준으로 다시 맞춘다(SSOT 즉시 반영).
    this.writes.on(JOB_ENTITY_NAME, () => this.sync.resync());
    await this.sync.resync();
  }

  /** 수동 실행 서버 액션 — 선택 행의 잡을 즉시 실행한다(거부=400·실패=실패 메시지·성공=성공 메시지). */
  private registerRunAction(): void {
    // 재등록 방지 — 같은 ActionRegistry 인스턴스를 공유하는 호스트에서 두 번 등록되지 않게.
    if (this.actions.has(JOB_RUN_ACTION_KEY)) return;
    this.actions.register({
      key: JOB_RUN_ACTION_KEY,
      run: async ({ input }) => {
        const jobId = extractJobId(input);
        if (!jobId) return { ok: false, message: '실행할 잡을 먼저 선택해 주세요.' };
        const outcome = await this.runJob.run(jobId);
        // 화이트리스트 밖/잡 없음은 설정·보안 문제라 400 으로 또렷이 거부한다.
        if (outcome.status === 'rejected') throw new BadRequestException(outcome.message);
        return { ok: outcome.status === 'ok', message: outcome.message };
      },
    });
    this.logger.log(`수동 실행 액션 등록: ${JOB_RUN_ACTION_KEY}`);
  }

  /** 활성 토글 서버 액션 — 잡의 is_active 를 뒤집어 저장·재동기화한다(잡 없음=400·성공=결과 메시지). */
  private registerToggleAction(): void {
    if (this.actions.has(JOB_TOGGLE_ACTION_KEY)) return;
    this.actions.register({
      key: JOB_TOGGLE_ACTION_KEY,
      run: async ({ input }) => {
        const jobId = extractJobId(input);
        if (!jobId) return { ok: false, message: '토글할 잡을 먼저 선택해 주세요.' };
        const outcome = await this.toggle.toggle(jobId);
        // 잡 없음/잘못된 id 는 설정 문제라 400 으로 또렷이 거부한다.
        if (outcome.status === 'rejected') throw new BadRequestException(outcome.message);
        return { ok: true, message: outcome.message };
      },
    });
    this.logger.log(`활성 토글 액션 등록: ${JOB_TOGGLE_ACTION_KEY}`);
  }
}
