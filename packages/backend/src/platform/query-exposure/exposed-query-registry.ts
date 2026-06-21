import { ExposedQuery } from './domain/model/exposed-query';

/**
 * 노출 쿼리 화이트리스트 레지스트리 — 등록된 (조인) 쿼리만 /query/:name 으로 노출하는 프레임워크 확장점.
 *
 * 무엇: ExposedQuery(이름·factory·노출 컬럼)를 이름으로 등록하고, find(name) 가 그 디스크립터를 돌려준다.
 * 역할: 쿼리 *구조*(조인·ON·select)는 코드(factory)로만 등록된다 — 등록 안 된 이름은 노출되지 않는다
 *       (화이트리스트 = SQLi/RCE 경계, @Schedulable·ActionRegistry 와 동형). L1 은 등록·조회 메커니즘만
 *       제공하고 구체 쿼리는 0건 — 소비 서비스(L2)가 부팅 시 자기 엔티티 join 을 register 로 붙인다(§8.2).
 * 운영: 프로세스 메모리 상태다. 부팅 시 소비측이 등록하고, 컨트롤러가 요청마다 find 로 조회만 한다.
 *       어떤 도메인·프레임워크도 모르는 순수 인프라다(NestJS 의존 0).
 */
export class ExposedQueryRegistry {
  private readonly queries = new Map<string, ExposedQuery>();

  /** 쿼리를 이름으로 등록한다 — 같은 이름 중복 등록은 코드 결함이라 무엇이 충돌하는지 알리며 던진다. */
  register(query: ExposedQuery): void {
    if (this.queries.has(query.name)) {
      throw new Error(
        `노출 쿼리 이름 '${query.name}' 가 이미 등록돼 있어요 — 이름이 겹치지 않게 하나만 등록하세요.`,
      );
    }
    this.queries.set(query.name, query);
  }

  /** 이름의 노출 쿼리 — 미등록이면 null(컨트롤러가 404 로 안내). */
  find(name: string): ExposedQuery | null {
    return this.queries.get(name) ?? null;
  }

  /** 등록된 쿼리 이름 전체 — 진단·열거용. */
  names(): string[] {
    return [...this.queries.keys()];
  }
}
