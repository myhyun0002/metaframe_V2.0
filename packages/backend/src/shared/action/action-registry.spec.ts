import { ActionContext, ActionHandler, ActionRegistry, ActionResult } from './action-registry';

/**
 * 액션 레지스트리 단위 테스트 — 등록·디스패치·logic 소비·미등록 안내·중복 거부를 고정한다(골격 liveness).
 * 死메타 0: 레지스트리가 실제로 핸들러를 등록·실행하고 버튼 logic 메타를 핸들러가 소비함을 증명한다
 * (설정만 한 깡통 아님). 도메인 중립 — 테스트 핸들러는 어떤 서비스 개념도 담지 않는다.
 */

/** 받은 컨텍스트를 그대로 결과에 실어 돌려주는 도메인 중립 테스트 핸들러. */
function echoHandler(key: string): ActionHandler {
  return {
    key,
    async run(context: ActionContext): Promise<ActionResult> {
      return { ok: true, message: `ran ${key}`, data: { logic: context.logic, input: context.input } };
    },
  };
}

describe('ActionRegistry', () => {
  it('등록한 핸들러를 키로 디스패치해 실행하고 결과를 돌려준다(logic·input 소비)', async () => {
    const registry = new ActionRegistry();
    registry.register(echoHandler('recalc'));

    const result = await registry.dispatch('recalc', { logic: 'mode=full', input: { ids: [1, 2] } });

    expect(result.ok).toBe(true);
    expect(result.message).toBe('ran recalc');
    // 버튼 logic 메타가 핸들러로 흘러 소비된다(소생 경로 증명).
    expect(result.data).toEqual({ logic: 'mode=full', input: { ids: [1, 2] } });
  });

  it('logic 이 없으면 null 로 핸들러에 전달된다', async () => {
    const registry = new ActionRegistry();
    registry.register(echoHandler('ping'));
    const result = await registry.dispatch('ping', { logic: null, input: {} });
    expect((result.data as { logic: unknown }).logic).toBeNull();
  });

  it('has·keys 가 등록 상태를 반영한다', () => {
    const registry = new ActionRegistry();
    expect(registry.has('a')).toBe(false);
    registry.register(echoHandler('a'));
    registry.register(echoHandler('b'));
    expect(registry.has('a')).toBe(true);
    expect(registry.keys().sort()).toEqual(['a', 'b']);
  });

  it('미등록 키 디스패치는 무엇을 등록해야 하는지 안내하며 거부한다(동작 없는 디스패치 금지)', async () => {
    const registry = new ActionRegistry();
    await expect(registry.dispatch('nope', { logic: null, input: {} })).rejects.toThrow(
      /등록된 액션 핸들러가 없어요/,
    );
  });

  it('같은 키 중복 등록은 거부한다(키 충돌 방지)', () => {
    const registry = new ActionRegistry();
    registry.register(echoHandler('dup'));
    expect(() => registry.register(echoHandler('dup'))).toThrow(/이미 등록/);
  });
});
