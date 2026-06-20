import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { ScheduledRun, SchedulerPort } from '../../../domain/port/out/scheduler.port';

// 등록 종류 — remove 가 종류별로 올바른 해제 API 를 고르도록 이름마다 보관한다.
type EntryKind = 'cron' | 'interval' | 'timeout' | 'fixed-delay';

/**
 * 동적 스케줄러 포트의 @nestjs/schedule 구현 — SchedulerRegistry·cron 을 한 곳에 가둔다(도메인 순수성 보존).
 *
 * 무엇: cron/interval/timeout 등록을 SchedulerRegistry 에 위임하고, FIXED_DELAY 는 네이티브가 없어
 *       엔진이 소유하는 자기 재예약 타임아웃 루프로 구현한다(이전 실행이 끝난 뒤 다시 예약 — 겹침 0).
 * 역할: SchedulerRegistry·CronJob 의존은 이 파일에만 존재한다 — 라이브러리 버전업으로 깨지면 여기만 고친다.
 *       발화 콜백의 예외를 한 번 더 감싼다(이중 격리 — 콜백 자체가 던져도 타이머가 죽지 않게).
 * 운영: remove 는 종류에 맞는 해제 API 를 부르고, FIXED_DELAY 는 취소 플래그로 다음 재예약을 끊는다.
 *       모듈 종료 시 자기 소유 타이머(FIXED_DELAY)를 정리한다(나머지는 ScheduleModule 이 정리).
 */
@Injectable()
export class NestSchedulerAdapter implements SchedulerPort, OnModuleDestroy {
  private readonly logger = new Logger(NestSchedulerAdapter.name);
  // 등록된 이름 → 종류. remove 의 해제 API 선택과 names() 의 출처.
  private readonly entries = new Map<string, EntryKind>();
  // FIXED_DELAY 자기 소유 타이머 — 재예약마다 갱신한다(SchedulerRegistry 는 같은 이름 중복을 막아 직접 보관).
  private readonly fixedDelayTimers = new Map<string, NodeJS.Timeout>();
  // remove 된 FIXED_DELAY 이름 — 진행 중 실행이 끝난 뒤 다음 재예약을 끊는 가드.
  private readonly fixedDelayCancelled = new Set<string>();

  constructor(private readonly registry: SchedulerRegistry) {}

  addCron(name: string, cronExpr: string, fn: ScheduledRun): void {
    const job = CronJob.from({ cronTime: cronExpr, onTick: () => void this.safe(name, fn) });
    this.registry.addCronJob(name, job);
    job.start();
    this.entries.set(name, 'cron');
  }

  addInterval(name: string, ms: number, fn: ScheduledRun): void {
    const ref = setInterval(() => void this.safe(name, fn), ms);
    this.registry.addInterval(name, ref);
    this.entries.set(name, 'interval');
  }

  addTimeout(name: string, ms: number, fn: ScheduledRun): void {
    const ref = setTimeout(() => void this.safe(name, fn), ms);
    this.registry.addTimeout(name, ref);
    this.entries.set(name, 'timeout');
  }

  addFixedDelay(name: string, ms: number, fn: ScheduledRun): void {
    this.fixedDelayCancelled.delete(name);
    this.entries.set(name, 'fixed-delay');
    this.armFixedDelay(name, ms, fn);
  }

  /** 자기 재예약 — 실행이 끝난 뒤 취소되지 않았으면 같은 지연으로 다음 타이머를 건다(엔진 소유 루프). */
  private armFixedDelay(name: string, ms: number, fn: ScheduledRun): void {
    const timer = setTimeout(async () => {
      await this.safe(name, fn);
      if (!this.fixedDelayCancelled.has(name)) this.armFixedDelay(name, ms, fn);
    }, ms);
    this.fixedDelayTimers.set(name, timer);
  }

  remove(name: string): void {
    const kind = this.entries.get(name);
    if (!kind) return;
    // 종류별 해제 — 이미 발화·소실된 1회성(timeout)은 레지스트리에 없을 수 있어 감싼다.
    try {
      if (kind === 'cron') this.registry.deleteCronJob(name);
      else if (kind === 'interval') this.registry.deleteInterval(name);
      else if (kind === 'timeout') this.registry.deleteTimeout(name);
      else this.cancelFixedDelay(name);
    } catch (error) {
      this.logger.warn(`스케줄 해제 경고 (name=${name}, kind=${kind}): ${(error as Error).message}`);
    }
    this.entries.delete(name);
  }

  names(): string[] {
    return [...this.entries.keys()];
  }

  async onModuleDestroy(): Promise<void> {
    // 자기 소유 FIXED_DELAY 타이머만 정리한다 — cron/interval/timeout 은 ScheduleModule 이 종료 시 정리.
    for (const name of [...this.fixedDelayTimers.keys()]) this.cancelFixedDelay(name);
  }

  /** FIXED_DELAY 취소 — 다음 재예약을 끊고 현재 타이머를 지운다. */
  private cancelFixedDelay(name: string): void {
    this.fixedDelayCancelled.add(name);
    const timer = this.fixedDelayTimers.get(name);
    if (timer) clearTimeout(timer);
    this.fixedDelayTimers.delete(name);
  }

  /** 발화 콜백 이중 격리 — 콜백이 던져도 타이머/엔진이 죽지 않게 잡아 로그만 남긴다. */
  private async safe(name: string, fn: ScheduledRun): Promise<void> {
    try {
      await fn();
    } catch (error) {
      this.logger.error(`스케줄 발화 실패 (name=${name}): ${(error as Error).message}`);
    }
  }
}
