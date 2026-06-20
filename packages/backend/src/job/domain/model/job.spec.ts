import { Job, failurePatch, skipPatch, successPatch } from './job';

const JOB: Job = {
  id: 'j1', domainId: 1, service: 'Demo', method: 'tick', methodParam: null,
  description: null, okCount: 2, ngCount: 3, isActive: true,
  scheduleType: 'FIXED_RATE', schedValue: '1000', lastResult: null,
};
const NOW = '2026-06-21T12:00:00.000Z';

describe('job 결과 집계(순수)', () => {
  it('successPatch — ok_count 만 +1, last_result 에 성공 요약+UTC', () => {
    const patch = successPatch(JOB, NOW);
    expect(patch.okCount).toBe(3);
    expect(patch.ngCount).toBeUndefined();
    expect(patch.lastResult).toContain('OK Demo.tick');
    expect(patch.lastResult).toContain(NOW);
  });

  it('failurePatch — ng_count 만 +1, last_result 에 사유+UTC', () => {
    const patch = failurePatch(JOB, NOW, '연결 실패');
    expect(patch.ngCount).toBe(4);
    expect(patch.okCount).toBeUndefined();
    expect(patch.lastResult).toContain('연결 실패');
    expect(patch.lastResult).toContain(NOW);
  });

  it('skipPatch — 카운터 불변, last_result 에 스킵 사유만(등록/실행 거부 가시화)', () => {
    const patch = skipPatch(NOW, '화이트리스트 밖');
    expect(patch.okCount).toBeUndefined();
    expect(patch.ngCount).toBeUndefined();
    expect(patch.lastResult).toContain('SKIP');
    expect(patch.lastResult).toContain('화이트리스트 밖');
  });

  it('last_result 는 255자로 잘린다(컬럼 길이 보호)', () => {
    const long = 'x'.repeat(500);
    expect(failurePatch(JOB, NOW, long).lastResult.length).toBe(255);
  });
});
