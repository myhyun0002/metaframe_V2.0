export const DOMAIN_REGISTRY = Symbol('DOMAIN_REGISTRY');

/** 테넌트(도메인) 한 건의 레코드 — 영속 계층이 돌려주는 평문 형태. */
export interface DomainRecord {
  id: number;
  name: string;
  description: string | null;
}

/**
 * 도메인(테넌트) 레지스트리 출력 포트 — domains 테이블 접근의 단일 경계.
 *
 * 역할: domains 는 멀티테넌트의 루트(테넌트 레지스트리)라 테넌트 스코프가 아니다 — 이 포트가 cross-domain
 *       으로 도메인을 열거/조회/추가한다. 구현(TypeORM 어댑터)이 DB 기술을 가둔다(응용은 ORM 을 모른다).
 * 운영: super 영역 유스케이스만 거쳐 호출된다(저빈도 쓰기·콘솔 읽기).
 */
export interface DomainRegistry {
  /** 모든 도메인을 id 순으로. */
  listAll(): Promise<DomainRecord[]>;
  /** 이름으로 조회 — 생성 시 중복 방어용(없으면 null). */
  findByName(name: string): Promise<DomainRecord | null>;
  /** 새 도메인을 추가하고 저장된 레코드(생성 id 포함)를 돌려준다. */
  insert(name: string, description: string | null): Promise<DomainRecord>;
  /** id 의 도메인 존재 여부 — 활성 전환 대상 검증용. */
  existsById(id: number): Promise<boolean>;
}
