import { AsyncLocalStorage } from 'async_hooks';
import { Scope } from '../query/query-spec';
import { AuthPrincipal } from './auth-principal';

export const CURRENT_PRINCIPAL = Symbol('CURRENT_PRINCIPAL');

/**
 * 현재 요청의 principal 공유 포트 — "지금 이 요청은 누가 보냈고, 행 접근을 얼마나 좁혀야 하는가"의 계약.
 *
 * 역할: 데이터 쓰기 경로(creator_id/updater_id 기록)와 쿼리 scope 합성(행 수준 권한)이 인증 모듈을
 *       모른 채 소비하는 단일 공급원. 기본 상태는 익명(principal=null·추가 scope 없음) — 인증 모듈을
 *       켜지 않은 호스트는 현행 그대로 동작한다(비파괴 기본값).
 * 운영: 구현은 AsyncLocalStorage 한 개다. 인증 미들웨어가 요청마다 bind 로 컨텍스트를 감싸면 그 요청의
 *       모든 비동기 흐름에서 get/rowScope 가 값을 본다. 미들웨어가 없으면(미도입) 항상 익명이다.
 */
export interface CurrentPrincipal {
  /** 현재 요청의 인증된 사용자 — 익명(미인증·미도입)이면 null. */
  get(): AuthPrincipal | null;
  /** 현재 요청에 적용할 행 수준 추가 scope — 제한 없음(익명 포함)이면 빈 객체. */
  rowScope(): Scope;
}

/** bind 로 요청에 감기는 컨텍스트 — principal 과 그 권한에서 미리 합성한 행 scope. */
export interface PrincipalBinding {
  principal: AuthPrincipal;
  rowScope: Scope;
}

/**
 * CurrentPrincipal 포트의 AsyncLocalStorage 구현 — 컨텍스트가 감기지 않은 호출은 전부 익명이다.
 * 인증 미들웨어(도입 시)가 bind 의 유일한 호출자다.
 */
export class CurrentPrincipalContext implements CurrentPrincipal {
  private readonly storage = new AsyncLocalStorage<PrincipalBinding>();

  get(): AuthPrincipal | null {
    return this.storage.getStore()?.principal ?? null;
  }

  rowScope(): Scope {
    return this.storage.getStore()?.rowScope ?? {};
  }

  /** 이후 fn 안의 모든 비동기 흐름에 principal 컨텍스트를 감는다 — 요청 단위로 1회 호출된다. */
  bind<T>(binding: PrincipalBinding, fn: () => T): T {
    return this.storage.run(binding, fn);
  }
}
