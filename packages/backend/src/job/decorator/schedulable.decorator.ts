import { SetMetadata } from '@nestjs/common';

// @Schedulable 메타 키 — Reflector 가 메서드에서 이 키로 옵션을 읽어 화이트리스트를 구성한다.
export const SCHEDULABLE_METADATA = 'metaframe:schedulable';

/** @Schedulable 옵션 — 잡 행의 service/method 와 맞출 키. 비우면 클래스명·메서드명이 기본값. */
export interface SchedulableOptions {
  // 잡 행 service 와 맞출 키(없으면 provider 클래스명).
  service?: string;
  // 잡 행 method 와 맞출 키(없으면 메서드명).
  method?: string;
}

/**
 * 메서드를 스케줄 가능 화이트리스트에 등록하는 데코레이터(공개 표면).
 *
 * 무엇: 이 데코레이터가 달린 메서드만 jobs 행으로 스케줄·실행될 수 있다. 부팅 시 SchedulableRegistry 가
 *       DiscoveryService 로 데코레이터 단 메서드를 수집해 {service, method}→핸들 맵을 만든다.
 * 왜: jobs.service/method 는 사용자 입력에 가까운 문자열이라, 임의 provider·메서드 호출을 허용하면 원격
 *     코드 실행(RCE)이다. 화이트리스트 밖 호출을 막는 것이 비협상 보안 경계다 — 잡 행이 가리켜도
 *     데코레이터가 없으면 등록/실행이 거부된다.
 * 운영: 소비 서비스(L2)는 주기 실행할 메서드에 이 데코레이터만 달고 jobs 행을 넣으면 스케줄된다(L1 수정 0).
 */
export function Schedulable(options: SchedulableOptions = {}): MethodDecorator {
  return SetMetadata(SCHEDULABLE_METADATA, options);
}
