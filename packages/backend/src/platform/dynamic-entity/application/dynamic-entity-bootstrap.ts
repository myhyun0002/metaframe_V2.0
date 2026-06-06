import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import {
  ENTITY_DEF_REPOSITORY,
  EntityDefRepository,
} from '../domain/port/out/entity-def-repository';
import {
  REGISTER_ENTITY_USE_CASE,
  RegisterEntityUseCase,
} from './port/in/register-entity.use-case';

/**
 * 부팅 부트스트랩 — entities 메타를 읽어 전 동적 엔티티를 런타임에 재등록한다.
 *
 * 역할: 동적 등록은 프로세스 메모리 상태라 재시작이면 사라진다 — 앱이 뜰 때마다 메타(단일 원천)에서
 *       복원해 /data/:entity 가 곧바로 동작하게 한다.
 * 운영: 엔티티 하나의 등록 실패가 부팅을 막지 않는다(부분 격리) — 그 엔티티만 비활성으로 남고
 *       error 로그가 무엇이 왜 실패했는지 남긴다. 나머지는 정상 서비스된다.
 */
@Injectable()
export class DynamicEntityBootstrap implements OnApplicationBootstrap {
  private readonly logger = new Logger(DynamicEntityBootstrap.name);

  constructor(
    @Inject(ENTITY_DEF_REPOSITORY) private readonly defs: EntityDefRepository,
    @Inject(REGISTER_ENTITY_USE_CASE) private readonly register: RegisterEntityUseCase,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const all = await this.defs.findAll();
    let ok = 0;
    for (const def of all) {
      try {
        await this.register.registerById(def.id);
        ok += 1;
      } catch (error) {
        // 부분 격리 — 깨진 메타 하나가 나머지 엔티티·앱 부팅을 막지 않는다.
        this.logger.error(
          `동적 엔티티 등록 실패 — 비활성으로 둡니다 (name=${def.name}): ${(error as Error).message}`,
        );
      }
    }
    if (all.length > 0) this.logger.log(`동적 엔티티 부팅 등록 ${ok}/${all.length}`);
  }
}
