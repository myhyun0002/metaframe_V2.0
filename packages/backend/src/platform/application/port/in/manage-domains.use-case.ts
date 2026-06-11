export const MANAGE_DOMAINS_USE_CASE = Symbol('MANAGE_DOMAINS_USE_CASE');

/** 테넌트(도메인) 한 건의 표현 — super 콘솔 목록·전환 선택기가 쓰는 형태. */
export interface DomainView {
  id: number;
  name: string;
  description: string | null;
}

/** 새 도메인 입력 — 이름은 유일, 설명은 관리 메모(선택). */
export interface NewDomain {
  name: string;
  description?: string | null;
}

/**
 * 도메인(테넌트) 관리 입력 포트 — 플랫폼 운영자(super)가 테넌트를 만들고 목록을 보는 진입점.
 *
 * 역할: domains 테이블은 멀티테넌트의 루트(테넌트 레지스트리)라 그 자체는 테넌트 스코프가 아니다 — 이 포트가
 *       유일하게 cross-domain 으로 도메인을 열거/생성한다(그 외 모든 데이터는 활성 테넌트로만 스코프된다).
 * 운영: super 영역(is_super 게이트) HTTP 만 호출한다. 새 도메인을 만들면 그때부터 super 가 전환해 셋업한다.
 */
export interface ManageDomainsUseCase {
  /** 모든 도메인을 id 순으로 — super 콘솔 목록·활성 도메인 선택기가 쓴다(cross-domain). */
  list(): Promise<DomainView[]>;
  /** 새 도메인을 만든다 — 이름 중복은 미리 안내(§7.6). */
  create(input: NewDomain): Promise<DomainView>;
  /** 도메인 존재 여부 — 활성 도메인 전환 대상 검증에 쓴다. */
  exists(id: number): Promise<boolean>;
}
