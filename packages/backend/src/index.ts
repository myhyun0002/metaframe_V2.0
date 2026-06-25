/**
 * @metaframe/backend 공개 진입점(core) — L2 서비스가 import 하는 유일한 계약 표면.
 * 여기 export 된 것만 공개 API 다. 그 외(컨트롤러·서비스·리포지토리·매퍼·ORM 엔티티)는 internal —
 * ORM 엔티티는 각 모듈의 forFeature + 소비 앱의 autoLoadEntities 로 DB 연결에 합류하므로 노출이 필요 없다.
 */

// HTTP 서버 공통 기본값 — 소비 앱 부트스트랩(main.ts)이 NestFactory.create 직후 호출한다(ETag off 등).
export { applyMetaframeHttpDefaults } from './shared/http/configure-http-server';

// NestJS 모듈 — 소비 앱의 컴포지션 루트가 imports 에 올린다. AuthModule 은 opt-in(올린 호스트만 인증 활성).
export { PlatformModule } from './platform/adapter/platform.module';
export { DynamicEntityModule } from './platform/dynamic-entity/adapter/dynamic-entity.module';
export { CredentialModule } from './credential/adapter/credential.module';
export { AuthModule } from './auth/adapter/auth.module';

// 인증/권한 — 공개 라우트 마킹·super 영역 마킹·확장점 레지스트리(전략·행 scope)·principal 공유 포트·권한 체크 포트.
export { Public } from './auth/adapter/in/web/public.decorator';
export { RequireSuper } from './auth/adapter/in/web/account-flags.decorator';
export { AuthStrategyRegistry } from './shared/auth/auth-strategy';
export type { AuthStrategy } from './shared/auth/auth-strategy';
export type { AuthPrincipal } from './shared/auth/auth-principal';
export { RowScopeContributorRegistry } from './shared/auth/row-scope-registry';
export type { RowScopeContributor } from './shared/auth/row-scope-registry';
export { CURRENT_PRINCIPAL } from './shared/auth/current-principal';
export type { CurrentPrincipal } from './shared/auth/current-principal';
export { AUTHORIZATION } from './auth/application/port/in/authorization.use-case';
export type { Authorization } from './auth/application/port/in/authorization.use-case';
export {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
} from './auth/application/port/in/manage-auth-accounts.use-case';
export type {
  EnsureUserInput,
  ManageAuthAccountsUseCase,
} from './auth/application/port/in/manage-auth-accounts.use-case';
export type { AuthSnapshot, Grants } from './auth/domain/model/grants';
export { AccountLockedError } from './auth/domain/model/account-locked-error';
// CRUD 권한 키 명명(단일 출처) + 자동 시드 확장 포트(엔티티 생성 시 동작 권한 4종을 채우는 지점).
export {
  CRUD_ACTIONS,
  crudPermissionKey,
  crudPermissionKeys,
  crudPermissionName,
  crudRequirementsFor,
} from './auth/domain/model/crud-permission';
export type { CrudAction } from './auth/domain/model/crud-permission';
export {
  CRUD_PERMISSION_PROVISIONER,
  CrudPermissionProvisionerRegistry,
} from './shared/auth/crud-permission-provisioner';
export type { CrudPermissionProvisioner } from './shared/auth/crud-permission-provisioner';

// 도메인(테넌트) 관리 — 플랫폼 운영자(super)가 테넌트를 만들고 목록을 보는 포트(시드·super 콘솔이 소비).
export { MANAGE_DOMAINS_USE_CASE } from './platform/application/port/in/manage-domains.use-case';
export type { DomainView, ManageDomainsUseCase, NewDomain } from './platform/application/port/in/manage-domains.use-case';

// 테넌트 스코프 실행 컨텍스트 — 요청 단위로 활성 도메인을 푸는 포트. 미들웨어가 요청을 도메인으로 감을 때
// 쓰고, 호스트의 시드·배치 스크립트가 cross-domain 작업(특정 도메인에 계정 생성 등)을 할 때 run(domainId, fn)
// 으로 그 범위를 명시한다. 주입 토큰=TENANT_CONTEXT, 인스턴스=RequestTenantContext(run 보유).
export { TENANT_CONTEXT } from './shared/tenant/tenant-context';
export type { TenantContext } from './shared/tenant/tenant-context';
export { RequestTenantContext } from './shared/tenant/request-tenant-context';

// 파일 업로드 — 스토리지 포트(어댑터 교체로 저장소 재정의)·1-슬롯 교체 레지스트리·고아 GC 유스케이스.
export { FileModule } from './file/adapter/file.module';
export { STORAGE_PORT } from './file/domain/port/out/storage-port';
export type { StoragePort } from './file/domain/port/out/storage-port';
export { StoragePortRegistry } from './file/adapter/out/storage/storage-port-registry';
export { CLEANUP_ORPHAN_FILES } from './file/application/port/in/cleanup-orphan-files.use-case';
export type { CleanupOrphanFiles } from './file/application/port/in/cleanup-orphan-files.use-case';

// 잡 스케줄러 — DB 주도 동적 스케줄러(opt-in). @Schedulable 화이트리스트 메서드만 실행 대상이 된다.
export { JobModule } from './job/job.module';
export { Schedulable } from './job/decorator/schedulable.decorator';
export type { SchedulableOptions } from './job/decorator/schedulable.decorator';
export type { ScheduleType } from './job/domain/model/schedule-type';
export { SCHEDULE_TYPES, isScheduleType } from './job/domain/model/schedule-type';
export { seedJobs } from './job/job-seed';

// credential — 외부 API 키 보관소 포트(값은 런타임에만 읽는다).
export { CREDENTIAL_STORE } from './credential/domain/port/out/credential-store';
export type { CredentialStore } from './credential/domain/port/out/credential-store';
export { Credential } from './credential/domain/model/credential';
export type { CredentialMeta } from './credential/domain/model/credential';

// 공유 영속 인프라 — 감사 컬럼 베이스·표준 엔티티 베이스·bigint 변환·DataSource 빌더·PG 오류 사용자 안내.
export { BaseOrmEntity } from './shared/persistence/base-orm-entity';
export { StandardOrmEntity } from './shared/persistence/standard-orm-entity';
export { bigintNumberTransformer } from './shared/persistence/bigint-number.transformer';
export { buildDataSourceOptions } from './shared/persistence/data-source-options';
export { pgErrorCode, pgUserMessage } from './shared/persistence/pg-user-message';

// 서버측 액션 핸들러 레지스트리 — 화면 버튼 서버 커스텀 동작의 확장점(L2 가 핸들러 등록).
export * from './shared/action/action-registry';

// 그리드 서버 쿼리 엔진 — 검색/정렬/페이징 화이트리스트 해석.
export * from './shared/query/grid-query';

// 선언적 쿼리 코드 API — 명명 연산자·QuerySpec·SQL 푸시다운 실행기·타입드 플루언트 빌더.
export * from './shared/query/query-spec';
export * from './shared/query/operators';
export * from './shared/query/query-runner';
export * from './shared/query/query-builder';
export * from './shared/query/grid-to-spec';

// 쿼리 화면 노출 — 등록된 (조인) 쿼리를 GET /query/:name + 표준 그리드로(opt-in). 소비측이 자기 엔티티
// join 을 ExposedQueryRegistry 에 register 하면 검색·정렬·페이징을 얹은 그리드 행을 반환한다(구체 쿼리 L1 0건).
export { QueryExposureModule } from './platform/query-exposure/adapter/query-exposure.module';
export { ExposedQueryRegistry } from './platform/query-exposure/exposed-query-registry';
export type {
  ExposedColumn,
  ExposedQuery,
  ExposedQueryPage,
} from './platform/query-exposure/domain/model/exposed-query';

// 비전 분석 — 이미지 한 장을 AI 비전 모델에 보내 분석 텍스트를 받는 범용 메커니즘(opt-in·additive). 소비측이
// 모듈을 import 하면 POST /vision/analyze 가 켜진다. 키가 있으면 실연동, 없으면 mock+키 안내(死메타 회피).
export { VisionModule } from './platform/vision/adapter/vision.module';
export { VISION_ANALYZER } from './platform/vision/domain/port/out/vision-analyzer';
export type { VisionAnalyzer } from './platform/vision/domain/port/out/vision-analyzer';
export { ANALYZE_IMAGE_USE_CASE } from './platform/vision/application/port/in/analyze-image.use-case';
export type { AnalyzeImageUseCase } from './platform/vision/application/port/in/analyze-image.use-case';
export type { VisionInput, VisionResult } from './platform/vision/domain/model/vision';

// 시드 헬퍼 — 멱등 화면/공통코드/동적 엔티티/인증 시드. 서비스 시드 스크립트가 조립해 호출한다.
export {
  GRID_BUTTONS,
  cleanupRetiredScreens,
  seedAdoptEntity,
  seedCommonCodes,
  seedDynamicEntities,
  seedEntities,
  seedScreen,
  seedSettingsScreens,
} from './platform/platform-seed';
export type {
  ButtonSpec,
  CodeGroupSpec,
  ColumnSpec,
  DetailSpec,
  EntitySeedSpec,
  MenuSpec,
} from './platform/platform-seed';
export { seedAuthAdmin } from './auth/auth-seed';
export type { SeedAuthAdminOptions } from './auth/auth-seed';

// 표면 분리 예약 토큰 — menus.category='*' = 전 표면 공용(웹·모든 디바이스 표면). 시드가 공용 메뉴 지정에 쓴다.
export { ALL_SURFACES } from './platform/domain/model/menu-tree';
