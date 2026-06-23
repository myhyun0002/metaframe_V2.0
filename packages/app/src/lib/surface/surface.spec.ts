import { describe, it, expect } from 'vitest';
import { createLocalSurfaceResolver } from './surface';

// 인메모리 storage 페이크 — 부수효과를 경계 밖으로 빼 표면 해석 로직만 검증한다(§3.14).
function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    snapshot: () => Object.fromEntries(map),
  };
}

describe('surface resolver (표면 해석)', () => {
  it('저장값이 없으면 설정 기본 표면을 쓴다', () => {
    const resolver = createLocalSurfaceResolver('KIOSK', fakeStorage());
    expect(resolver.current()).toBe('KIOSK');
  });

  it('저장된 표면이 설정 기본보다 우선한다(부팅 간 유지)', () => {
    const resolver = createLocalSurfaceResolver('KIOSK', fakeStorage({ 'metaframe.app.surface': 'PDA' }));
    expect(resolver.current()).toBe('PDA');
  });

  it('set 으로 표면을 바꾸면 즉시 반영되고 storage 에 저장된다', () => {
    const storage = fakeStorage();
    const resolver = createLocalSurfaceResolver('KIOSK', storage);
    resolver.set('PDA');
    expect(resolver.current()).toBe('PDA');
    expect(storage.snapshot()['metaframe.app.surface']).toBe('PDA');
  });

  it('undefined 로 set 하면 전 표면(전체)으로 되돌리고 저장값을 지운다', () => {
    const storage = fakeStorage({ 'metaframe.app.surface': 'PDA' });
    const resolver = createLocalSurfaceResolver('KIOSK', storage);
    resolver.set(undefined);
    expect(resolver.current()).toBeUndefined();
    expect(storage.snapshot()['metaframe.app.surface']).toBeUndefined();
  });
});
