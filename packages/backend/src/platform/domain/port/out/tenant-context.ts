export const TENANT_CONTEXT = Symbol('TENANT_CONTEXT');

/**
 * 현재 요청의 테넌트 해석 출력 포트 — "이 요청이 어느 테넌트(domains.id) 소속인가"의 계약.
 *
 * 역할: platform 리포지토리·캐시가 모든 읽기/쓰기를 테넌트로 스코프할 때 쓰는 domainId 의 단일 공급원.
 * 운영: 지금은 정적 어댑터(부팅 시 기본 도메인 해석·고정 반환)가 꽂혀 있다. 서브도메인/헤더 실해석이
 *       필요해지면 어댑터만 교체한다 — 포트·호출측(리포지토리·캐시)은 불변.
 */
export interface TenantContext {
  /** 현재 요청이 속한 테넌트의 domains.id(bigint)를 반환한다(부팅 완료 후 항상 값이 있다). */
  domainId(): number;
}
