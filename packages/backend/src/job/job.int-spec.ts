import { randomUUID } from 'crypto';
import { AddressInfo } from 'net';
import { INestApplication, Injectable, Module } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TENANT_CONTEXT, TenantContext } from '../shared/tenant/tenant-context';
import { DEFAULT_DOMAIN_NAME } from '../platform/adapter/out/tenant/static-tenant-context';
import { buildPlatformDataSourceOptions } from '../platform/adapter/out/persistence/typeorm.options';
import {
  GENERIC_DATA_USE_CASE,
  GenericDataUseCase,
} from '../platform/dynamic-entity/application/port/in/generic-data.use-case';
import { DynamicEntityModule } from '../platform/dynamic-entity/adapter/dynamic-entity.module';
import { Schedulable } from './decorator/schedulable.decorator';
import { JobOrmEntity } from './adapter/out/persistence/job.orm-entity';
import { JobModule } from './job.module';
import { seedJobs } from './job-seed';
import { RUN_JOB_USE_CASE, RunJobUseCase } from './application/port/in/run-job.use-case';
import { SYNC_JOBS_USE_CASE, SyncJobsUseCase } from './application/port/in/sync-jobs.use-case';
import { TOGGLE_JOB_USE_CASE, ToggleJobUseCase } from './application/port/in/toggle-job.use-case';
import { SCHEDULER_PORT, SchedulerPort } from './domain/port/out/scheduler.port';

/**
 * 테스트용 @Schedulable 샘플 — 무해한 카운터(ok)와 일부러 던지는 메서드(boom). 도메인 색 0.
 * 화이트리스트(@Schedulable)에 들어야 등록·실행되는지, 예외가 격리되는지 검증하는 대상이다.
 */
@Injectable()
class TestSchedulableProvider {
  ticks = 0;
  lastParam: string | null = null;

  @Schedulable({ service: 'TestJobs', method: 'tick' })
  tick(param: string | null): void {
    this.ticks += 1;
    this.lastParam = param;
  }

  @Schedulable({ service: 'TestJobs', method: 'boom' })
  boom(): void {
    throw new Error('일부러 실패');
  }

  // 데코레이터 없는 메서드 — 잡이 가리켜도 화이트리스트 밖이라 호출되면 안 된다(RCE 가드).
  secret(): void {
    this.ticks += 1000;
  }
}

@Module({ providers: [TestSchedulableProvider] })
class TestSchedulableModule {}

describe('job 모듈 통합 (K1 adopt·동적 엔진·화이트리스트·실행·실주기)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let tenant: TenantContext;
  let data: GenericDataUseCase;
  let runJob: RunJobUseCase;
  let sync: SyncJobsUseCase;
  let toggle: ToggleJobUseCase;
  let scheduler: SchedulerPort;
  let sample: TestSchedulableProvider;
  let baseUrl: string;

  /** 잡 행을 repo 로 직접 insert 한다(id·domain_id 명시). 엔진 등록/실행 검증용. */
  async function insertJob(over: Partial<JobOrmEntity>): Promise<string> {
    const id = randomUUID();
    await dataSource.getRepository(JobOrmEntity).save({
      id,
      domainId: tenant.domainId(),
      service: 'TestJobs',
      method: 'tick',
      methodParam: null,
      description: null,
      okCount: 0,
      ngCount: 0,
      isActive: true,
      scheduleType: 'FIXED_RATE',
      schedValue: '60000',
      lastResult: null,
      creatorId: null,
      updaterId: null,
      ...over,
    });
    return id;
  }

  /** 현재 잡 행 1건(카운터·결과 확인). */
  async function jobRow(id: string): Promise<JobOrmEntity | null> {
    return dataSource.getRepository(JobOrmEntity).findOne({ where: { id } });
  }

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        DynamicEntityModule,
        JobModule,
        TestSchedulableModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    await app.listen(0);
    baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;

    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );

    data = app.get<GenericDataUseCase>(GENERIC_DATA_USE_CASE, { strict: false });
    runJob = app.get<RunJobUseCase>(RUN_JOB_USE_CASE, { strict: false });
    sync = app.get<SyncJobsUseCase>(SYNC_JOBS_USE_CASE, { strict: false });
    toggle = app.get<ToggleJobUseCase>(TOGGLE_JOB_USE_CASE, { strict: false });
    scheduler = app.get<SchedulerPort>(SCHEDULER_PORT, { strict: false });
    sample = app.get(TestSchedulableProvider);

    // jobs 편입(adopt) + 화면 메타 시드 — /data/jobs 경로를 켠다.
    await seedJobs(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    // 각 테스트 격리 — 잡 전부 비우고 스케줄러 등록도 해제.
    await dataSource.getRepository(JobOrmEntity).clear();
    await sync.resync();
    sample.ticks = 0;
    sample.lastParam = null;
  });

  // ── K1 — 코드 소유 테이블 adopt + /data 표준 컬럼 자동 충전 ───────────────────────────

  it('K1: /data/jobs bulk insert 가 표준 컬럼(id uuid·domain_id·감사)을 서버 권위로 채운다', async () => {
    await data.saveBulk('jobs', {
      created: [
        {
          service: 'TestJobs',
          method: 'tick',
          description: '데모 잡',
          schedule_type: 'FIXED_RATE',
          sched_value: '60000',
          is_active: false,
        },
      ],
    });
    const rows: { id: string; domain_id: string; creator_id: string | null; ok_count: string }[] =
      await dataSource.query(`SELECT id, domain_id, creator_id, ok_count FROM jobs`);
    expect(rows).toHaveLength(1);
    // id 는 uuid(앱 생성), domain_id 는 현재 테넌트, 감사·카운터는 기본값.
    expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Number(rows[0].domain_id)).toBe(tenant.domainId());
    expect(rows[0].creator_id).toBeNull();
    expect(Number(rows[0].ok_count)).toBe(0);
  });

  it('K1: /data/jobs 그리드 조회가 테넌트·감사 컬럼을 떼고 비즈니스 컬럼을 돌려준다', async () => {
    await insertJob({ description: '조회용', service: 'TestJobs', method: 'tick' });
    const page = await data.getPage('jobs', {});
    expect(page!.total).toBe(1);
    const row = page!.items[0];
    expect(row.service).toBe('TestJobs');
    expect(row.domain_id).toBeUndefined();
    expect(row.creator_id).toBeUndefined();
  });

  // ── 동적 엔진 — 등록·재동기화·토글 ─────────────────────────────────────────────

  it('is_active=true 잡만 스케줄러에 등록된다(resync)', async () => {
    const active = await insertJob({ isActive: true, method: 'tick' });
    await insertJob({ isActive: false, method: 'boom' });
    await sync.resync();
    expect(scheduler.names()).toContain(active);
    expect(scheduler.names()).toHaveLength(1);
  });

  it('토글 저장(/data bulk) → 쓰기 후속이 스케줄러를 재동기화한다(死메타0)', async () => {
    const id = await insertJob({ isActive: false });
    expect(scheduler.names()).not.toContain(id);
    // is_active 를 켜서 저장 → EntityWriteNotifier → resync → 등록.
    await data.saveBulk('jobs', { updated: [{ id, is_active: true }] });
    expect(scheduler.names()).toContain(id);
    // 다시 끄면 해제.
    await data.saveBulk('jobs', { updated: [{ id, is_active: false }] });
    expect(scheduler.names()).not.toContain(id);
  });

  it('활성 토글 — is_active 를 뒤집어 저장하고 스케줄러를 등록/해제한다(▶↔■)', async () => {
    const id = await insertJob({ isActive: false, service: 'TestJobs', method: 'tick' });
    expect(scheduler.names()).not.toContain(id);

    // 비활성 → 토글 → 활성: is_active=true 저장 + 스케줄러 등록.
    const on = await toggle.toggle(id);
    expect(on.status).toBe('ok');
    expect(on.isActive).toBe(true);
    expect((await jobRow(id))!.isActive).toBe(true);
    expect(scheduler.names()).toContain(id);

    // 활성 → 토글 → 비활성: is_active=false 저장 + 스케줄러 해제.
    const off = await toggle.toggle(id);
    expect(off.status).toBe('ok');
    expect(off.isActive).toBe(false);
    expect((await jobRow(id))!.isActive).toBe(false);
    expect(scheduler.names()).not.toContain(id);
  });

  it('토글 HTTP — 잡 있음=200 ok·메시지, 없는 id=400(설정 거부)', async () => {
    const id = await insertJob({ isActive: false });

    const okRes = await fetch(`${baseUrl}/actions/job.toggle`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: { id } }),
    });
    expect(okRes.status).toBe(200);
    expect(((await okRes.json()) as { ok: boolean }).ok).toBe(true);
    expect((await jobRow(id))!.isActive).toBe(true);

    const badRes = await fetch(`${baseUrl}/actions/job.toggle`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: { id: randomUUID() } }),
    });
    expect(badRes.status).toBe(400);
  });

  // ── 화이트리스트(RCE 가드) ────────────────────────────────────────────────────

  it('화이트리스트 밖 service/method 는 등록 거부 + last_result 사유(스킵·카운터 불변)', async () => {
    const id = await insertJob({ service: 'Evil', method: 'hack', isActive: true });
    await sync.resync();
    expect(scheduler.names()).not.toContain(id);
    const row = await jobRow(id);
    expect(row!.lastResult).toContain('화이트리스트 밖');
    expect(row!.okCount).toBe(0);
    expect(row!.ngCount).toBe(0);
  });

  it('데코레이터 없는 메서드(secret)는 화이트리스트 밖 — 호출되지 않는다', async () => {
    const id = await insertJob({ service: 'TestJobs', method: 'secret' });
    const outcome = await runJob.run(id);
    expect(outcome.status).toBe('rejected');
    expect(sample.ticks).toBe(0); // secret 가 절대 안 불린다.
  });

  it('수동 실행 HTTP — 화이트리스트 안=200 ok, 밖=400(RCE 가드 실증)', async () => {
    const good = await insertJob({ service: 'TestJobs', method: 'tick' });
    const bad = await insertJob({ service: 'Evil', method: 'hack' });

    const okRes = await fetch(`${baseUrl}/actions/job.run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: { id: good } }),
    });
    expect(okRes.status).toBe(200);
    expect(((await okRes.json()) as { ok: boolean }).ok).toBe(true);

    const badRes = await fetch(`${baseUrl}/actions/job.run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: { id: bad } }),
    });
    expect(badRes.status).toBe(400);
  });

  // ── 실행 결과·예외 격리 ────────────────────────────────────────────────────────

  it('실행 성공 → ok_count++·last_result OK, 메서드가 인자를 받는다', async () => {
    const id = await insertJob({ service: 'TestJobs', method: 'tick', methodParam: 'hello' });
    const outcome = await runJob.run(id);
    expect(outcome.status).toBe('ok');
    expect(sample.ticks).toBe(1);
    expect(sample.lastParam).toBe('hello');
    const row = await jobRow(id);
    expect(row!.okCount).toBe(1);
    expect(row!.lastResult).toContain('OK');
  });

  it('실행 실패(메서드 예외) → ng_count++·last_result ERR, 던지지 않는다(격리)', async () => {
    const id = await insertJob({ service: 'TestJobs', method: 'boom' });
    const outcome = await runJob.run(id);
    expect(outcome.status).toBe('failed');
    const row = await jobRow(id);
    expect(row!.ngCount).toBe(1);
    expect(row!.lastResult).toContain('ERR');
  });

  it('한 잡 실패가 다른 잡 등록/실행을 흔들지 않는다(부분 격리)', async () => {
    const bad = await insertJob({ service: 'TestJobs', method: 'boom', isActive: true });
    const good = await insertJob({ service: 'TestJobs', method: 'tick', isActive: true });
    await sync.resync(); // 둘 다 화이트리스트 통과 → 둘 다 등록.
    expect(scheduler.names()).toEqual(expect.arrayContaining([bad, good]));
    // good 수동 실행은 정상.
    expect((await runJob.run(good)).status).toBe('ok');
  });

  // ── 실제 주기 동작(死메타0 — 설정이 런타임 실동작) ───────────────────────────────

  it('FIXED_RATE 50ms 잡이 실제로 반복 발화한다(등록=실동작)', async () => {
    const id = await insertJob({ service: 'TestJobs', method: 'tick', scheduleType: 'FIXED_RATE', schedValue: '50', isActive: true });
    await sync.resync();
    await new Promise((resolve) => setTimeout(resolve, 180));
    scheduler.remove(id); // 더 안 돌게 해제.
    expect(sample.ticks).toBeGreaterThanOrEqual(2);
    const row = await jobRow(id);
    expect(row!.okCount).toBeGreaterThanOrEqual(2);
  });
});
