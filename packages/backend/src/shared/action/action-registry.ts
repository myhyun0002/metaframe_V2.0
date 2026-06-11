/**
 * 서버측 액션 핸들러 레지스트리 — 화면 버튼의 서버 커스텀 동작(menu_detail_buttons.logic 가 가리키는
 * 동작)을 분기 없이 키→핸들러 맵으로 등록·디스패치하는 프레임워크 확장점.
 *
 * 무엇: ActionHandler(키+run)를 키로 등록하고, dispatch(key, ctx)가 그 핸들러를 찾아 실행한다.
 *       클라이언트측 동작(저장·내보내기·새로고침)은 web 핸들러 레지스트리가 맡고, 서버에서 일어나야 하는
 *       커스텀 동작(재계산·발송·업무 로직 등)을 이 레지스트리가 맡는다.
 * 역할: L1 은 프레임워크(등록·디스패치)만 제공하고, 구체 핸들러는 소비 서비스(L2)가 register 로 붙인다
 *       — L1 코드 수정 없이 새 서버 액션을 늘리는 확장 지점이다. 새 액션은 분기 추가가 아니라 핸들러
 *       등록으로 늘린다. 어떤 도메인·프레임워크도 모르는 순수 인프라다(NestJS 의존 0).
 * 운영: 프로세스 메모리 상태다 — 부팅 시 소비측이 핸들러를 등록한다. 버튼의 logic 메타가 ActionContext
 *       로 흘러 핸들러가 해석한다. 등록 안 된 키 디스패치·중복 등록은 조용히 넘어가지 않고 또렷이 던진다.
 */

/** 액션 실행 입력 — 버튼 logic 메타(자유 설정)와 호출 입력(선택 행·파라미터 등). 핸들러가 해석한다. */
export interface ActionContext {
  /** 버튼 logic 메타(자유 설정 문자열) — 없으면 null. 핸들러가 키/설정으로 해석한다. */
  logic: string | null;
  /** 액션 입력 — 선택 행·파라미터 등 호출자가 채우는 자유 객체. */
  input: Record<string, unknown>;
}

/** 액션 실행 결과 — 성공 여부와 선택적 메시지·데이터. 호출자(웹/HTTP)가 그대로 사용자에게 전달한다. */
export interface ActionResult {
  /** 동작 성공 여부. */
  ok: boolean;
  /** 사용자에게 보일 메시지(선택) — 성공 안내 또는 실패 사유. */
  message?: string;
  /** 동작이 돌려주는 데이터(선택) — 갱신된 행·집계 결과 등. */
  data?: unknown;
}

/** 한 서버 액션의 핸들러 계약 — 안정적 키와 실행 함수. 소비 서비스가 구현해 등록한다. */
export interface ActionHandler {
  /** 액션 식별 키 — 버튼 action/logic 메타가 이 키로 핸들러를 가리킨다(레지스트리 내 유일). */
  readonly key: string;
  /** 실행에 필요한 permission 키 — 인증 모듈을 켠 호스트에서 디스패치 전 검사된다. 없으면 무제한. */
  readonly requiredPermission?: string;
  /** 액션을 실행한다 — 컨텍스트(logic·input)를 받아 결과를 돌려준다. */
  run(context: ActionContext): Promise<ActionResult>;
}

/**
 * 액션 핸들러 레지스트리 — 키→핸들러 맵으로 등록·조회·디스패치한다(분기 0). 인스턴스 단위라 소비측이
 * 하나를 만들어 부팅 시 핸들러를 등록하고, 디스패치 지점(웹/HTTP)이 키로 실행한다.
 */
export class ActionRegistry {
  private readonly handlers = new Map<string, ActionHandler>();

  /** 핸들러를 키로 등록한다 — 같은 키 중복 등록은 코드 결함이라 무엇이 충돌하는지 알리며 던진다. */
  register(handler: ActionHandler): void {
    if (this.handlers.has(handler.key)) {
      throw new Error(
        `액션 핸들러 키 '${handler.key}' 가 이미 등록돼 있어요 — 키가 겹치지 않게 하나만 등록하세요.`,
      );
    }
    this.handlers.set(handler.key, handler);
  }

  /** 키에 핸들러가 등록돼 있는지 — 디스패치 전에 존재를 확인할 때. */
  has(key: string): boolean {
    return this.handlers.has(key);
  }

  /** 키의 핸들러 — 디스패치 전에 메타(requiredPermission 등)를 볼 때. 미등록이면 null. */
  find(key: string): ActionHandler | null {
    return this.handlers.get(key) ?? null;
  }

  /** 등록된 액션 키 전체 — 진단·열거용. */
  keys(): string[] {
    return [...this.handlers.keys()];
  }

  /**
   * 키에 등록된 핸들러를 찾아 실행한다 — 미등록 키는 조용히 무시하지 않고 무엇을 등록해야 하는지 알리며
   * 던진다(동작 없는 디스패치 금지). 등록돼 있으면 핸들러의 결과를 그대로 돌려준다.
   */
  async dispatch(key: string, context: ActionContext): Promise<ActionResult> {
    const handler = this.handlers.get(key);
    if (!handler) {
      throw new Error(
        `등록된 액션 핸들러가 없어요: '${key}'. 부팅 시 register 로 이 키의 핸들러를 먼저 붙이세요.`,
      );
    }
    return handler.run(context);
  }
}
