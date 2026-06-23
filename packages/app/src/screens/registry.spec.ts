import { describe, it, expect } from 'vitest';
import { createScreenRegistry, screenKeyFromGlobPath } from './registry';

// glob 모듈 1개로 template→컴포넌트 동적 해석이 실제로 되는지 못박는 스파이크(死메타 0 — 설정만 아님).
describe('screen registry (import.meta.glob 로더 주입 해석)', () => {
  it('glob 경로에서 디렉터리·확장자를 떼어 베이스명 키를 뽑는다', () => {
    expect(screenKeyFromGlobPath('./screens/orders.tsx')).toBe('orders');
    expect(screenKeyFromGlobPath('/abs/path/home.jsx')).toBe('home');
    expect(screenKeyFromGlobPath('flat.ts')).toBe('flat');
  });

  it('template 키로 주입된 로더 1개를 찾아 돌려준다(실제 모듈 import 까지)', async () => {
    const marker = { default: () => null };
    const glob = { './screens/orders.tsx': () => Promise.resolve(marker) };
    const registry = createScreenRegistry(glob);

    expect(registry.keys()).toEqual(['orders']);
    const loader = registry.resolve('orders');
    expect(loader).not.toBeNull();
    expect(await loader!()).toBe(marker); // 로더 호출 → 그 모듈이 그대로 해석된다
  });

  it('매칭 키가 없거나 template 이 null(그룹)이면 null 을 돌려준다(호스트가 안내)', () => {
    const registry = createScreenRegistry({ './screens/orders.tsx': () => Promise.resolve({ default: () => null }) });
    expect(registry.resolve('missing')).toBeNull();
    expect(registry.resolve(null)).toBeNull();
  });
});
