import { DomainError } from '../domain-error';

export type CredentialMeta = Record<string, unknown>;

export interface CredentialProps {
  provider: string;
  name: string;
  value: string;
  meta: CredentialMeta;
}

/**
 * 외부 API 크레덴셜 — 키 한 건을 담는 순수 도메인 값 객체(VO).
 * provider/name 으로 식별하고 복호화된 원문 value 를 담는다.
 * value 가 로그·에러에 새지 않도록 문자열화하면(toString) 항상 마스킹된다.
 *
 * 운영: 외부 API 호출 직전 CredentialStore 가 복호화해 채워 넘긴다 — 메모리에만 잠깐 머문다.
 * 원문은 value 게터로만 꺼내 쓰고, 로그·에러에는 masked()/toString() 으로 가린 형태만 노출한다.
 */
export class Credential {
  private constructor(private readonly props: CredentialProps) {}

  static of(input: {
    provider: string;
    name: string;
    value: string;
    meta?: CredentialMeta;
  }): Credential {
    const provider = (input.provider ?? '').trim();
    const name = (input.name ?? '').trim();
    if (!provider) {
      throw new DomainError('Credential.provider 는 비어 있을 수 없다');
    }
    if (!name) {
      throw new DomainError('Credential.name 은 비어 있을 수 없다');
    }
    if (!input.value) {
      throw new DomainError('Credential.value 는 비어 있을 수 없다');
    }
    return new Credential({ provider, name, value: input.value, meta: input.meta ?? {} });
  }

  get provider(): string {
    return this.props.provider;
  }
  get name(): string {
    return this.props.name;
  }
  get value(): string {
    return this.props.value;
  }
  get meta(): CredentialMeta {
    return { ...this.props.meta };
  }

  /** 앞뒤 2글자만 남기고 가린 표현. 짧은 값은 전부 가린다. */
  masked(): string {
    const v = this.props.value;
    // 4글자 이하면 앞뒤 2글자를 남기는 순간 거의 다 드러나므로 전부 가린다.
    if (v.length <= 4) {
      return '*'.repeat(v.length);
    }
    // 앞 2 + 가운데 별(원래 길이만큼) + 뒤 2 — 길이는 유추되지만 본문은 가린다.
    return `${v.slice(0, 2)}${'*'.repeat(v.length - 4)}${v.slice(-2)}`;
  }

  toString(): string {
    return `Credential(${this.props.provider}/${this.props.name}=${this.masked()})`;
  }
}
