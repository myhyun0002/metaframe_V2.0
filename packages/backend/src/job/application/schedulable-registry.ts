import { Injectable, Logger } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { SCHEDULABLE_METADATA, SchedulableOptions } from '../decorator/schedulable.decorator';

/** 화이트리스트 통과 핸들 — 실행할 인스턴스 메서드를 감싼다(잡이 가리킨 service.method 의 실제 호출 지점). */
export interface SchedulableHandle {
  // 맞춰진 service 키(잡 행 service 와 동일).
  service: string;
  // 맞춰진 method 키(잡 행 method 와 동일).
  method: string;
  // 메서드 호출 — 단일 문자열 인자(없으면 undefined)를 받아 결과(임의)를 돌려준다.
  invoke(param: string | null): unknown;
}

/** service.method 합성 키 — 화이트리스트 맵의 조회 키(잡 행 두 컬럼을 한 키로). */
function handleKey(service: string, method: string): string {
  return `${service}.${method}`;
}

/**
 * @Schedulable 화이트리스트 레지스트리 — 데코레이터 단 메서드만 수집해 스케줄·실행 대상을 가둔다(RCE 차단).
 *
 * 무엇: 부팅 시 collect()가 DiscoveryService 로 모든 provider 를 훑고 MetadataScanner 로 각 인스턴스의
 *       메서드를 순회해, @Schedulable 메타가 있는 메서드만 {service, method}→핸들 맵에 담는다.
 * 역할: 잡의 service/method 가 이 맵 안일 때만 등록·실행이 허용된다(lookup). 데코레이터 없는 임의
 *       메서드는 잡 행이 가리켜도 호출 불가 — 이것이 비협상 보안 경계다.
 * 운영: 프로세스 메모리 상태다. 부팅 1회 수집하고, 이후 잡 등록/실행이 lookup 으로 조회만 한다.
 */
@Injectable()
export class SchedulableRegistry {
  private readonly logger = new Logger(SchedulableRegistry.name);
  private readonly handles = new Map<string, SchedulableHandle>();

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly reflector: Reflector,
  ) {}

  /** 부팅 수집 — @Schedulable 단 메서드를 화이트리스트로 모은다(재호출 시 다시 구성). */
  collect(): void {
    this.handles.clear();
    for (const wrapper of this.discovery.getProviders()) {
      const instance = wrapper.instance as Record<string, unknown> | undefined;
      // 값이 아직 안 만들어졌거나 객체가 아닌 provider 는 메서드 메타가 없다 — 건너뛴다.
      if (!instance || typeof instance !== 'object') continue;
      const prototype = Object.getPrototypeOf(instance);
      if (!prototype) continue;
      for (const methodName of this.scanner.getAllMethodNames(prototype)) {
        const handler = instance[methodName];
        if (typeof handler !== 'function') continue;
        // 메서드에 박힌 @Schedulable 메타 — 없으면 화이트리스트 대상이 아니다.
        const meta = this.reflector.get<SchedulableOptions>(SCHEDULABLE_METADATA, handler);
        if (!meta) continue;
        const service = meta.service ?? (instance.constructor as { name: string }).name;
        const method = meta.method ?? methodName;
        this.handles.set(handleKey(service, method), {
          service,
          method,
          invoke: (param) => (instance[methodName] as (p: string | null) => unknown).call(instance, param),
        });
      }
    }
    this.logger.log(
      `@Schedulable 화이트리스트 수집 ${this.handles.size}건: ${[...this.handles.keys()].join(', ') || '없음'}`,
    );
  }

  /** 잡의 service/method 가 화이트리스트 안이면 핸들을, 밖이면 null 을 돌려준다. */
  lookup(service: string, method: string): SchedulableHandle | null {
    return this.handles.get(handleKey(service, method)) ?? null;
  }
}
