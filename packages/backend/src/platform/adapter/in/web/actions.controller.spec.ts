import { NotFoundException } from '@nestjs/common';
import { ActionContext, ActionRegistry } from '../../../../shared/action/action-registry';
import { ActionsController } from './actions.controller';

/**
 * 서버 액션 디스패치 컨트롤러 단위 테스트 — DB·NestJS 부팅 없이 레지스트리 위임·미등록 안내를 검증한다.
 */
describe('ActionsController', () => {
  function setup() {
    const registry = new ActionRegistry();
    const seen: ActionContext[] = [];
    registry.register({
      key: 'echo',
      run: async (ctx) => {
        seen.push(ctx);
        return { ok: true, message: '실행됨', data: ctx.input };
      },
    });
    return { controller: new ActionsController(registry), seen };
  }

  it('등록된 키는 본문(logic·input)을 컨텍스트로 디스패치하고 핸들러 결과를 그대로 돌려준다', async () => {
    const { controller, seen } = setup();
    const result = await controller.dispatch('echo', { logic: 'cfg-1', input: { row: { id: 'a' } } });

    expect(result).toEqual({ ok: true, message: '실행됨', data: { row: { id: 'a' } } });
    expect(seen).toEqual([{ logic: 'cfg-1', input: { row: { id: 'a' } } }]); // logic 메타가 핸들러까지 흐른다
  });

  it('본문이 비면 기본값(logic=null·input={})으로 디스패치한다', async () => {
    const { controller, seen } = setup();
    await controller.dispatch('echo', {} as never);

    expect(seen).toEqual([{ logic: null, input: {} }]);
  });

  it('미등록 키는 무엇을 등록하면 되는지 안내하며 404 로 거부한다', async () => {
    const { controller } = setup();
    await expect(controller.dispatch('nope', { input: {} })).rejects.toThrow(NotFoundException);
    await expect(controller.dispatch('nope', { input: {} })).rejects.toThrow(/'nope'.*register/);
  });
});
