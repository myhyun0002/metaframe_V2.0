import { DomainError } from '../domain-error';
import { Credential } from './credential';

describe('Credential', () => {
  it('provider/name/value 로 생성하고 meta 기본값은 빈 객체', () => {
    const c = Credential.of({ provider: 'naver_searchad', name: 'secret_key', value: 'abc123' });
    expect(c.provider).toBe('naver_searchad');
    expect(c.name).toBe('secret_key');
    expect(c.value).toBe('abc123');
    expect(c.meta).toEqual({});
  });

  it('provider·name 은 trim 된다', () => {
    const c = Credential.of({ provider: '  naver  ', name: '  key  ', value: 'v' });
    expect(c.provider).toBe('naver');
    expect(c.name).toBe('key');
  });

  it.each([
    ['provider', { provider: '', name: 'k', value: 'v' }],
    ['name', { provider: 'p', name: '', value: 'v' }],
    ['value', { provider: 'p', name: 'k', value: '' }],
  ])('%s 가 비면 DomainError', (_label, input) => {
    expect(() => Credential.of(input)).toThrow(DomainError);
  });

  it('masked 는 앞뒤 2글자만 남기고 가린다', () => {
    expect(Credential.of({ provider: 'p', name: 'k', value: 'abcdef' }).masked()).toBe('ab**ef');
  });

  it('짧은 값(4글자 이하)은 전부 가린다', () => {
    expect(Credential.of({ provider: 'p', name: 'k', value: 'abcd' }).masked()).toBe('****');
  });

  it('toString·문자열 보간에 원문이 노출되지 않는다', () => {
    const c = Credential.of({ provider: 'p', name: 'k', value: 'supersecret' });
    expect(`${c}`).not.toContain('supersecret');
    expect(`${c}`).toContain('p/k');
  });
});
