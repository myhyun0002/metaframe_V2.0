import { GridPage } from '../../../../shared/query/grid-query';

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
  /**
   * 도메인 관리 화면(메타 grid)의 한 페이지 — q/sort/dir/page/size 로 검색·정렬·페이징한 도메인 목록.
   * 선택기와 같은 cross-domain 소스(listAll)를 읽으므로, 여기서 만든 도메인이 곧 선택기에도 뜬다.
   */
  grid(raw: Record<string, string | undefined>): Promise<GridPage<DomainView>>;
  /** 새 도메인을 만든다 — 이름 중복은 미리 안내(§7.6). */
  create(input: NewDomain): Promise<DomainView>;
  /** 도메인 이름·설명을 수정한다 — 이름 중복(자기 제외)·없는 도메인은 안내(§7.6). */
  update(id: number, input: NewDomain): Promise<DomainView>;
  /**
   * 도메인 행을 지운다 — 정책 없는 primitive(딸린 계정·역할이 있어도 막지 않는다). "빈 도메인만 삭제"
   * 정책은 계정/역할을 볼 수 있는 auth 영역(SaveDomainGrid)이 호출 전에 강제한다(platform→auth 역의존 0).
   */
  remove(id: number): Promise<void>;
  /** 도메인 존재 여부 — 활성 도메인 전환 대상 검증에 쓴다. */
  exists(id: number): Promise<boolean>;
}
