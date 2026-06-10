import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ActionRegistry } from '@metaframe/backend';

/**
 * 데모 서버 액션 등록 — 부팅 시 ActionRegistry(프레임워크 확장점)에 에코 핸들러 1개를 붙인다.
 *
 * 역할: 버튼 logic 디스패치(버튼셋업 logic 키 → POST /actions/:key → 핸들러)의 살아있는 스모크 표본.
 * 실제 소비 서비스는 이 자리(자기 모듈)에서 업무 핸들러를 register 한다 — 프레임워크 수정 0.
 * 운영: 빌더에서 자식 버튼의 동작=custom·로직 키=sample_echo 로 저장하면 그 버튼이 이 핸들러를 부른다.
 */
@Injectable()
export class DemoActionRegistrar implements OnModuleInit {
  private readonly logger = new Logger(DemoActionRegistrar.name);

  constructor(private readonly registry: ActionRegistry) {}

  onModuleInit(): void {
    this.registry.register({
      key: 'sample_echo',
      // 받은 컨텍스트를 그대로 돌려주는 에코 — 버튼→서버→토스트의 왕복을 눈으로 확인하게 한다.
      run: async ({ logic, input }) => ({
        ok: true,
        message: `서버 액션이 실행됐어요 (logic=${logic ?? '없음'})`,
        data: input,
      }),
    });
    this.logger.log(`데모 서버 액션 등록: ${this.registry.keys().join(', ')}`);
  }
}
