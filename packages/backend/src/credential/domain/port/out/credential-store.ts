import { Credential } from '../../model/credential';

export const CREDENTIAL_STORE = Symbol('CREDENTIAL_STORE');

/**
 * 외부 API 키 조회 출력 포트.
 * provider/name 으로 활성 크레덴셜을 읽어 복호화된 값으로 돌려준다.
 * 저장·암호화 방식은 어댑터가 결정한다.
 */
export interface CredentialStore {
  get(provider: string, name: string): Promise<Credential | null>;
}
