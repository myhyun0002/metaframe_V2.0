import '../src/demo-env';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import {
  CodeGroupSpec,
  CrudPermissionProvisionerRegistry,
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  MANAGE_DOMAINS_USE_CASE,
  ManageAuthAccountsUseCase,
  ManageDomainsUseCase,
  EntitySeedSpec,
  MenuSpec,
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

// 데모 홈 — 내장 템플릿이 아닌 커스텀 화면(web/screens/home.tsx)을 pageMap 으로 렌더한다.
// template 값이 화면 파일 상대경로라는 커스텀 화면 규약 자체가 스모크 검증 대상이다.
const HOME_MENU: MenuSpec = {
  name: 'dashboard',
  label: '홈',
  path: '/dashboard',
  menuType: 'SCREEN',
  icon: 'home',
  template: 'home',
  rank: 0,
  visible: true,
};

// 계정 관리 / 역할 관리 — 두 직접 Next 라우트로 분리한다(account-admin 1화면 폐기). path 가 catch-all
// 엔진보다 우선해 렌더하므로 template 은 쓰이지 않는다(페이지가 admin·super 가 아니면 자체 403 안내).
// 계정 관리는 계정 그리드(다중선택 액션바)+도메인 구역(super), 역할 관리는 역할 그리드+권한 설정 모달.
const ACCOUNTS_MENU: MenuSpec = {
  name: 'accounts',
  label: '계정 관리',
  path: '/accounts',
  menuType: 'SCREEN',
  icon: 'users',
  template: 'grid',
  rank: 90,
  // 특수 토큰 @admin — 도메인 운영자(is_admin)·플랫폼 운영자(is_super) 계정에게 사이드바에 보인다(서버 필터).
  authority: ['@admin'],
  visible: true,
};

const ROLES_MENU: MenuSpec = {
  name: 'roles',
  label: '역할 관리',
  path: '/roles',
  menuType: 'SCREEN',
  icon: 'shield',
  template: 'grid',
  rank: 91,
  authority: ['@admin'],
  visible: true,
};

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
    await seedScreen(app, ACCOUNTS_MENU, [], []);
    await seedScreen(app, ROLES_MENU, [], []);
    await seedSettingsScreens(app);
    await seedDynamicEntities(app);
    // 파일 업로드 표본 — 실 테이블+화면(file 컬럼 포함)을 멱등 생성(DDL 게이트+화면 동기화).
    await seedEntities(app, [SAMPLE_FILE_ENTITY]);
    await cleanupRetiredScreens(app, RETIRED_MENU_PATHS);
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
    const crudProvisioner = app.get(CrudPermissionProvisionerRegistry, { strict: false });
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
