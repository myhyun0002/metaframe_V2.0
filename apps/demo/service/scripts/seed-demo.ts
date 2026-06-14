import '../src/demo-env';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import {
  ButtonSpec,
  CodeGroupSpec,
  ColumnSpec,
  CrudPermissionProvisionerRegistry,
  DetailSpec,
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  MANAGE_DOMAINS_USE_CASE,
  ManageAuthAccountsUseCase,
  ManageDomainsUseCase,
  EntitySeedSpec,
  MenuSpec,
  RequestTenantContext,
  TENANT_CONTEXT,
  cleanupRetiredScreens,
  seedAuthAdmin,
  seedCommonCodes,
  seedDynamicEntities,
  seedEntities,
  seedScreen,
  seedSettingsScreens,
} from '@metaframe/backend';
import { AppModule } from '../src/app.module';
import { demoDatabaseName, withDatabase } from '../src/demo-db';

/**
 * 데모 메타 시드 — 시드 헬퍼 5종을 중립 메타로 조립 호출한다(전부 멱등 — 반복 실행 안전).
 *
 * 채우는 것: 중립 공통코드(sample_status)·데모 홈 커스텀 화면(/dashboard)·설정 화면(빌더·공통코드·
 * 엔티티 관리)·동적 엔티티 관리 화면(용어 편입)·인증 초기 관리자(admin 역할+계정). 데이터 그리드
 * 화면(샘플 항목 류)은 일부러 시드하지
 * 않는다 — 엔티티 정의→DDL→REST→화면의 전체 루프가 스모크의 검증 대상이라, 브라우저의 엔티티 관리
 * 화면에서 직접 만들어야 엔진이 검증된다.
 *
 * 사용: npm run demo:seed (데모 DB 가 없으면 만들고 시작한다 — 추가 수작업 0)
 */

// 중립 상태 코드그룹 — 스모크에서 code-combo 컬럼(bake-in 검증)이 바인딩할 선택지.
const DEMO_CODE_GROUPS: CodeGroupSpec[] = [
  {
    name: 'sample_status',
    description: '샘플 상태',
    bundle: 'demo',
    details: [
      { name: 'active', description: '활성', rank: 10 },
      { name: 'paused', description: '중지', rank: 20 },
      { name: 'hold', description: '보류', rank: 30 },
    ],
  },
];

// 데모 홈(대시보드) — 내장 템플릿이 아닌 커스텀 화면(web/screens/dashboard.tsx)을 pageMap 으로 렌더한다.
// template 값이 화면 파일 상대경로라는 커스텀 화면 규약 자체가 스모크 검증 대상이다.
const HOME_MENU: MenuSpec = {
  name: 'dashboard',
  label: '대시보드',
  path: '/dashboard',
  menuType: 'SCREEN',
  icon: 'layout-dashboard',
  template: 'dashboard',
  rank: 0,
  visible: true,
};

// 데모 워크스페이스 — 커스텀 화면(web/screens/workspace.tsx)으로 워크벤치(프로젝트·할일·활동·차트)를 보여준다.
const WORKSPACE_MENU: MenuSpec = {
  name: 'workspace',
  label: '워크스페이스',
  path: '/workspace',
  menuType: 'SCREEN',
  icon: 'layout-panel-left',
  template: 'workspace',
  rank: 1,
  visible: true,
};

// 계정 관리 — 메타 master-detail 화면(코드 0): 좌 계정 그리드(/admin/accounts/grid)·우 소속 도메인
// (/admin/accounts/:id/domain). 계정 운영(추가·활성/비활성·잠금해제·비번·역할)은 전부 그리드 버튼
// (account-* 액션·도메인배정은 super 독점)으로, 데모가 registerButtonHandler 로 핸들러를 붙인다. 커스텀 page.tsx 는 폐기 —
// catch-all 엔진이 이 메뉴 메타를 렌더한다.
const ACCOUNTS_MENU: MenuSpec = {
  name: 'accounts',
  label: '계정 관리',
  path: '/accounts',
  menuType: 'SCREEN',
  icon: 'users',
  template: 'grid',
  resourceUrl: '/admin/accounts/grid',
  idField: 'id',
  pageSize: 20,
  rank: 90,
  // 접근은 엔드포인트 권한 키(accounts:*)가 결정하므로 사이드바 가시성은 열어 둔다(가시성/접근 분리).
  // 권한 없는 계정에게 메뉴는 보여도 데이터 요청은 가드가 403 으로 막는다(permission 기반 메뉴 필터는 후속).
  authority: null,
  visible: true,
  detailLayout: 'left-right',
};

// 마스터(계정) 컬럼 — 아이디·이름은 검색 가능, 권한레벨·상태는 표시. 읽기 전용(gridSaveUrl 없음·운영은 버튼).
const ACCOUNTS_COLUMNS: ColumnSpec[] = [
  { name: 'loginId', label: '아이디', colType: 'string', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
  { name: 'name', label: '이름', colType: 'string', gridRank: 2, gridAlign: 'left', searchRank: 2, searchEditor: 'text', searchOper: 'like' },
  { name: 'level', label: '권한레벨', colType: 'string', gridRank: 3, gridAlign: 'center' },
  { name: 'status', label: '상태', colType: 'string', gridRank: 4, gridAlign: 'center' },
  { name: 'domain', label: '소속 도메인', colType: 'string', gridRank: 5, gridAlign: 'left' },
];

// 마스터(계정) 버튼 — 계정 추가(좌상)·선택 계정 운영(우하·활성/비활성/잠금/비번/역할). 동작은 account-* 액션
// 키로 데모가 registerButtonHandler 로 붙인다(입력 없는 건 즉시·입력 필요한 건 모달).
const ACCOUNTS_BUTTONS: ButtonSpec[] = [
  { name: 'accountCreate', label: '계정 추가', action: 'account-create', position: 'top-right', style: 'primary', icon: 'user-plus', rank: 1 },
  { name: 'accountActivate', label: '활성화', action: 'account-activate', position: 'bottom-right', style: 'default', icon: 'check', rank: 1 },
  { name: 'accountDeactivate', label: '비활성화', action: 'account-deactivate', position: 'bottom-right', style: 'default', icon: 'ban', rank: 2 },
  { name: 'accountUnlock', label: '잠금 해제', action: 'account-unlock', position: 'bottom-right', style: 'default', icon: 'lock-open', rank: 3 },
  { name: 'accountPassword', label: '비밀번호 변경', action: 'account-password', position: 'bottom-right', style: 'default', icon: 'key-round', rank: 4 },
  { name: 'accountRoles', label: '역할 설정', action: 'account-roles', position: 'bottom-right', style: 'default', icon: 'shield', rank: 5 },
  // 도메인 배정 — super 독점. auth '@super' 로 화면 메타에서 걸러 플랫폼 운영자에게만 보인다(admin·일반엔 숨김).
  { name: 'accountDomain', label: '도메인 배정', action: 'account-domain', position: 'bottom-right', style: 'default', icon: 'building-2', auth: '@super', rank: 6 },
];

// 자식(소속 도메인) 섹션 — 선택 계정의 도메인 1줄. 읽기 전용(saveUrl 없음). 응답은 items 키 배열.
const ACCOUNTS_DETAILS: DetailSpec[] = [
  {
    name: 'domain',
    searchUrl: '/admin/accounts/:id/domain',
    masterField: 'id',
    columns: [
      { name: 'name', label: '도메인', colType: 'string', gridRank: 1, gridAlign: 'left' },
      { name: 'description', label: '설명', colType: 'string', gridRank: 2, gridAlign: 'left' },
    ],
    buttons: [],
  },
];

// 역할 관리 — 메타 grid 화면(코드 0): 역할 그리드(/admin/roles/grid)에 버튼 컬럼 2개([담당 계정]·[권한 설정])를
// 행마다 심는다. 둘 다 버튼 필드타입(셀 액션→행 역할의 모달)이고 [역할 추가]=그리드 버튼(top-right)이다.
// 데모가 registerCellAction/registerButtonHandler 로 붙인다.
const ROLES_MENU: MenuSpec = {
  name: 'roles',
  label: '역할 관리',
  path: '/roles',
  menuType: 'SCREEN',
  icon: 'shield',
  template: 'grid',
  resourceUrl: '/admin/roles/grid',
  idField: 'id',
  pageSize: 20,
  rank: 91,
  // 접근은 엔드포인트 권한 키(roles:*)가 결정하므로 사이드바 가시성은 열어 둔다(가시성/접근 분리).
  authority: null,
  visible: true,
};

// 역할 컬럼 — 이름(검색)·설명 + 버튼 컬럼 2개. 버튼 컬럼은 행 역할 id(idField=id)를 셀 액션에 싣고(버튼
// 필드타입이 rowId 로 전달), gridFormat='액션:라벨'. 컬럼명은 데이터 필드가 아니라 동작을 가리킨다(서로 달라야 함).
const ROLES_COLUMNS: ColumnSpec[] = [
  { name: 'name', label: '역할', colType: 'string', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
  { name: 'description', label: '설명', colType: 'string', gridRank: 2, gridAlign: 'left' },
  { name: 'managedAccounts', label: '담당 계정', colType: 'string', gridEditor: 'button', gridFormat: 'role-accounts:담당 계정', gridRank: 3, gridAlign: 'center' },
  { name: 'rolePermissions', label: '권한 설정', colType: 'string', gridEditor: 'button', gridFormat: 'role-permissions:권한 설정', gridRank: 4, gridAlign: 'center' },
];

// 역할 버튼 — 역할 추가(좌상)뿐. 권한 설정·담당 계정은 행마다 버튼 컬럼으로 일원화했다(그리드 하단 버튼 폐기).
const ROLES_BUTTONS: ButtonSpec[] = [
  { name: 'roleCreate', label: '역할 추가', action: 'role-create', position: 'top-right', style: 'primary', icon: 'plus', rank: 1 },
];

// 폐기 화면 경로 — 통합으로 내린 옛 라우트(super 콘솔·도메인 관리)와 account-admin(→accounts·roles 분리)을
// 메뉴에서 제거한다(cleanupRetiredScreens). 메뉴 행은 create-only(I-46)라 기존 DB 는 fresh seed 필요.
const RETIRED_MENU_PATHS: string[] = ['/super-console', '/domain-admin', '/account-admin'];

// 파일 업로드 UX 표본 엔티티(도메인 중립) — col_type='file' 컬럼이 있는 실 테이블·화면을 만들어, fresh seed
// 후 빌더를 거치지 않고도 파일 업로드(빈 셀 자동 오픈→업로드→썸네일·값셀 미리보기+[변경]/[삭제]·비이미지
// 아이콘·크기 표시)를 바로 시각 검증하게 한다. 데이터 엔진의 빌더 생성 루프 검증은 그대로 빌더 스모크가 맡는다.
const SAMPLE_FILE_ENTITY: EntitySeedSpec = {
  entity: {
    name: 'sample_doc',
    tableName: 'sample_doc',
    description: '파일 업로드 표본',
    resourceUrl: '/data/sample_doc',
    saveUrl: '/data/sample_doc/bulk',
  },
  columns: [
    { name: 'title', description: '제목', colType: 'string', nullable: false, rank: 1 },
    { name: 'attachment', description: '첨부파일', colType: 'file', nullable: true, rank: 2 },
    { name: 'memo', description: '메모', colType: 'text', nullable: true, rank: 3 },
  ],
};

/** 데모 DB 가 없으면 만든다(있으면 무시) — postgres 기본 DB 에 붙어 CREATE DATABASE 만 한다. */
async function ensureDemoDatabase(): Promise<void> {
  const admin = new DataSource(withDatabase('postgres', { synchronize: false }));
  await admin.initialize();
  try {
    await admin.query(`CREATE DATABASE "${demoDatabaseName()}"`);
    console.log(`데모 DB 생성 (${demoDatabaseName()})`);
  } catch (err) {
    // 42P04 = duplicate_database — 이미 있으면 그대로 쓴다.
    if ((err as { code?: string }).code !== '42P04') throw err;
  } finally {
    await admin.destroy();
  }
}

async function main(): Promise<void> {
  await ensureDemoDatabase();
  // 앱 컨텍스트 부팅이 synchronize 로 스키마를 만들고, 시드 헬퍼가 유스케이스를 주입받아 메타를 채운다.
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    console.log('=== 데모 메타 시드 (중립 공통코드 + 홈 + 설정 화면 + 동적 엔티티) ===');
    // 코드그룹 먼저 — 화면 컬럼이 공통코드 그룹을 바인딩하므로 옵션이 비는 틈을 안 만든다.
    await seedCommonCodes(app, DEMO_CODE_GROUPS);
    await seedScreen(app, HOME_MENU, [], []);
    await seedScreen(app, WORKSPACE_MENU, [], []);
    await seedScreen(app, ACCOUNTS_MENU, ACCOUNTS_COLUMNS, ACCOUNTS_BUTTONS, ACCOUNTS_DETAILS);
    await seedScreen(app, ROLES_MENU, ROLES_COLUMNS, ROLES_BUTTONS);
    await seedSettingsScreens(app);
    await seedDynamicEntities(app);
    // 파일 업로드 표본 — 실 테이블+화면(file 컬럼 포함)을 멱등 생성(DDL 게이트+화면 동기화).
    await seedEntities(app, [SAMPLE_FILE_ENTITY]);
    await cleanupRetiredScreens(app, RETIRED_MENU_PATHS);
    // 운영 화면(계정·역할 관리) 접근은 엔드포인트 권한 키로 결정된다 — 두 화면 CRUD 4키를 카탈로그에 선시드해,
    // 바로 아래 seedAuthAdmin 의 전 권한 'admin' 역할이 그 키까지 묶어 운영자(admin/dadmin)가 깡통이 아니게 한다.
    const crudProvisioner = app.get(CrudPermissionProvisionerRegistry, { strict: false });
    await crudProvisioner.provisionForBase('accounts');
    await crudProvisioner.provisionForBase('roles');
    // 인증 초기 관리자 — 데모는 고정 자격(admin/admin1234)으로 만들어 스모크를 결정적으로 둔다(멱등·이미 있으면 비번 불변).
    await seedAuthAdmin(app, { loginId: 'admin', password: 'admin1234', name: '데모 관리자' });
    // B2B 멀티테넌트 시연 — 플랫폼 운영자(super) 1명 + 샘플 도메인 2개(전부 멱등).
    const accounts = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE, { strict: false });
    // super 는 도메인 운영도 포함하므로(super ⊃ admin) is_admin 도 함께 true — admin 영역 진입을 위해(0068 모델).
    await accounts.ensureUser({
      loginId: 'super',
      name: '플랫폼 운영자',
      password: 'super1234',
      isSuper: true,
      isAdmin: true,
    });
    const domains = app.get<ManageDomainsUseCase>(MANAGE_DOMAINS_USE_CASE, { strict: false });
    for (const name of ['acme', 'globex']) {
      // 이미 있으면 이름 유일 제약으로 거절되므로 무시한다(시드 재실행 안전).
      try {
        await domains.create({ name, description: `샘플 테넌트 ${name}` });
      } catch {
        /* 이미 존재 — 멱등 */
      }
    }
    // 타 도메인(acme·globex) 계정 — super 로 로그인하면 계정 관리 그리드에 전 도메인 계정이 뜨고(cross-domain),
    // dadmin(default 운영자)으로 로그인하면 default 계정만 보임을 눈으로 확인하게 한다. 직접 로그인 대상이
    // 아니라(단일 realm) super 의 전역 보기 표본이다. tenant.run 으로 그 도메인 스코프에서 계정을 만든다(멱등).
    const tenant = app.get<RequestTenantContext>(TENANT_CONTEXT, { strict: false });
    const domainIdByName = new Map((await domains.list()).map((d) => [d.name, d.id]));
    const tenantAccounts = [
      { domain: 'acme', loginId: 'acme-admin', name: 'acme 운영자', password: 'acme1234', isAdmin: true },
      { domain: 'acme', loginId: 'acme-user', name: 'acme 사용자', password: 'acme1234' },
      { domain: 'globex', loginId: 'globex-admin', name: 'globex 운영자', password: 'globex1234', isAdmin: true },
      { domain: 'globex', loginId: 'globex-user', name: 'globex 사용자', password: 'globex1234' },
    ];
    for (const acc of tenantAccounts) {
      const domainId = domainIdByName.get(acc.domain);
      if (domainId == null) continue;
      await tenant.run(domainId, () =>
        accounts.ensureUser({ loginId: acc.loginId, name: acc.name, password: acc.password, isAdmin: acc.isAdmin }),
      );
    }
    // 기본 도메인의 운영자(admin) — is_admin + admin 역할(전 권한)이라 위임 경계 안에서 자유롭게 관리한다.
    const dadmin = await accounts.ensureUser({
      loginId: 'dadmin',
      name: '도메인 운영자',
      password: 'dadmin1234',
      isAdmin: true,
    });
    const adminRole = await accounts.ensureRole('admin'); // seedAuthAdmin 이 만든 전 권한 역할.
    await accounts.assignRole(dadmin.id, adminRole.id);
    // 일반 사용자(권한 효과 검증 대상) — 빈 'viewer' 역할만 부여한다. 운영자가 계정 관리 화면의 권한 모달에서
    // 이 역할에 화면 CRUD 를 켜고 끄면, viewer 로 로그인했을 때 권한이 실제로 가려짐을 눈으로 확인할 수 있다
    // (CrudPermissionGuard·버튼 가시성의 시각 검증 — 처음엔 빈 권한이라 데이터 화면 동작이 막힌다).
    const viewerRole = await accounts.ensureRole('viewer', '권한 실험용 일반 역할(처음엔 빈 권한)');
    const viewer = await accounts.ensureUser({ loginId: 'viewer', name: '일반 사용자', password: 'viewer1234' });
    await accounts.assignRole(viewer.id, viewerRole.id);
    // CRUD 권한 자동 시드 시연 — 샘플 화면 1개의 동작 권한 4종(sample_report:read/create/update/delete)을
    // 권한 매트릭스에 미리 보인다. 빌더에서 엔티티를 만들면 같은 자동 시드가 라이브로 돈다(멱등).
    await crudProvisioner.provisionForEntity('sample_report');
    // 표본 엔티티 CRUD 권한 — 권한 모달에 sample_doc 화면 행이 뜨고, viewer 역할에 read 만 켜 권한 효과를
    // 시각 검증할 수 있게 한다(seedEntities 는 repository 직행이라 saveEntities 자동 시드 훅을 안 타므로 명시 호출).
    await crudProvisioner.provisionForEntity('sample_doc');
    console.log(
      '완료 — http://localhost:4001 (admin/admin1234 · super/super1234 · dadmin/dadmin1234 · viewer/viewer1234).',
    );
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
