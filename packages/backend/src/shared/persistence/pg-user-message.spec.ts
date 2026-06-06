import { pgErrorCode, pgUserMessage } from './pg-user-message';

/** code 를 단 가짜 PG 드라이버 에러. */
function pgError(code: string, message = 'db says no'): Error {
  return Object.assign(new Error(message), { code });
}

describe('pg-user-message (PG 거부 → 사용자 안내 공유 헬퍼)', () => {
  it('pgErrorCode — 5자리 SQLSTATE 꼴만 코드로 인정한다', () => {
    expect(pgErrorCode(pgError('23502'))).toBe('23502');
    expect(pgErrorCode(new Error('plain'))).toBeNull();
    expect(pgErrorCode(Object.assign(new Error('x'), { code: 'ENOTFOUND' }))).toBeNull();
    expect(pgErrorCode(null)).toBeNull();
  });

  it('아는 코드는 행동 가능한 맞춤 문구를 돌려준다', () => {
    expect(pgUserMessage(pgError('23502'))).toContain('NULL');
    expect(pgUserMessage(pgError('23505'))).toContain('중복');
    expect(pgUserMessage(pgError('22001'))).toContain('길이');
  });

  it('overrides 가 같은 코드의 기본 문구를 맥락 문구로 덮는다(DDL 경로)', () => {
    const message = pgUserMessage(pgError('23502'), { '23502': 'DDL 맥락 문구' });
    expect(message).toBe('DDL 맥락 문구');
  });

  it('미분류 사용자 계열(22·23·42) 코드는 generic 빈말 대신 원인 한 줄을 싣는다', () => {
    const message = pgUserMessage(pgError('42601', 'syntax error at end of input\nLINE 1: ...'));
    expect(message).toContain('42601');
    expect(message).toContain('syntax error at end of input');
    expect(message).not.toContain('LINE 1'); // 둘째 줄(쿼리 위치)은 안 싣는다.
  });

  it('사용자 유발이 아닌 코드(연결 등)·PG 아님 에러는 null — 호출측이 rethrow(500 유지)', () => {
    expect(pgUserMessage(pgError('53300'))).toBeNull(); // too many connections
    expect(pgUserMessage(new Error('boom'))).toBeNull();
  });
});
