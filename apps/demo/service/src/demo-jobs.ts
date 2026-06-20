import { Injectable, Logger } from '@nestjs/common';
import { Schedulable } from '@metaframe/backend';

/**
 * 데모 @Schedulable 샘플 — 무해한 하트비트 카운터(도메인 색 0). 잡 스케줄러의 살아있는 스모크 표본.
 *
 * 역할: jobs 행이 service='demo'·method='heartbeat' 로 이 메서드를 가리킨다. @Schedulable 화이트리스트에
 *       들어야 등록·실행되는 것을 증명하는 대상이다 — 데코레이터를 떼면 그 잡은 등록/수동 실행이 거부된다.
 * 운영: 토글(is_active)·▶ 수동 실행·주기 발화 때 호출돼 카운터를 올리고 로그를 남긴다. 실제 소비 서비스는
 *       이 자리(자기 모듈)에서 업무 메서드에 @Schedulable 을 달고 jobs 행으로 스케줄한다(프레임워크 수정 0).
 */
@Injectable()
export class DemoHeartbeatJob {
  private readonly logger = new Logger(DemoHeartbeatJob.name);
  private ticks = 0;

  @Schedulable({ service: 'demo', method: 'heartbeat' })
  heartbeat(param: string | null): void {
    this.ticks += 1;
    this.logger.log(`데모 하트비트 #${this.ticks}${param ? ` (${param})` : ''}`);
  }
}
