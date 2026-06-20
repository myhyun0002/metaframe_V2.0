import { Injectable, Logger } from '@nestjs/common';

/** 엔티티 쓰기 후 호출되는 리스너 — 어느 엔티티가 저장됐는지(이름)를 받는다. 비동기 가능. */
export type EntityWriteListener = (entityName: string) => Promise<void> | void;

/**
 * 엔티티 쓰기 알림기 — 제네릭 데이터 저장(/data/:entity bulk) 후 후속 동작을 분기 없이 붙이는 확장점.
 *
 * 무엇: 엔티티 이름으로 리스너를 등록(on)하고, 쓰기 직후 notify(이름)가 그 엔티티의 리스너들을 부른다.
 *       ActionRegistry 와 동형의 순수 등록형 인프라다(어떤 도메인·엔티티도 모른다). 그래서 shared 에 둔다 —
 *       제네릭 데이터 엔진(쓰기 측)과 그 엔티티를 adopt 한 모듈(구독 측)이 같은 인스턴스를 공유한다.
 * 역할: 코드 소유 테이블을 메타 adopt 해 /data 로 관리할 때, 저장이 일으켜야 하는 부수효과(예: 스케줄러
 *       재동기화)를 L1 코드 수정 없이 모듈이 붙이는 지점이다. 리스너가 없으면 notify 는 무동작이다.
 * 운영: 프로세스 메모리 상태. 한 리스너의 실패가 저장 트랜잭션을 되돌리지 않고 다른 리스너를 막지 않는다
 *       (쓰기는 이미 커밋됐고 후속 동기화는 격리된다) — 실패는 error 로그로 가시화한다.
 */
@Injectable()
export class EntityWriteNotifier {
  private readonly logger = new Logger(EntityWriteNotifier.name);
  private readonly listeners = new Map<string, EntityWriteListener[]>();

  /** 한 엔티티의 쓰기 후 리스너를 등록한다 — 부팅 시 모듈이 자기 엔티티에 붙인다. */
  on(entityName: string, listener: EntityWriteListener): void {
    const list = this.listeners.get(entityName) ?? [];
    list.push(listener);
    this.listeners.set(entityName, list);
  }

  /** 엔티티 쓰기 직후 호출 — 그 엔티티 리스너들을 순서대로 부르고 각 실패를 격리한다. */
  async notify(entityName: string): Promise<void> {
    const list = this.listeners.get(entityName);
    if (!list || list.length === 0) return;
    for (const listener of list) {
      try {
        await listener(entityName);
      } catch (error) {
        this.logger.error(`엔티티 쓰기 후속 처리 실패 (entity=${entityName}): ${(error as Error).message}`);
      }
    }
  }
}
