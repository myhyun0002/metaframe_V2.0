import { AsyncLocalStorage } from 'async_hooks';
import { TenantContext } from './tenant-context';

/**
 * TenantContext 포트의 요청 인지 구현 — 요청마다 바인딩된 domainId 를 AsyncLocalStorage 로 들고,
 * 바인딩이 없으면 폴백(부팅 기본 테넌트)으로 떨어진다(CurrentPrincipalContext 와 동형 구조).
 *
 * 역할: 인증이 켜진 호스트에서 요청별 테넌트 실해석의 단일 공급원. 인증 미들웨어가 세션의 활성 domainId 로
 *       run 을 감으면, 그 요청의 모든 비동기 흐름(platform 리포지토리·캐시·동적 엔티티 저장소)이 그
 *       테넌트로 스코프된다 — 호출측 코드는 바뀌지 않는다(여전히 domainId() 동기 호출).
 * 운영: 미들웨어가 감지 않은 요청(익명·공개 라우트·인증 미도입 호스트)은 항상 폴백 테넌트로 해석된다.
 *       폴백은 정적 기본 도메인 해석기라, 인증을 켜지 않은 호스트는 현행과 동일하게 동작한다(파리티).
 */
export class RequestTenantContext implements TenantContext {
  private readonly storage = new AsyncLocalStorage<number>();

  // 요청 컨텍스트가 없을 때 쓰는 테넌트 — 정적 기본 도메인 해석기를 그대로 위임받는다.
  constructor(private readonly fallback: TenantContext) {}

  domainId(): number {
    // 바인딩된 요청이면 그 테넌트, 아니면 폴백(부팅 기본 도메인).
    return this.storage.getStore() ?? this.fallback.domainId();
  }

  /** 이후 fn 안의 모든 비동기 흐름을 이 domainId 테넌트로 감는다 — 요청 단위로 호출된다. */
  run<T>(domainId: number, fn: () => T): T {
    return this.storage.run(domainId, fn);
  }
}
