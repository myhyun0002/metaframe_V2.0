import { AuthPrincipal } from './auth-principal';

/**
 * 인증 전략 레지스트리 — 로그인 방식(아이디/비번·OIDC·SAML·JWT …)을 분기 없이 키→전략 맵으로
 * 등록·해석하는 프레임워크 확장점.
 *
 * 무엇: AuthStrategy(키+authenticate)를 키로 등록하고, 로그인 요청의 strategy 키로 전략을 찾는다.
 * 역할: L1 은 baseline 으로 'local'(아이디/비번) 전략만 내장하고, 소비 서비스(L2)가 register 로
 *       자기 전략을 붙인다 — 세션 수립·쿠키·CSRF·grants 는 전략 밖 공통이라 L1 수정 0 으로 늘어난다.
 *       어떤 도메인·프레임워크도 모르는 순수 인프라다(NestJS 의존 0 — ActionRegistry 동형).
 * 운영: 프로세스 메모리 상태다 — 부팅 시 등록한다. 미등록 키 해석·중복 등록은 조용히 넘어가지 않고 던진다.
 */

/** 한 인증 전략의 계약 — 안정적 키와 인증 함수. 소비 서비스가 구현해 등록한다. */
export interface AuthStrategy {
  /** 전략 식별 키 — 로그인 요청 body 의 strategy 가 이 키로 전략을 가리킨다('local' 이 baseline). */
  readonly key: string;
  /**
   * 자격(creds)을 검증해 성공이면 principal, 실패면 null 을 돌려준다 — 실패 사유는 구분하지 않는다
   * (계정 존재 비노출). 잠금 같은 별도 안내가 필요한 상태는 전략이 도메인 에러로 던진다.
   */
  authenticate(input: Record<string, unknown>): Promise<AuthPrincipal | null>;
}

export class AuthStrategyRegistry {
  private readonly strategies = new Map<string, AuthStrategy>();

  /** 전략을 키로 등록한다 — 같은 키 중복 등록은 코드 결함이라 무엇이 충돌하는지 알리며 던진다. */
  register(strategy: AuthStrategy): void {
    if (this.strategies.has(strategy.key)) {
      throw new Error(
        `인증 전략 키 '${strategy.key}' 가 이미 등록돼 있어요 — 키가 겹치지 않게 하나만 등록하세요.`,
      );
    }
    this.strategies.set(strategy.key, strategy);
  }

  /** 키에 등록된 전략 — 미등록 키는 무엇을 등록해야 하는지 알리며 던진다(조용한 폴백 금지). */
  resolve(key: string): AuthStrategy {
    const strategy = this.strategies.get(key);
    if (!strategy) {
      throw new Error(
        `등록된 인증 전략이 없어요: '${key}'. 부팅 시 AuthStrategyRegistry.register 로 이 키의 전략을 먼저 붙이세요.`,
      );
    }
    return strategy;
  }

  /** 등록된 전략 키 전체 — 진단·열거용. */
  keys(): string[] {
    return [...this.strategies.keys()];
  }
}
