export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');

/**
 * 비밀번호 해시 출력 포트 — "평문을 해시로, 해시와 평문 대조" 두 동작의 계약.
 *
 * 역할: 로그인 전략(verify)과 계정 생성(hash — 시드·관리)이 해시 알고리즘을 모른 채 쓰는 경계.
 * 운영: 구현은 argon2id 어댑터다. 알고리즘 교체·파라미터 변경은 어댑터만 바꾸면 된다 —
 *       기존 해시는 해시 문자열 안에 파라미터가 내장돼 verify 가 계속 동작한다.
 */
export interface PasswordHasher {
  /** 평문 비밀번호를 저장용 해시 문자열로 만든다(파라미터 내장 — 행마다 독립 검증 가능). */
  hash(plain: string): Promise<string>;
  /** 저장된 해시와 평문이 일치하는지 — 불일치·손상 해시는 false(던지지 않는다). */
  verify(hash: string, plain: string): Promise<boolean>;
}
