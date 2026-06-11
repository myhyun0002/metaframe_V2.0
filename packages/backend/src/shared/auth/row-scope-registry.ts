import { Scope } from '../query/query-spec';
import { AuthPrincipal } from './auth-principal';

/**
 * 행 수준 권한(row scope) 기여자 레지스트리 — permissions.row_scope 키를 분기 없이 키→기여 함수
 * 맵으로 푸는 프레임워크 확장점.
 *
 * 무엇: row_scope 키(예 'own')마다 "principal 에게 허용되는 행의 추가 scope 조건"을 만드는 함수를
 *       등록한다. scope 는 쿼리 실행기의 등호/FindOperator 맵 — 키(컬럼명)는 기여 함수(코드)가
 *       소유하고 값은 전부 파라미터 바인딩돼 인젝션 표면이 없다.
 * 역할: L1 baseline 은 'own'(creator_id=나)을 내장하고, 소비 서비스(L2)가 'department' 같은 키를
 *       register 로 붙인다 — `{ dept_id: In([...]) }` 류 FindOperator 값도 그대로 동작한다.
 * 운영: 프로세스 메모리 상태다 — 부팅 시 등록한다. 미등록 키 해석은 권한 제한을 조용히 풀지 않도록
 *       던진다(fail-closed).
 */

/** row_scope 키 하나의 기여 함수 — principal 이 접근 가능한 행을 좁히는 추가 scope 를 만든다. */
export type RowScopeContributor = (principal: AuthPrincipal) => Scope;

export class RowScopeContributorRegistry {
  private readonly contributors = new Map<string, RowScopeContributor>();

  constructor() {
    // baseline 'own' — 내가 만든 행만(creator_id). 컬럼명은 표준 컬럼(StandardOrmEntity)과 1:1.
    this.contributors.set('own', (principal) => ({ creator_id: principal.userId }));
  }

  /** 기여 함수를 키로 등록한다 — 같은 키 중복 등록은 코드 결함이라 던진다. */
  register(key: string, contributor: RowScopeContributor): void {
    if (this.contributors.has(key)) {
      throw new Error(
        `row scope 키 '${key}' 가 이미 등록돼 있어요 — 키가 겹치지 않게 하나만 등록하세요.`,
      );
    }
    this.contributors.set(key, contributor);
  }

  /**
   * 키의 기여 함수를 푼다 — 미등록 키는 제한을 조용히 푸는 대신 무엇을 등록할지 알리며 던진다
   * (행 제한이 걸린 권한이 무제한으로 동작하는 사고 방지).
   */
  resolve(key: string): RowScopeContributor {
    const contributor = this.contributors.get(key);
    if (!contributor) {
      throw new Error(
        `등록된 row scope 기여자가 없어요: '${key}'. 부팅 시 RowScopeContributorRegistry.register 로 이 키를 먼저 붙이세요.`,
      );
    }
    return contributor;
  }

  /** 등록된 row scope 키 전체 — 진단·열거용. */
  keys(): string[] {
    return [...this.contributors.keys()];
  }
}
