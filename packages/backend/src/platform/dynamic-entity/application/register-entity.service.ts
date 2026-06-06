import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { EntityDef } from '../domain/model/entity-def';
import { identifierViolations, reservedNameViolations } from '../domain/model/dynamic-schema';
import {
  DYNAMIC_ENTITY_STORE,
  DynamicEntityStore,
} from '../domain/port/out/dynamic-entity-store';
import {
  ENTITY_DEF_REPOSITORY,
  EntityDefRepository,
} from '../domain/port/out/entity-def-repository';
import { RegisterEntityUseCase } from './port/in/register-entity.use-case';

/**
 * 동적 엔티티 등록 유스케이스 — 메타를 검증해 런타임 저장소(전용 DataSource)에 올린다.
 *
 * 역할: 예약된 표준 컬럼 이름 충돌을 등록 전에 거부하고(§7.6), 검증을 통과한 정의만
 *       store.register 로 넘긴다. 부트스트랩·DDL 게이트·제네릭 CRUD 가 공유하는 단일 등록 경로.
 * 운영: 재등록(같은 name 덮어쓰기)이 안전하다 — 메타가 바뀌면 다시 부르면 된다(멱등).
 */
@Injectable()
export class RegisterEntityService implements RegisterEntityUseCase {
  private readonly logger = new Logger(RegisterEntityService.name);

  constructor(
    @Inject(ENTITY_DEF_REPOSITORY) private readonly defs: EntityDefRepository,
    @Inject(DYNAMIC_ENTITY_STORE) private readonly store: DynamicEntityStore,
  ) {}

  async registerById(entityId: string): Promise<EntityDef | null> {
    const def = await this.defs.findById(entityId);
    if (!def) return null;
    await this.registerDef(def);
    return def;
  }

  async ensureRegistered(name: string): Promise<EntityDef | null> {
    const def = await this.defs.findByName(name);
    if (!def) return null;
    // 이미 올라가 있으면 그대로 쓴다 — 메타 변경 반영 시점은 DDL 적용(apply)이 재등록으로 보장.
    if (!this.store.registered(def.name)) await this.registerDef(def);
    return def;
  }

  private async registerDef(def: EntityDef): Promise<void> {
    const columns = await this.defs.findColumns(def.id);
    // 표준 컬럼(id·domain_id·시각·감사)은 엔진이 합성한다 — 같은 이름의 비즈니스 컬럼은 거부.
    const clashes = reservedNameViolations(columns);
    if (clashes.length > 0) {
      throw new BadRequestException(
        `'${clashes.join(', ')}' 은 엔진이 자동으로 붙이는 예약 컬럼이에요. 비즈니스 컬럼 이름을 바꿔주세요.`,
      );
    }
    // 테이블·컬럼 이름은 DDL/쿼리에 식별자로 그대로 들어간다 — 안전 패턴 밖 이름은 거부.
    const unsafe = identifierViolations(def.tableName, columns);
    if (unsafe.length > 0) {
      throw new BadRequestException(
        `'${unsafe.join(', ')}' 은 테이블/컬럼 이름으로 쓸 수 없어요. 영문·숫자·밑줄(_)만, 숫자로 시작하지 않게 지어주세요.`,
      );
    }
    await this.store.register(def, columns);
    this.logger.log(`동적 엔티티 등록 (name=${def.name}, table=${def.tableName}, 컬럼 ${columns.length})`);
  }
}
