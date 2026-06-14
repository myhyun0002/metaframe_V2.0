import { Inject, MiddlewareConsumer, Module, NestModule, OnModuleInit, Provider, RequestMethod } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import session from 'express-session';
import { AuthStrategyRegistry } from '../../shared/auth/auth-strategy';
import { CrudPermissionProvisionerRegistry } from '../../shared/auth/crud-permission-provisioner';
import { RowScopeContributorRegistry } from '../../shared/auth/row-scope-registry';
import { TENANT_CONTEXT, TenantContext } from '../../shared/tenant/tenant-context';
import { PlatformModule } from '../../platform/adapter/platform.module';
import { AUTH_CONFIG, AuthConfig, buildAuthConfigFromEnv } from '../auth-config';
import { AUTH_ACCOUNT_STORE } from '../domain/port/out/auth-account-store';
import { GRANTS_CACHE } from '../domain/port/out/grants-cache';
import { PASSWORD_HASHER } from '../domain/port/out/password-hasher';
import { AuthCrudPermissionProvisioner } from '../application/auth-crud-permission-provisioner';
import { AuthorizationService } from '../application/authorization.service';
import { LocalPasswordStrategy } from '../application/local-password.strategy';
import { ManageAuthAccountsService } from '../application/manage-auth-accounts.service';
import { ManageDomainAccountsService } from '../application/manage-domain-accounts.service';
import { ManageSuperAccountsService } from '../application/manage-super-accounts.service';
import { SaveAccountGridService } from '../application/save-account-grid.service';
import { SaveDomainGridService } from '../application/save-domain-grid.service';
import { AUTHORIZATION } from '../application/port/in/authorization.use-case';
import { MANAGE_AUTH_ACCOUNTS_USE_CASE } from '../application/port/in/manage-auth-accounts.use-case';
import { MANAGE_DOMAIN_ACCOUNTS_USE_CASE } from '../application/port/in/manage-domain-accounts.use-case';
import { MANAGE_SUPER_ACCOUNTS_USE_CASE } from '../application/port/in/manage-super-accounts.use-case';
import { SAVE_ACCOUNT_GRID_USE_CASE } from '../application/port/in/save-account-grid.use-case';
import { SAVE_DOMAIN_GRID_USE_CASE } from '../application/port/in/save-domain-grid.use-case';
import { AdminController } from './in/web/admin.controller';
import { AuthController } from './in/web/auth.controller';
import { AuthGuard } from './in/web/auth.guard';
import { AuthorizationGuard } from './in/web/authorization.guard';
import { CrudPermissionGuard } from './in/web/crud-permission.guard';
import { SESSION_COOKIE_NAME } from './in/web/auth-session';
import { CsrfGuard } from './in/web/csrf.guard';
import { MenuAuthorityController } from './in/web/menu-authority.controller';
import { MenuAuthorityInterceptor } from './in/web/menu-authority.interceptor';
import { PrincipalBindingMiddleware } from './in/web/principal-binding.middleware';
import { ScreenMetaAuthorityInterceptor } from './in/web/screen-meta-authority.interceptor';
import { SuperController } from './in/web/super.controller';
import { Argon2PasswordHasher } from './out/hash/argon2-password-hasher';
import { RedisGrantsCache } from './out/cache/redis-grants-cache';
import { RedisSessionStore } from './out/session/redis-session.store';
import { PermissionOrmEntity } from './out/persistence/permission.orm-entity';
import { RoleOrmEntity } from './out/persistence/role.orm-entity';
import { RolePermissionOrmEntity } from './out/persistence/role-permission.orm-entity';
import { TypeOrmAuthAccountStore } from './out/persistence/typeorm-auth-account.store';
import { UserOrmEntity } from './out/persistence/user.orm-entity';
import { UserRoleOrmEntity } from './out/persistence/user-role.orm-entity';

/** auth 모듈이 영속화하는 ORM 엔티티 목록 (forFeature·DataSource 공유). */
export const AUTH_ENTITIES = [
  UserOrmEntity,
  RoleOrmEntity,
  PermissionOrmEntity,
  RolePermissionOrmEntity,
  UserRoleOrmEntity,
];

// 세션 스토어 DI 토큰 — 미들웨어 조립(configure)이 인스턴스를 받아 express-session 에 꽂는다.
const SESSION_STORE = Symbol('SESSION_STORE');

/**
 * auth 모듈 조립 — 세션 인증(express-session+Redis)·로컬 로그인·CSRF·RBAC 4계층 권한의 opt-in 묶음.
 *
 * 무엇: 이 모듈을 imports 에 올린 호스트만 인증이 켜진다 — 전역 가드(인증→CSRF→권한)와 메뉴 필터
 *       인터셉터, 세션/principal 미들웨어가 전 라우트에 걸린다. 미도입 호스트는 현행 무인증 그대로다.
 * 운영: PlatformModule 의 테넌트 해석·CurrentPrincipal 컨텍스트·ActionRegistry·메뉴/화면 읽기를
 *       공유한다(인스턴스 공유 — 이중 구현 0). 부팅 시 'local' 전략을 레지스트리에 등록하고, 소비
 *       서비스는 AuthStrategyRegistry·RowScopeContributorRegistry 를 주입받아 자기 전략/행 scope 를
 *       붙인다(L1 수정 0 확장). Redis 미가동·SESSION_SECRET 누락이면 부팅이 명확히 실패한다.
 */
// REDIS_URL 은 컴포지션 루트(여기)에서 읽어 어댑터에 주입한다 — 어댑터는 환경을 모른다(§3.6).
const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

const providers: Provider[] = [
  { provide: AUTH_CONFIG, useFactory: buildAuthConfigFromEnv },
  { provide: AUTH_ACCOUNT_STORE, useClass: TypeOrmAuthAccountStore },
  { provide: PASSWORD_HASHER, useClass: Argon2PasswordHasher },
  {
    provide: GRANTS_CACHE,
    useFactory: (tenant: TenantContext) => new RedisGrantsCache(REDIS_URL, tenant),
    inject: [TENANT_CONTEXT],
  },
  {
    provide: SESSION_STORE,
    useFactory: (config: AuthConfig) => new RedisSessionStore(REDIS_URL, config.sessionTtlSeconds),
    inject: [AUTH_CONFIG],
  },
  // 확장점 레지스트리 — 소비 서비스가 주입받아 자기 인증 전략·행 scope 기여자를 등록한다.
  AuthStrategyRegistry,
  RowScopeContributorRegistry,
  LocalPasswordStrategy,
  { provide: AUTHORIZATION, useClass: AuthorizationService },
  { provide: MANAGE_AUTH_ACCOUNTS_USE_CASE, useClass: ManageAuthAccountsService },
  { provide: MANAGE_DOMAIN_ACCOUNTS_USE_CASE, useClass: ManageDomainAccountsService },
  { provide: MANAGE_SUPER_ACCOUNTS_USE_CASE, useClass: ManageSuperAccountsService },
  { provide: SAVE_ACCOUNT_GRID_USE_CASE, useClass: SaveAccountGridService },
  { provide: SAVE_DOMAIN_GRID_USE_CASE, useClass: SaveDomainGridService },
  // CRUD 권한 자동 시드 구현 — onModuleInit 에서 공유 레지스트리에 등록(dynamic-entity 가 소비).
  AuthCrudPermissionProvisioner,
  PrincipalBindingMiddleware,
  // 전역 가드 — 등록 순서대로 실행된다: 인증(401) → CSRF(403) → 화면/액션 권한(403) → CRUD 동작 권한(403).
  { provide: APP_GUARD, useClass: AuthGuard },
  { provide: APP_GUARD, useClass: CsrfGuard },
  { provide: APP_GUARD, useClass: AuthorizationGuard },
  { provide: APP_GUARD, useClass: CrudPermissionGuard },
  // 메뉴 트리 응답을 역할로 거른다(계층 ① — 캐시는 무필터 전체본 유지).
  { provide: APP_INTERCEPTOR, useClass: MenuAuthorityInterceptor },
  // 화면 메타 응답의 버튼을 권한 키(buttons.auth)로 거른다(버튼 가시성 — 캐시는 무필터 전체본 유지).
  { provide: APP_INTERCEPTOR, useClass: ScreenMetaAuthorityInterceptor },
];

@Module({
  imports: [TypeOrmModule.forFeature(AUTH_ENTITIES), PlatformModule],
  controllers: [AuthController, SuperController, AdminController, MenuAuthorityController],
  providers,
  exports: [
    AuthStrategyRegistry,
    RowScopeContributorRegistry,
    AUTHORIZATION,
    MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ],
})
export class AuthModule implements NestModule, OnModuleInit {
  constructor(
    private readonly strategies: AuthStrategyRegistry,
    private readonly localStrategy: LocalPasswordStrategy,
    private readonly crudProvisionerRegistry: CrudPermissionProvisionerRegistry,
    private readonly crudProvisioner: AuthCrudPermissionProvisioner,
    @Inject(SESSION_STORE) private readonly sessionStore: RedisSessionStore,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  onModuleInit(): void {
    // baseline 'local' 전략 등록 — 추가 전략은 소비 서비스가 같은 레지스트리에 register 한다.
    this.strategies.register(this.localStrategy);
    // CRUD 권한 자동 시드 구현을 공유 레지스트리에 등록 — dynamic-entity 가 엔티티 등록 시 이 구현을 부른다.
    this.crudProvisionerRegistry.register(this.crudProvisioner);
  }

  configure(consumer: MiddlewareConsumer): void {
    // 세션 미들웨어를 DI 인스턴스(Redis 스토어·설정)로 조립한다 — 쿠키 정책의 단일 정의 지점.
    const sessionMiddleware = session({
      secret: this.config.sessionSecret,
      name: SESSION_COOKIE_NAME,
      store: this.sessionStore,
      // 스토어가 수명을 소유한다 — 변경 없는 재저장은 끄고(touch 가 연장), 익명 세션은 만들지 않는다.
      resave: false,
      saveUninitialized: false,
      // 요청마다 만료를 연장한다(rolling idle) — touch 가 Redis TTL 을 다시 건다.
      rolling: true,
      cookie: {
        httpOnly: true,
        secure: this.config.cookieSecure,
        sameSite: 'lax',
        path: '/',
        maxAge: this.config.sessionTtlSeconds * 1000,
      },
    });
    // 세션 해석 → principal 바인딩 순서로 전 라우트에 건다 — 가드·컨트롤러는 이 컨텍스트 위에서 돈다.
    consumer
      .apply(sessionMiddleware, PrincipalBindingMiddleware)
      .forRoutes({ path: '{*splat}', method: RequestMethod.ALL });
  }
}
