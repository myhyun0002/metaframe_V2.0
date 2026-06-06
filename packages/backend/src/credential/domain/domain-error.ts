/**
 * credential 도메인 불변식 위반을 나타내는 에러.
 * 순수 도메인 계층에서만 throw 한다 (프레임워크 의존 없음).
 */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
