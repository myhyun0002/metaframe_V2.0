import { Module, Provider } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActionRegistry } from '../../shared/action/action-registry';
import { EntityWriteNotifier } from '../../shared/dynamic-write/entity-write-notifier';
import { CURRENT_PRINCIPAL, CurrentPrincipalContext } from '../../shared/auth/current-principal';
import {
  CRUD_PERMISSION_PROVISIONER,
  CrudPermissionProvisionerRegistry,
} from '../../shared/auth/crud-permission-provisioner';
import { CodeMapProvider } from '../application/code-map-provider';
import { GetScreenMetaService } from '../application/get-screen-meta.service';
import { ListCommonCodesService } from '../application/list-common-codes.service';
import { ListMenusService } from '../application/list-menus.service';
import { ManageCommonCodesService } from '../application/manage-common-codes.service';
import { ManageDomainsService } from '../application/manage-domains.service';
import { ManagePlatformService } from '../application/manage-platform.service';
import { TermMapProvider } from '../application/term-map-provider';
import { GET_SCREEN_META_USE_CASE } from '../application/port/in/get-screen-meta.use-case';
import { LIST_COMMON_CODES_USE_CASE } from '../application/port/in/list-common-codes.use-case';
import { LIST_MENUS_USE_CASE } from '../application/port/in/list-menus.use-case';
import { MANAGE_COMMON_CODES_USE_CASE } from '../application/port/in/manage-common-codes.use-case';
import { MANAGE_DOMAINS_USE_CASE } from '../application/port/in/manage-domains.use-case';
import { MANAGE_PLATFORM_USE_CASE } from '../application/port/in/manage-platform.use-case';
import { COMMON_CODE_CACHE } from '../domain/port/out/common-code-cache';
import { COMMON_CODE_REPOSITORY } from '../domain/port/out/common-code-repository';
import { DOMAIN_REGISTRY } from '../domain/port/out/domain-registry';
import { MENU_CACHE } from '../domain/port/out/menu-cache';
import { MENU_REPOSITORY } from '../domain/port/out/menu-repository';
import { RequestTenantContext } from '../../shared/tenant/request-tenant-context';
import { TENANT_CONTEXT, TenantContext } from '../../shared/tenant/tenant-context';
import { TERMINOLOGY_CACHE } from '../domain/port/out/terminology-cache';
import { TERMINOLOGY_REPOSITORY } from '../domain/port/out/terminology-repository';
import { ActionsController } from './in/web/actions.controller';
import { CommonCodeController } from './in/web/common-code.controller';
import { MenuController } from './in/web/menu.controller';
import { PlatformCacheController } from './in/web/platform-cache.controller';
import { TerminologyController } from './in/web/terminology.controller';
import { RedisCommonCodeCache } from './out/cache/redis-common-code-cache';
import { RedisMenuCache } from './out/cache/redis-menu-cache';
import { RedisTerminologyCache } from './out/cache/redis-terminology-cache';
import { cacheKeyNamespaceFromEnv } from '../../shared/cache/cache-key-namespace';
import { PLATFORM_ENTITIES } from './out/persistence/typeorm.options';
import { TypeOrmCommonCodeRepository } from './out/persistence/typeorm-common-code.repository';
import { TypeOrmDomainRepository } from './out/persistence/typeorm-domain.repository';
import { TypeOrmMenuRepository } from './out/persistence/typeorm-menu.repository';
import { TypeOrmTerminologyRepository } from './out/persistence/typeorm-terminology.repository';
import { StaticTenantContext } from './out/tenant/static-tenant-context';

/**
 * platform 모듈 조립 — 앱 전역 메타(메뉴·화면·컬럼·버튼) 레지스트리.
 *
 * Postgres(단일 원천)와 Redis(read-through 캐시)를 뒤에 두고, 셸·화면 엔진(읽기)과 관리 UI(쓰기)에
 * HTTP API 로 메타를 서빙한다. 다른 도메인 모듈(sourcing·catalog·recommendation)은 platform 에
 * 의존하지 않는다 — 프론트만 HTTP 로 소비한다. resource_url 등은 문자열이라 모듈 간 코드 결합이 0이다.
 * 운영: 부팅 시 1회 조립된다. Redis 어댑터가 onModuleInit 에서 연결을 확인하므로, Redis 미가동이면
 *       여기서 부팅이 명확히 실패한다(조용한 캐시 우회 없음).
 */
// REDIS_URL 은 컴포지션 루트(여기)에서 읽어 어댑터에 주입한다 — 어댑터는 환경을 모른다(§3.6).
const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
// 캐시 키 네임스페이스도 여기서 1회 읽어 어댑터에 주입한다 — 같은 Redis 를 공유하는 서비스 간 키 충돌 방지.
const CACHE_KEY_NS = cacheKeyNamespaceFromEnv();

const providers: Provider[] = [
  // 정적 테넌트 해석(부팅 시 기본 도메인 보장·해석) — 요청 컨텍스트가 없을 때의 폴백이자
  // 인증 미도입 호스트의 해석기. 요청별 실해석은 이 위에 RequestTenantContext 가 얹는다.
  StaticTenantContext,
  // 테넌트 해석 포트 — 요청 인지 구현이 표면이고, 바인딩이 없으면 정적 폴백으로 떨어진다.
  // 인증 미들웨어(opt-in)가 요청마다 세션의 활성 domainId 로 ALS 를 감는다. 미도입이면 항상 폴백(파리티).
  {
    provide: TENANT_CONTEXT,
    useFactory: (fallback: StaticTenantContext) => new RequestTenantContext(fallback),
    inject: [StaticTenantContext],
  },
  // 현재 요청 principal 컨텍스트 — 기본 익명(null). 인증 모듈(opt-in)이 요청마다 바인딩한다.
  { provide: CURRENT_PRINCIPAL, useClass: CurrentPrincipalContext },
  { provide: MENU_REPOSITORY, useClass: TypeOrmMenuRepository },
  { provide: DOMAIN_REGISTRY, useClass: TypeOrmDomainRepository },
  { provide: TERMINOLOGY_REPOSITORY, useClass: TypeOrmTerminologyRepository },
  { provide: COMMON_CODE_REPOSITORY, useClass: TypeOrmCommonCodeRepository },
  // 캐시 키가 테넌트 스코프라 캐시 어댑터도 TenantContext 를 받는다.
  {
    provide: MENU_CACHE,
    useFactory: (tenant: TenantContext) => new RedisMenuCache(REDIS_URL, tenant, CACHE_KEY_NS),
    inject: [TENANT_CONTEXT],
  },
  {
    provide: TERMINOLOGY_CACHE,
    useFactory: (tenant: TenantContext) =>
      new RedisTerminologyCache(REDIS_URL, tenant, CACHE_KEY_NS),
    inject: [TENANT_CONTEXT],
  },
  {
    provide: COMMON_CODE_CACHE,
    useFactory: (tenant: TenantContext) =>
      new RedisCommonCodeCache(REDIS_URL, tenant, CACHE_KEY_NS),
    inject: [TENANT_CONTEXT],
  },
  TermMapProvider,
  CodeMapProvider,
  { provide: LIST_MENUS_USE_CASE, useClass: ListMenusService },
  { provide: GET_SCREEN_META_USE_CASE, useClass: GetScreenMetaService },
  { provide: MANAGE_PLATFORM_USE_CASE, useClass: ManagePlatformService },
  { provide: MANAGE_DOMAINS_USE_CASE, useClass: ManageDomainsService },
  { provide: LIST_COMMON_CODES_USE_CASE, useClass: ListCommonCodesService },
  { provide: MANAGE_COMMON_CODES_USE_CASE, useClass: ManageCommonCodesService },
  // 서버 액션 확장점 — 소비 서비스가 부팅 시 핸들러를 register 하고, /actions/:key 가 dispatch 한다.
  ActionRegistry,
  // 엔티티 쓰기 후속 확장점 — 제네릭 데이터 엔진(쓰기)과 그 엔티티를 adopt 한 모듈(구독)이 공유한다.
  EntityWriteNotifier,
  // CRUD 권한 자동 시드 확장점(1-슬롯) — dynamic-entity 가 토큰으로 소비하고 AuthModule 이 구현을 등록한다.
  // 인스턴스 공유를 위해 공통 기반인 platform 에 둔다(미등록=no-op·인증 미도입 파리티).
  CrudPermissionProvisionerRegistry,
  { provide: CRUD_PERMISSION_PROVISIONER, useExisting: CrudPermissionProvisionerRegistry },
];

@Module({
  imports: [TypeOrmModule.forFeature(PLATFORM_ENTITIES)],
  controllers: [MenuController, TerminologyController, CommonCodeController, PlatformCacheController, ActionsController],
  providers,
  // dynamic-entity·auth 모듈이 같은 테넌트 해석·principal 컨텍스트·캐시 무효화·메뉴/화면 읽기를
  // 재사용한다(인스턴스 공유 — 이중 구현 0). ActionRegistry 는 소비측 서버 액션 등록 확장점이다.
  exports: [
    TENANT_CONTEXT,
    CURRENT_PRINCIPAL,
    MANAGE_PLATFORM_USE_CASE,
    MANAGE_DOMAINS_USE_CASE,
    GET_SCREEN_META_USE_CASE,
    LIST_MENUS_USE_CASE,
    ActionRegistry,
    EntityWriteNotifier,
    CrudPermissionProvisionerRegistry,
    CRUD_PERMISSION_PROVISIONER,
  ],
})
export class PlatformModule {}
