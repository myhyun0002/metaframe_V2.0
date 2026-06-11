import { RequestTenantContext } from './request-tenant-context';
import { TenantContext } from './tenant-context';

/** 폴백 해석기 — 바인딩이 없을 때 반환할 고정 테넌트. */
function fallbackOf(id: number): TenantContext {
  return { domainId: () => id };
}

describe('RequestTenantContext — 요청별 테넌트 ALS 바인딩', () => {
  it('바인딩이 없으면 폴백 테넌트로 해석한다(미도입·익명 파리티)', () => {
    const tenant = new RequestTenantContext(fallbackOf(7));
    expect(tenant.domainId()).toBe(7);
  });

  it('run 안에서는 바인딩된 domainId 를 반환하고, 밖으로 나오면 폴백으로 돌아온다', () => {
    const tenant = new RequestTenantContext(fallbackOf(1));
    const inside = tenant.run(42, () => tenant.domainId());
    expect(inside).toBe(42);
    expect(tenant.domainId()).toBe(1);
  });

  it('run 은 fn 의 반환값을 그대로 돌려준다', () => {
    const tenant = new RequestTenantContext(fallbackOf(1));
    expect(tenant.run(5, () => 'result')).toBe('result');
  });

  it('중첩 run 은 안쪽이 바깥을 덮고, 안쪽을 빠져나오면 바깥으로 복원된다', () => {
    const tenant = new RequestTenantContext(fallbackOf(1));
    tenant.run(10, () => {
      expect(tenant.domainId()).toBe(10);
      tenant.run(20, () => expect(tenant.domainId()).toBe(20));
      expect(tenant.domainId()).toBe(10);
    });
  });

  it('await 를 건너도 바인딩이 유지된다(요청의 비동기 흐름 전체에 감김)', async () => {
    const tenant = new RequestTenantContext(fallbackOf(1));
    await tenant.run(99, async () => {
      await Promise.resolve();
      expect(tenant.domainId()).toBe(99);
    });
  });
});
