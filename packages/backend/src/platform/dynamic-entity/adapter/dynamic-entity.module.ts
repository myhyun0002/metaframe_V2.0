import { Module, Provider } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformModule } from '../../adapter/platform.module';
import { FileModule } from '../../../file/adapter/file.module';
import { COMMIT_REFERENCES, CommitReferences } from '../../../file/application/port/in/commit-references.use-case';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../shared/auth/current-principal';
import { TENANT_CONTEXT, TenantContext } from '../../../shared/tenant/tenant-context';
import { ApplyEntityDdlService } from '../application/apply-entity-ddl.service';
import { DynamicEntityBootstrap } from '../application/dynamic-entity-bootstrap';
import { GenericDataService } from '../application/generic-data.service';
import { ManageEntityDefsService } from '../application/manage-entity-defs.service';
import { APPLY_ENTITY_DDL_USE_CASE } from '../application/port/in/apply-entity-ddl.use-case';
import { GENERIC_DATA_USE_CASE } from '../application/port/in/generic-data.use-case';
import { MANAGE_ENTITY_DEFS_USE_CASE } from '../application/port/in/manage-entity-defs.use-case';
import { REGISTER_ENTITY_USE_CASE } from '../application/port/in/register-entity.use-case';
import { SYNC_ENTITY_SCREEN_USE_CASE } from '../application/port/in/sync-entity-screen.use-case';
import { RegisterEntityService } from '../application/register-entity.service';
import { SyncEntityScreenService } from '../application/sync-entity-screen.service';
import { DYNAMIC_ENTITY_STORE } from '../domain/port/out/dynamic-entity-store';
import { ENTITY_DEF_REPOSITORY } from '../domain/port/out/entity-def-repository';
import { DataController } from './in/web/data.controller';
import { EntitiesController } from './in/web/entities.controller';
import { EntityDdlController } from './in/web/entity-ddl.controller';
import { TypeOrmDynamicEntityStore } from './out/dynamic/typeorm-dynamic-entity-store';
import { EntityChildDefOrmEntity } from './out/persistence/entity-child-def.orm-entity';
import { EntityColumnDefOrmEntity } from './out/persistence/entity-column-def.orm-entity';
import { EntityDefOrmEntity } from './out/persistence/entity-def.orm-entity';
import { TypeOrmEntityDefRepository } from './out/persistence/typeorm-entity-def.repository';

/** 동적 엔티티 메타 ORM 엔티티 목록 — 메인 DataSource(forFeature·autoLoadEntities) 등록용. */
export const DYNAMIC_ENTITY_META_ENTITIES = [
  EntityDefOrmEntity,
  EntityColumnDefOrmEntity,
  EntityChildDefOrmEntity,
];

/**
 * dynamic-entity 모듈 조립 — 엔티티 self-hosting 엔진(화면 정의→테이블+제네릭 REST, 코드 0).
 *
 * 메타 3테이블(메인 DataSource)을 읽어 전용 DataSource 에 EntitySchema 로 핫 등록하고,
 * /data/:entity 제네릭 REST 와 /entities/:id/apply DDL 게이트를 노출한다. 타 도메인 모듈은
 * 이 엔진에 의존하지 않는다(프론트만 HTTP 소비) — platform 의 테넌트·캐시 무효화만 같이 쓴다.
 * 운영: 부팅 시 전용 커넥션 풀이 열리고, 부트스트랩이 entities 메타 전체를 재등록한다(부분 격리).
 */
// 전용 풀 크기는 컴포지션 루트(여기)에서 읽어 주입한다 — 어댑터는 환경을 모른다(§3.6).
const DYNAMIC_DB_POOL_SIZE = Number(process.env.DYNAMIC_DB_POOL_SIZE ?? 4);

const providers: Provider[] = [
  { provide: ENTITY_DEF_REPOSITORY, useClass: TypeOrmEntityDefRepository },
  // 전용 DataSource·buildMetadatas 는 이 store 구현 한 곳에만 존재한다(격리 지점).
  {
    provide: DYNAMIC_ENTITY_STORE,
    useFactory: (tenant: TenantContext, principals: CurrentPrincipal, fileCommit: CommitReferences) =>
      new TypeOrmDynamicEntityStore(DYNAMIC_DB_POOL_SIZE, tenant, principals, fileCommit),
    inject: [TENANT_CONTEXT, CURRENT_PRINCIPAL, COMMIT_REFERENCES],
  },
  { provide: REGISTER_ENTITY_USE_CASE, useClass: RegisterEntityService },
  { provide: APPLY_ENTITY_DDL_USE_CASE, useClass: ApplyEntityDdlService },
  { provide: GENERIC_DATA_USE_CASE, useClass: GenericDataService },
  { provide: MANAGE_ENTITY_DEFS_USE_CASE, useClass: ManageEntityDefsService },
  { provide: SYNC_ENTITY_SCREEN_USE_CASE, useClass: SyncEntityScreenService },
  DynamicEntityBootstrap,
];

@Module({
  imports: [TypeOrmModule.forFeature(DYNAMIC_ENTITY_META_ENTITIES), PlatformModule, FileModule],
  controllers: [DataController, EntityDdlController, EntitiesController],
  providers,
})
export class DynamicEntityModule {}
