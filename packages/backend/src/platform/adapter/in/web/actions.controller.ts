import { Body, Controller, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import {
  ActionContext,
  ActionRegistry,
  ActionResult,
} from '../../../../shared/action/action-registry';

/** POST /actions/:key 본문 — 버튼 logic 메타(자유 설정)와 호출 입력. 둘 다 선택(없으면 기본값). */
interface ActionBody {
  logic?: string | null;
  input?: Record<string, unknown>;
}

/**
 * 서버 액션 디스패치 REST 컨트롤러(인바운드 웹 어댑터) — 화면 버튼의 서버 커스텀 동작 단일 진입점.
 *
 * 역할: POST /actions/:key 를 ActionRegistry.dispatch 로 위임만 한다(비즈니스 로직 없음). 어떤 액션이
 *       와도 코드가 같다 — 등록된 핸들러(소비 서비스가 부팅 시 register)가 동작의 권위다.
 * 운영: web 버튼(action='custom')의 logic 키가 이 경로의 :key 로 온다. 미등록 키는 침묵 대신 무엇을
 *       등록하면 되는지 404 로 안내한다(§7.6). 핸들러 결과(ActionResult)는 그대로 응답돼 화면이
 *       성공/실패 토스트로 보인다.
 */
@Controller('actions')
export class ActionsController {
  constructor(private readonly registry: ActionRegistry) {}

  @Post(':key')
  @HttpCode(200)
  async dispatch(@Param('key') key: string, @Body() body: ActionBody): Promise<ActionResult> {
    // 미등록 키는 dispatch 전에 404 로 또렷이 안내한다(레지스트리 throw 를 500 으로 흘리지 않게).
    if (!this.registry.has(key)) {
      throw new NotFoundException(
        `'${key}' 액션 핸들러가 등록돼 있지 않아요. 서버 부팅 시 ActionRegistry.register 로 이 키의 핸들러를 붙이면 동작해요.`,
      );
    }
    const context: ActionContext = { logic: body?.logic ?? null, input: body?.input ?? {} };
    return this.registry.dispatch(key, context);
  }
}
