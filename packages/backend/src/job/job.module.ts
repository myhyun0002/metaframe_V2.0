import { Module, Provider } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformModule } from '../platform/adapter/platform.module';
import { RunJobService } from './application/run-job.service';
import { SchedulableRegistry } from './application/schedulable-registry';
import { SyncJobsService } from './application/sync-jobs.service';
import { ToggleJobService } from './application/toggle-job.service';
import { RUN_JOB_USE_CASE } from './application/port/in/run-job.use-case';
import { SYNC_JOBS_USE_CASE } from './application/port/in/sync-jobs.use-case';
import { TOGGLE_JOB_USE_CASE } from './application/port/in/toggle-job.use-case';
import { NestSchedulerAdapter } from './adapter/out/scheduler/nest-scheduler.adapter';
import { JobOrmEntity } from './adapter/out/persistence/job.orm-entity';
import { TypeormJobRepository } from './adapter/out/persistence/typeorm-job-repository';
import { JOB_REPOSITORY } from './domain/port/out/job-repository.port';
import { SCHEDULER_PORT } from './domain/port/out/scheduler.port';
import { JobBootstrap } from './job-bootstrap';

/**
 * job 모듈 조립 — DB 주도 동적 스케줄러(opt-in). 올린 호스트만 주기 작업 엔진이 켜진다.
 *
 * 무엇: jobs(SSOT) 행이 스케줄을 구동한다 — 부팅 시 is_active 잡을 SchedulerRegistry 에 등록하고,
 *       화면 [실행] 버튼이 부르는 수동 실행 액션을 제공하며, /data/jobs 저장 후 재동기화한다.
 *       @Schedulable 단 메서드만 실행 대상이 된다(화이트리스트·RCE 차단).
 * 운영: ScheduleModule.forRoot()로 동적 스케줄러를, DiscoveryModule 로 @Schedulable 수집을 켠다.
 *       PlatformModule 의 테넌트 해석·ActionRegistry·EntityWriteNotifier(쓰기 알림기)를 공유한다.
 *       JobOrmEntity 는 forFeature + 호스트 autoLoadEntities 로 메인 DataSource 에 합류한다(코드 소유 테이블).
 *       단일 스케줄러 인스턴스를 가정한다(다중 인스턴스 분산 락 미도입).
 */
const providers: Provider[] = [
  { provide: JOB_REPOSITORY, useClass: TypeormJobRepository },
  // SchedulerRegistry·cron 의존을 가둔 어댑터 — 동적 add/remove 의 단일 격리 지점.
  { provide: SCHEDULER_PORT, useClass: NestSchedulerAdapter },
  SchedulableRegistry,
  { provide: RUN_JOB_USE_CASE, useClass: RunJobService },
  { provide: SYNC_JOBS_USE_CASE, useClass: SyncJobsService },
  { provide: TOGGLE_JOB_USE_CASE, useClass: ToggleJobService },
  JobBootstrap,
];

@Module({
  imports: [
    ScheduleModule.forRoot(),
    DiscoveryModule,
    TypeOrmModule.forFeature([JobOrmEntity]),
    PlatformModule,
  ],
  providers,
})
export class JobModule {}
