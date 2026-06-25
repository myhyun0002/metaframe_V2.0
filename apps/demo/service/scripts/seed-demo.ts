import '../src/demo-env';
import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import {
  ALL_SURFACES,
  ButtonSpec,
  CodeGroupSpec,
  ColumnSpec,
  DetailSpec,
  CrudPermissionProvisionerRegistry,
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  MANAGE_DOMAINS_USE_CASE,
  ManageAuthAccountsUseCase,
  ManageDomainsUseCase,
  EntitySeedSpec,
  MenuSpec,
  RequestTenantContext,
  TENANT_CONTEXT,
  cleanupRetiredScreens,
  crudPermissionKeys,
  seedAuthAdmin,
  seedCommonCodes,
  seedDynamicEntities,
  seedEntities,
  seedJobs,
  seedScreen,
  seedSettingsScreens,
} from '@metaframe/backend';
import { randomUUID } from 'crypto';
import { AppModule } from '../src/app.module';
import { demoDatabaseName, withDatabase } from '../src/demo-db';

/**
 * 데모 메타 시드 — 시드 헬퍼 5종을 중립 메타로 조립 호출한다(전부 멱등 — 반복 실행 안전).
 *
 * 채우는 것: 중립 공통코드(sample_status·app_surface)·데모 홈 커스텀 화면(/dashboard)·모바일 앱 메뉴(표면별
 * 분기 — @metaframe/app 셸이 device 필터로 받는다)·설정 화면(빌더·공통코드·
 * 엔티티 관리)·동적 엔티티 관리 화면(용어 편입)·인증 초기 관리자(admin 역할+계정)·권한 시나리오 계정
 * (전 권한 admin/dadmin·부분권한 운영자 opadmin·일반 viewer·도메인 운영자 acme-admin/globex-admin). 권한
 * 우회는 super 전용이라 모든 admin 계정은 실제 grant 역할을 받는다(우회 제거로 grant 없는 admin 은 깡통).
 * 데이터 그리드 화면(샘플 항목 류)은 일부러 시드하지
 * 않는다 — 엔티티 정의→DDL→REST→화면의 전체 루프가 스모크의 검증 대상이라, 브라우저의 엔티티 관리
 * 화면에서 직접 만들어야 엔진이 검증된다.
 *
 * 사용: npm run demo:seed (데모 DB 가 없으면 만들고 시작한다 — 추가 수작업 0)
 */

// 중립 상태 코드그룹 — 스모크에서 code-combo 컬럼(bake-in 검증)이 바인딩할 선택지.
// app_surface = 모바일 앱 표면(디바이스 클래스) 코드값 목록. @metaframe/app 셸이 GET /menus?device=<코드> 로
// 받는 표면 차원(menus.category 와 매칭)의 코드 출처다 — 표면 코드 목록은 소비측(L2)이 공통코드로 시드한다(ADR 0114).
// 코드값(sample-a·sample-b)은 도메인색 없는 중립 샘플이고, 데모 앱의 표면 전환 세그먼트가 같은 값으로 device 를 바꾼다.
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
  {
    name: 'app_surface',
    description: '앱 표면(디바이스 클래스)',
    bundle: 'demo',
    details: [
      { name: 'sample-a', description: '표면 A', rank: 10 },
      { name: 'sample-b', description: '표면 B', rank: 20 },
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

// 모바일 앱 메뉴 그룹 — @metaframe/app 셸(apps/demo-app)이 device 필터로 받는 메뉴를 한 그룹(menuType=MENU)에 묶는다.
// 그룹은 category=null(기본 표면=웹)이라 device 쿼리에선 제외되고, 자식 화면은 buildMenuTree 가 루트로 승격해 셸의
// 최상위(=탭바 내비 후보)가 된다. 웹 사이드바엔 이 그룹 하나로 모여 노출되고(앱 전용 화면), 모바일 앱엔 표면 필터를
// 통과한 자식만 뜬다(표면 분리 v2·ADR 0115).
const APP_GROUP_MENU: MenuSpec = {
  name: 'app-mobile',
  label: '모바일 앱',
  path: '/app',
  menuType: 'MENU',
  icon: 'smartphone',
  rank: 4,
  visible: true,
};

// 모바일 앱 화면 메뉴 — template 이 데모 앱의 화면 파일 베이스명(home·explore·detail…)과 매칭돼 React.lazy 로
// 렌더된다(코드 0 화면 추가의 모바일판). 표면 분리 v2(ADR 0115): 공용 화면은 ALL_SURFACES('*')라 어느 모바일
// 표면에서도 뜨고(홈·탐색·알림·상세·즐겨찾기), 표면 전용 화면은 표면 코드로 갈린다(주문=sample-a·활동=sample-b).
// 그래서 device=sample-a → 홈·탐색·알림·주문…, device=sample-b → 홈·탐색·알림·활동… 으로 갈린다. 웹 어드민 메뉴
// (category=null)는 모바일에서 전부 제외된다(시안 §4-05 표면 배지가 참이 되는 死메타0 계약).
const APP_HOME_MENU: MenuSpec = {
  name: 'app-home',
  label: '홈',
  path: '/app/home',
  menuType: 'SCREEN',
  icon: 'home',
  template: 'home',
  category: ALL_SURFACES,
  rank: 0,
  visible: true,
};
const APP_EXPLORE_MENU: MenuSpec = {
  name: 'app-explore',
  label: '탐색',
  path: '/app/explore',
  menuType: 'SCREEN',
  icon: 'search',
  template: 'explore',
  category: ALL_SURFACES,
  rank: 1,
  visible: true,
};
const APP_NOTIFICATIONS_MENU: MenuSpec = {
  name: 'app-notifications',
  label: '알림',
  path: '/app/notifications',
  menuType: 'SCREEN',
  icon: 'bell',
  template: 'notifications',
  category: ALL_SURFACES,
  rank: 2,
  visible: true,
};
// 주문/활동 — 표면 전용(주문=sample-a·활동=sample-b). 내비 cap(3) 초과라 더보기로 떨어지며, 활성 표면에 따라 갈린다.
const APP_ORDERS_MENU: MenuSpec = {
  name: 'app-orders',
  label: '주문',
  path: '/app/orders',
  menuType: 'SCREEN',
  icon: 'list',
  template: 'explore',
  category: 'sample-a',
  rank: 3,
  visible: true,
};
const APP_ACTIVITY_MENU: MenuSpec = {
  name: 'app-activity',
  label: '활동',
  path: '/app/activity',
  menuType: 'SCREEN',
  icon: 'activity',
  template: 'explore',
  category: 'sample-b',
  rank: 4,
  visible: true,
};
// 상세 — 탐색 리스트 행이 routerLink 로 여는 화면(전 표면). 탐색의 자식이라 라우트만 살고 더보기 목록엔 안 뜬다
// (시안 §4-04 상세는 리스트에서 진입·더보기 메뉴 아님·死메타0). 풀블리드(헤더·탭바 없음)는 앱 config.screenChrome.
const APP_DETAIL_MENU: MenuSpec = {
  name: 'app-detail',
  label: '상세',
  path: '/app/detail',
  menuType: 'SCREEN',
  icon: 'grid',
  template: 'detail',
  category: ALL_SURFACES,
  rank: 5,
  visible: true,
};
// 즐겨찾기 — 빈 상태(시안 §4-06) 시연 화면(전 표면). 더보기에서 진입한다.
const APP_FAVORITES_MENU: MenuSpec = {
  name: 'app-favorites',
  label: '즐겨찾기',
  path: '/app/favorites',
  menuType: 'SCREEN',
  icon: 'star',
  template: 'favorites',
  category: ALL_SURFACES,
  rank: 6,
  visible: true,
};
// 사진→AI 분석 — 업로드/촬영 → 비전 분석 → 결과 3상태(전 표면·ADR 0117). 중앙 FAB(primaryAction.route)가 연다.
const APP_VISION_MENU: MenuSpec = {
  name: 'app-vision',
  label: '사진 분석',
  path: '/app/vision',
  menuType: 'SCREEN',
  icon: 'camera',
  template: 'vision',
  category: ALL_SURFACES,
  rank: 7,
  visible: true,
};

// 사용자 관리 — 상위 그룹 메뉴(menuType=MENU·렌더 없음). 도메인/계정/역할 관리 세 화면을 하위(parentId)로 거느려
// 사이드바에서 "설정"처럼 접히는 그룹이 된다. authority=null 이라 admin 도 그룹을 보지만, 도메인 관리 자식만 @super 다.
const USER_MGMT_GROUP_MENU: MenuSpec = {
  name: 'user-management',
  label: '사용자 관리',
  path: '/user-management',
  menuType: 'MENU',
  icon: 'users',
  rank: 5,
  visible: true,
};

// 도메인 관리 — 내장 grid 메타(화면 코드 0): 도메인(테넌트) 목록을 검색·정렬·페이징하고 행을 추가/수정/삭제한다.
// 조회는 /super/domains/grid, [저장]은 표준 bulk 엔벨로프를 받아 생성/수정/삭제로 팬아웃하는 /super/domains/save 다.
// 삭제는 빈 도메인만(계정·역할 0·아니면 서버가 400). super 독점 — 메뉴는 @super 로 가리고 엔드포인트는 @RequireSuper.
// 도메인은 상단바 활성 도메인 선택기와 같은 cross-domain 소스(listAll)라, 여기서 만들면 곧 선택기에도 뜬다.
const DOMAINS_MENU: MenuSpec = {
  name: 'domains',
  label: '도메인 관리',
  path: '/domains',
  menuType: 'SCREEN',
  icon: 'building',
  // 내장 grid 템플릿(detail 없음·평면 편집 그리드). ★'master-detail' 같은 비-내장 문자열 금지(I-58 死메타 재발 방지).
  template: 'grid',
  resourceUrl: '/super/domains/grid',
  idField: 'id',
  pageSize: 20,
  rank: 1,
  // 전용 저장(표준 bulk → 생성/수정/삭제 팬아웃). 삭제 빈-도메인 강제·super 단언은 서버가 최종.
  gridSaveUrl: '/super/domains/save',
  // super 독점 가시성(@super 토큰) — 일반/도메인 운영자에겐 메뉴가 안 보이고, 엔드포인트는 @RequireSuper 로 이중 강제.
  authority: ['@super'],
  visible: true,
};

// 도메인 컬럼 — 도메인명(검색·편집)·설명(편집). 'name' 은 계정 '이름'·역할 '역할'과 공유 충돌하므로 명시 term 키
// label.domainName(계정 detail 도메인 배정과 같은 의미라 키 공유). id 는 idField 캐리(저장 시 updated 행이 싣는다).
const DOMAINS_COLUMNS: ColumnSpec[] = [
  { name: 'name', term: 'label.domainName', label: '도메인', colType: 'string', gridEditor: 'text', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
  { name: 'description', label: '설명', colType: 'string', gridEditor: 'text', gridRank: 2, gridAlign: 'left' },
];

// 도메인 버튼 — 행 추가/삭제(좌상)·저장(우상). 전부 내장 그리드 액션(add/delete/save)이라 별도 핸들러가 필요 없다.
// 추가=빈 행→created, 수정=dirty 행→updated, 선택 삭제=deleted 로 bulk 엔벨로프에 실려 전용 저장으로 간다.
const DOMAINS_BUTTONS: ButtonSpec[] = [
  { name: 'domainAdd', label: '도메인 추가', action: 'add', position: 'top-left', style: 'primary', icon: 'plus', rank: 1 },
  { name: 'domainDelete', label: '삭제', action: 'delete', position: 'top-left', style: 'danger', icon: 'trash-2', rank: 2 },
  { name: 'domainSave', label: '저장', action: 'save', position: 'top-right', style: 'primary', icon: 'save', rank: 1 },
];

// 계정 관리 — 내장 master-detail 메타(화면 코드 0): 좌 계정 그리드(/admin/accounts/grid)·우 도메인 배정 그리드.
// 좌측은 '관리자'(is_admin)·'활성'(active) 체크박스를 토글해 [저장]하면 전용 저장 엔드포인트(/admin/accounts/save)가
// op 별로 팬아웃하고(레벨=super·활성=accounts:update·서버 최종 강제), 행을 고르면 우측 도메인 배정 그리드가 그 계정의
// 소속을 바꾼다(radio 단일선택→/admin/accounts/:id/domain·super 독점). 남는 버튼(추가·비번·역할·잠금)은 account-*
// 액션 키로 데모가 registerButtonHandler 로 붙인다.
const ACCOUNTS_MENU: MenuSpec = {
  name: 'accounts',
  label: '계정 관리',
  path: '/accounts',
  menuType: 'SCREEN',
  icon: 'users',
  // 내장 템플릿은 grid 하나뿐 — detail(우측 섹션)이 동반되면 grid 템플릿이 좌/우 MasterDetail 로 렌더한다(공통코드 관리와 동일 패턴).
  template: 'grid',
  resourceUrl: '/admin/accounts/grid',
  idField: 'id',
  pageSize: 20,
  rank: 90,
  detailLayout: 'left-right',
  // 좌측 master 의 [저장] 영속 계약 — 표준 bulk 엔벨로프를 받아 isAdmin/active diff 로 팬아웃하는 전용 엔드포인트.
  gridSaveUrl: '/admin/accounts/save',
  // 접근은 엔드포인트 권한 키(accounts:*)가 결정하므로 사이드바 가시성은 열어 둔다(가시성/접근 분리).
  // 권한 없는 계정에게 메뉴는 보여도 데이터 요청은 가드가 403 으로 막는다(permission 기반 메뉴 필터는 후속).
  authority: null,
  visible: true,
};

// 좌측 master(계정) 컬럼 — 아이디·이름은 검색 가능(읽기 표시 readonly), '관리자'(is_admin)·'활성'(active)은 편집
// 가능한 체크박스다. 표시값 isAdmin·active 는 백엔드가 level≠'normal'·status==='active' 로 파생해 행에 싣고,
// level·status·domainId 는 컬럼 미표시 캐리값으로 함께 실려 저장 diff·우측 현재 소속의 기준이 된다(컬럼 선언 불요).
const ACCOUNTS_COLUMNS: ColumnSpec[] = [
  { name: 'loginId', label: '아이디', colType: 'string', gridEditor: 'readonly', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
  // 'name' 컬럼은 계정·도메인·역할 화면이 공유해 관례 키 label.name 으로 전역 충돌하므로, 화면마다 명시 term 키로 가른다(label.accountName).
  { name: 'name', term: 'label.accountName', label: '이름', colType: 'string', gridEditor: 'readonly', gridRank: 2, gridAlign: 'left', searchRank: 2, searchEditor: 'text', searchOper: 'like' },
  { name: 'isAdmin', label: '관리자', colType: 'boolean', gridEditor: 'boolean', gridRank: 3, gridAlign: 'center' },
  { name: 'active', label: '활성', colType: 'boolean', gridEditor: 'boolean', gridRank: 4, gridAlign: 'center' },
];

// 좌측 master 버튼 — 계정 추가(좌상)·토글 저장(우상·내장 save 액션→grid_save_url 전용 엔드포인트)·선택 계정 운영
// (우하·잠금/비번/역할). 활성은 이제 좌측 '활성' 체크박스가 맡고, 도메인 배정은 우측 detail 이 맡는다. save 외 동작은
// account-* 액션 키로 데모가 registerButtonHandler 로 붙인다.
const ACCOUNTS_BUTTONS: ButtonSpec[] = [
  { name: 'accountCreate', label: '계정 추가', action: 'account-create', position: 'top-left', style: 'primary', icon: 'user-plus', rank: 1 },
  { name: 'accountSave', label: '저장', action: 'save', position: 'top-right', style: 'primary', icon: 'save', rank: 1 },
  { name: 'accountUnlock', label: '잠금 해제', action: 'account-unlock', position: 'bottom-right', style: 'default', icon: 'lock-open', rank: 1 },
  { name: 'accountPassword', label: '비밀번호 변경', action: 'account-password', position: 'bottom-right', style: 'default', icon: 'key-round', rank: 2 },
  { name: 'accountRoles', label: '역할 설정', action: 'account-roles', position: 'bottom-right', style: 'default', icon: 'shield', rank: 3 },
];

// 우측 detail(도메인 배정) — search_url 은 전체 도메인 옵션 + 현재 소속 checked(super 전체·비-super 1건)를 items
// 로 돌려주고, save_url 은 체크된 도메인 1건으로 계정을 옮긴다(super 독점). 'checked'는 radio(단일선택) — 한 행을
// 켜면 그리드가 타 행을 자동 해제하고, 서버도 checked≠1 을 막는다. domainId 는 컬럼 미표시 캐리(이동 대상).
const ACCOUNTS_DETAILS: DetailSpec[] = [
  {
    name: 'domainAssign',
    searchUrl: '/admin/accounts/:id/domains',
    dataProp: null,
    saveUrl: '/admin/accounts/:id/domain',
    masterField: 'id',
    columns: [
      { name: 'checked', label: '소속', colType: 'boolean', gridEditor: 'radio', gridRank: 1, gridAlign: 'center' },
      // 도메인명 — 도메인 관리 화면과 같은 의미라 term 키 label.domainName 을 공유한다(계정 '이름'·역할 '역할'과 안 섞임).
      { name: 'name', term: 'label.domainName', label: '도메인', colType: 'string', gridEditor: 'readonly', gridRank: 2, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
      { name: 'description', label: '설명', colType: 'string', gridEditor: 'readonly', gridRank: 3, gridAlign: 'left' },
    ],
    buttons: [{ name: 'domainSave', label: '저장', action: 'save', position: 'top-right', style: 'primary', icon: 'save', rank: 1 }],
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
  // 역할명 — 'name' 공유 충돌을 피해 명시 term 키 label.roleName(계정 '이름'·도메인 '도메인'과 안 섞임).
  { name: 'name', term: 'label.roleName', label: '역할', colType: 'string', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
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
// lookup 팝업 소스 표본 — 분류 한 컬럼(name)짜리 참조 엔티티. sample_doc 의 분류 컬럼이 이 행들을
// 공통 lookup 팝업으로 띄워 고르게 한다(refEntity 로 /data/sample_category 파생).
const SAMPLE_CATEGORY_ENTITY: EntitySeedSpec = {
  entity: {
    name: 'sample_category',
    tableName: 'sample_category',
    description: '분류 표본(lookup 소스)',
    resourceUrl: '/data/sample_category',
    saveUrl: '/data/sample_category/bulk',
  },
  // name(분류명) + code(분류코드) — 두 컬럼이라 lookup 팝업이 2칸 fallback 이 아니라 이 화면대로(구성 가능
  // 팝업) 그려지고, code 는 sample_doc 의 동명 컬럼 자동 채움 표본이 된다.
  columns: [
    { name: 'name', description: '분류명', colType: 'string', nullable: false, rank: 1 },
    { name: 'code', description: '분류코드', colType: 'string', nullable: true, rank: 2 },
  ],
};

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
    // 분류 = sample_category 의 id(uuid)를 text 로 담는 참조 컬럼. 참조 메타를 엔티티 컬럼에 선언해
    // 조회 시 표시명(name)이 category__display 로 인라인된다(읽기 모드에서 raw id 가 아닌 '알파' 표시).
    {
      name: 'category',
      description: '분류',
      colType: 'string',
      nullable: true,
      rank: 3,
      refEntity: 'sample_category',
      refValueField: 'id',
      refDisplayField: 'name',
    },
    // 분류 선택 시 자동 채움 표본 — code 는 sample_category.code 와 동명(자동 매칭), categoryLabel 은 이름이
    // 달라 category 컬럼의 ref_field_map 명시 매핑(categoryLabel←name)으로 채워진다.
    { name: 'code', description: '분류코드', colType: 'string', nullable: true, rank: 4 },
    { name: 'categoryLabel', description: '분류표시', colType: 'string', nullable: true, rank: 5 },
    { name: 'score', description: '점수 범위', colType: 'text', nullable: true, rank: 6 },
    { name: 'period', description: '기간', colType: 'text', nullable: true, rank: 7 },
    { name: 'status', description: '상태', colType: 'string', nullable: true, rank: 8 },
    { name: 'memo', description: '메모', colType: 'text', nullable: true, rank: 9 },
  ],
};

// 노출 쿼리 화면(코드 0 그리드) — 등록된 join 쿼리 'sample_orders'(주문↔고객)를 표준 grid 로 본다.
// resource_url 이 /query/sample_orders 를 가리키는 것 외엔 일반 grid 화면과 동일하다(커스텀 화면 0).
// 읽기 전용(조인 결과는 read) — 저장/추가 버튼 없음. menu_columns 별칭이 select 결과 키에 매핑된다.
const SAMPLE_ORDERS_MENU: MenuSpec = {
  name: 'sample_orders',
  label: '주문 조회(조인)',
  path: '/sample-orders',
  menuType: 'SCREEN',
  icon: 'table',
  // 내장 grid 템플릿 — resource_url 만 /query/:name 으로 바꾸면 표준 그리드가 그대로 렌더한다.
  template: 'grid',
  resourceUrl: '/query/sample_orders',
  idField: 'id',
  pageSize: 20,
  rank: 6,
  visible: true,
};

// 노출 컬럼 — 별칭(키)이 /query 응답의 결과 키에 매핑된다(title·customer_code·amount=본 테이블, customer_name=조인 표시명).
// 전부 readonly(읽기 전용 조인 뷰). 검색은 제목·고객명(text like), 정렬은 네 컬럼 모두(디스크립터 sortable).
const SAMPLE_ORDERS_COLUMNS: ColumnSpec[] = [
  { name: 'title', label: '제목', colType: 'string', gridEditor: 'readonly', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
  { name: 'customer_code', label: '고객코드', colType: 'string', gridEditor: 'readonly', gridRank: 2, gridAlign: 'left' },
  { name: 'amount', label: '금액', colType: 'number', gridEditor: 'readonly', gridRank: 3, gridAlign: 'right' },
  { name: 'customer_name', label: '고객명', colType: 'string', gridEditor: 'readonly', gridRank: 4, gridAlign: 'left', searchRank: 2, searchEditor: 'text', searchOper: 'like' },
];

/** 노출 쿼리 표본 행 — sample_customer(고객)·sample_order(주문)를 채운다(비어 있을 때만·멱등). domain_id=홈 테넌트 1. */
async function seedSampleOrders(app: INestApplicationContext): Promise<void> {
  const ds = app.get(DataSource);
  // 고객 참조 — code A/B/C 표시명. id(bigint)는 시퀀스 자동 생성이라 명시하지 않는다.
  await ds.query(
    `INSERT INTO sample_customer (domain_id, code, name)
     SELECT 1, v.code, v.name FROM (VALUES ('A', '갑상사'), ('B', '을상사'), ('C', '병상사')) AS v(code, name)
     WHERE NOT EXISTS (SELECT 1 FROM sample_customer)`,
  );
  // 주문 — 매칭(A/B/C)·무매칭 키(null) 섞어 left join 표시명 인라인/null 을 시각으로 보이게 한다.
  await ds.query(
    `INSERT INTO sample_order (domain_id, title, customer_code, amount)
     SELECT 1, v.title, v.code, v.amount FROM (VALUES
       ('주문 가', 'A', 100), ('주문 나', 'B', 250), ('주문 다', 'A', 60),
       ('주문 라', 'C', 420), ('주문 마', NULL, 15)
     ) AS v(title, code, amount)
     WHERE NOT EXISTS (SELECT 1 FROM sample_order)`,
  );
}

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

/** 한 역할에 한 화면 base 의 CRUD 4키를 멱등 부여한다 — grantPermissionToRole 이 키를 lazy 생성·링크한다(현재 테넌트 스코프). */
async function grantBaseCrud(
  accounts: ManageAuthAccountsUseCase,
  roleId: string,
  base: string,
): Promise<void> {
  for (const key of crudPermissionKeys(base)) await accounts.grantPermissionToRole(roleId, key);
}

/**
 * 그리드 셋업 고도화 시각 표본 — sample_doc 화면의 자동 생성 편집기를 특수 위젯으로 덮고 표본 행을 채운다.
 * sync 는 colType 으로 기본 편집기만 만들므로(lookup·범위·readonly 코드콤보는 메타에 직접 지정), 시드 끝에서
 * menu_columns 를 한 번 덮는다(데모 전용·멱등). 채운 행으로 readonly 코드콤보 라벨·범위 표시가 바로 보인다.
 */
async function seedGridSetupSamples(app: INestApplicationContext): Promise<void> {
  const ds = app.get(DataSource);
  const menuId = `(SELECT id FROM menus WHERE name = 'sample_doc' LIMIT 1)`;
  // lookup 소스 행(분류) — 비어 있을 때만. id(uuid)·domain_id(홈 테넌트 1)는 앱 생성 컬럼이라 명시.
  // 이름+코드 둘 다 채워 자동 채움(동명 code)·구성 가능 팝업(2칸 그리드)을 시각으로 실증한다.
  await ds.query(
    `INSERT INTO sample_category (id, domain_id, name, code)
     SELECT gen_random_uuid(), 1, v.name, v.code
     FROM (VALUES ('알파', 'A'), ('베타', 'B'), ('감마', 'C')) AS v(name, code)
     WHERE NOT EXISTS (SELECT 1 FROM sample_category)`,
  );
  // 표본 문서 1행 — 분류(lookup 값=분류 id)·점수/기간 범위 envelope·상태 코드값을 채운다(비어 있을 때만).
  await ds.query(
    `INSERT INTO sample_doc (id, domain_id, title, category, score, period, status, memo)
     SELECT gen_random_uuid(), 1, '표본 문서', (SELECT id::text FROM sample_category WHERE name = '알파' LIMIT 1),
       '{"from":"1","to":"10"}', '{"from":"2026-01-01","to":"2026-12-31"}', 'active', '표본 메모'
     WHERE NOT EXISTS (SELECT 1 FROM sample_doc)`,
  );
  // 표본 문서 행의 분류코드·분류표시를 일치값으로 채운다(빈 경우만 — picker 로 고르기 전 초기 표시).
  await ds.query(
    `UPDATE sample_doc SET code = 'A', "categoryLabel" = '알파' WHERE title = '표본 문서' AND code IS NULL`,
  );
  // 편집기 특수 지정 — 분류코드=lookup picker·점수=숫자범위·기간=날짜범위·상태=readonly 코드콤보.
  // 분류코드 lookup: 팝업에서 분류를 고르면 code(분류코드)가 들어오고(엔티티 code 엔 ref_* 없어 표시 조인 0
  // → 픽 즉시 갱신·stale 없음), 분류표시(categoryLabel)는 ref_field_map(←name)으로 같이 채워진다(코드+표시
  // 한 번에 일치). 검색칸에서도 같은 팝업으로 분류코드를 고른다(search_editor='lookup'·search_rank).
  await ds.query(
    `UPDATE menu_columns SET grid_editor = 'lookup', ref_entity = 'sample_category',
       ref_value_field = 'code', ref_display_field = 'name', ref_field_map = '{"categoryLabel":"name"}',
       search_rank = 2, search_editor = 'lookup', search_oper = 'eq'
       WHERE name = 'code' AND menu_id = ${menuId}`,
  );
  // 분류(category·id 기반)는 분류코드/분류표시와 중복이라 화면에서 숨긴다(데이터는 남되 그리드·검색 미노출).
  await ds.query(
    `UPDATE menu_columns SET grid_editor = 'hidden', search_editor = NULL, search_rank = NULL
       WHERE name = 'category' AND menu_id = ${menuId}`,
  );
  // 분류표시는 분류코드 picker 가 채우는 파생값이라 읽기 전용(직접 편집 금지).
  await ds.query(
    `UPDATE menu_columns SET grid_editor = 'readonly', search_editor = NULL, search_rank = NULL
       WHERE name = 'categoryLabel' AND menu_id = ${menuId}`,
  );
  await ds.query(`UPDATE menu_columns SET grid_editor = 'numberRangePair' WHERE name = 'score' AND menu_id = ${menuId}`);
  // 기간=그리드 편집 날짜범위 2칸(보존) + 검색칸은 듀얼먼스 DateRangePicker(search_editor='dateRange'·between=period_gte/lte).
  await ds.query(
    `UPDATE menu_columns SET grid_editor = 'dateRangePair', search_editor = 'dateRange', search_rank = 3, search_oper = 'between'
       WHERE name = 'period' AND menu_id = ${menuId}`,
  );
  await ds.query(
    `UPDATE menu_columns SET grid_editor = 'readonly', ref_type = 'CommonCode', ref_name = 'sample_status'
       WHERE name = 'status' AND menu_id = ${menuId}`,
  );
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
    // 모바일 앱 메뉴 — 그룹 + 표면별 자식 화면. 그룹 id 를 parentId 로 주입한다. 공용(홈·탐색·알림·상세·즐겨찾기)
    // 은 '*', 표면 전용(주문=sample-a·활동=sample-b)은 표면 코드. device 필터로 모바일 앱이 표면별 탭바/더보기를
    // 받고, 웹 어드민(null)은 모바일에서 전부 빠진다(표면 분리 v2·ADR 0115 死메타0).
    const appGroupId = await seedScreen(app, APP_GROUP_MENU, [], []);
    await seedScreen(app, { ...APP_HOME_MENU, parentId: appGroupId }, [], []);
    // 탐색 id 를 받아 상세를 그 자식으로 둔다 — 상세는 라우팅만 살리고 더보기 목록엔 안 뜨게(탐색 행이 연다·D10).
    const appExploreId = await seedScreen(app, { ...APP_EXPLORE_MENU, parentId: appGroupId }, [], []);
    await seedScreen(app, { ...APP_NOTIFICATIONS_MENU, parentId: appGroupId }, [], []);
    await seedScreen(app, { ...APP_ORDERS_MENU, parentId: appGroupId }, [], []);
    await seedScreen(app, { ...APP_ACTIVITY_MENU, parentId: appGroupId }, [], []);
    await seedScreen(app, { ...APP_DETAIL_MENU, parentId: appExploreId }, [], []);
    await seedScreen(app, { ...APP_FAVORITES_MENU, parentId: appGroupId }, [], []);
    await seedScreen(app, { ...APP_VISION_MENU, parentId: appGroupId }, [], []);
    // 사용자 관리 그룹 + 그 하위 세 화면(도메인/계정/역할) — 그룹 메뉴 id 를 parentId 로 자식에 주입한다("설정" 그룹 패턴).
    const userMgmtId = await seedScreen(app, USER_MGMT_GROUP_MENU, [], []);
    await seedScreen(app, { ...DOMAINS_MENU, parentId: userMgmtId }, DOMAINS_COLUMNS, DOMAINS_BUTTONS);
    await seedScreen(app, { ...ACCOUNTS_MENU, parentId: userMgmtId, rank: 2 }, ACCOUNTS_COLUMNS, ACCOUNTS_BUTTONS, ACCOUNTS_DETAILS);
    await seedScreen(app, { ...ROLES_MENU, parentId: userMgmtId, rank: 3 }, ROLES_COLUMNS, ROLES_BUTTONS);
    await seedSettingsScreens(app);
    await seedDynamicEntities(app);
    // 잡 스케줄러 — jobs 편입(/data/jobs) + 화면 메타. 중립 데모 잡 1건(아래)이 DemoHeartbeatJob 을 가리킨다.
    await seedJobs(app);
    // 파일 업로드 표본 + lookup 소스 — 실 테이블+화면을 멱등 생성(DDL 게이트+화면 동기화).
    await seedEntities(app, [SAMPLE_CATEGORY_ENTITY, SAMPLE_FILE_ENTITY]);
    // 그리드 셋업 고도화 표본 — sync 가 만든 기본 편집기를 특수 편집기(lookup·범위·readonly 코드콤보)로 덮고 표본 행을 채운다.
    await seedGridSetupSamples(app);
    // 노출 쿼리 화면 — 등록된 join 쿼리 'sample_orders'(주문↔고객)를 표준 grid 화면으로 + 표본 행.
    await seedScreen(app, SAMPLE_ORDERS_MENU, SAMPLE_ORDERS_COLUMNS, []);
    await seedSampleOrders(app);
    await cleanupRetiredScreens(app, RETIRED_MENU_PATHS);
    // 운영 화면(계정·역할 관리) 접근은 엔드포인트 권한 키로 결정된다 — 두 화면 CRUD 4키를 카탈로그에 선시드해,
    // 바로 아래 seedAuthAdmin 의 전 권한 'admin' 역할이 그 키까지 묶어 운영자(admin/dadmin)가 깡통이 아니게 한다.
    const crudProvisioner = app.get(CrudPermissionProvisionerRegistry, { strict: false });
    await crudProvisioner.provisionForBase('accounts');
    await crudProvisioner.provisionForBase('roles');
    // 데이터 화면 CRUD 권한도 seedAuthAdmin 앞에서 카탈로그에 올린다 — 아래 전 권한 'admin' 역할이 한 번의
    // fresh seed 로 이 키들까지 묶어 admin/dadmin 이 데이터 화면에서도 깡통이 아니게 한다(우회 제거 死메타 방지).
    // sample_report 는 매트릭스 표본(화면 없음·빌더 생성 안내)·sample_doc 은 실 테이블+화면(seedEntities 직행이라
    // saveEntities 자동 시드 훅을 안 타므로 명시 호출). 빌더로 엔티티를 만들면 같은 자동 시드가 라이브로 돈다(멱등).
    await crudProvisioner.provisionForEntity('sample_report');
    await crudProvisioner.provisionForEntity('sample_doc');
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
      await tenant.run(domainId, async () => {
        const user = await accounts.ensureUser({
          loginId: acc.loginId,
          name: acc.name,
          password: acc.password,
          isAdmin: acc.isAdmin,
        });
        // 도메인 운영자(isAdmin)는 우회가 없으므로(super 만 우회) 자기 도메인 운영 역할을 실제로 부여한다 —
        // grant 없는 admin 은 깡통이 되기 때문(우회 제거 死메타). 역할/권한은 도메인 스코프라 이 테넌트 안에서 생긴다.
        if (acc.isAdmin) {
          const opRole = await accounts.ensureRole('domain-operator', '도메인 운영 역할(계정·역할 관리)');
          await grantBaseCrud(accounts, opRole.id, 'accounts');
          await grantBaseCrud(accounts, opRole.id, 'roles');
          await accounts.assignRole(user.id, opRole.id);
        }
      });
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
    // 부분권한 운영자(위임 경계 시연) — is_admin 이지만 우회가 없어 보유 grant(계정·역할 두 화면 CRUD)로만 동작한다.
    // opadmin 으로 로그인하면 역할 권한 모달엔 계정·역할 두 화면만 부여 가능으로 보이고(나머지 화면 행 숨김·칸 비활성),
    // 역할 배정 모달엔 그 보유분 안에 드는 역할만 부여 가능으로 뜬다(보유분 초과 역할은 비활성). super 로그인은 전체.
    const screenOperatorRole = await accounts.ensureRole(
      'screen-operator',
      '계정·역할 두 화면만 운영하는 부분권한 역할',
    );
    await grantBaseCrud(accounts, screenOperatorRole.id, 'accounts');
    await grantBaseCrud(accounts, screenOperatorRole.id, 'roles');
    const opadmin = await accounts.ensureUser({
      loginId: 'opadmin',
      name: '부분권한 운영자',
      password: 'opadmin1234',
      isAdmin: true,
    });
    await accounts.assignRole(opadmin.id, screenOperatorRole.id);
    // 위임 경계 표적 역할 — 데이터 화면(sample_doc) CRUD 만 가진 부분 역할(누구에게도 미배정). 이 역할의 위임 가능
    // 여부가 부여자 보유분에 따라 갈린다: super·전 권한 admin/dadmin 에겐 grantable, opadmin(계정·역할만 보유)에겐
    // 비-grantable(역할 배정 모달에서 비활성). 역할 목록 grantable 표시(서버 단일 출처)의 시각 표본.
    const docEditorRole = await accounts.ensureRole('doc-editor', '문서 화면 편집 역할(위임 경계 표적)');
    await grantBaseCrud(accounts, docEditorRole.id, 'sample_doc');
    // 중립 데모 잡 1건 — DemoHeartbeatJob(@Schedulable service='demo'·method='heartbeat')을 가리킨다. 기본
    // 도메인에 is_active=false(등록 안전)로 넣는다. 잡 스케줄러 화면에서 토글→실등록·▶→실호출을 시각 확인한다.
    const dataSource = app.get(DataSource);
    await dataSource.query(
      `INSERT INTO jobs (id, domain_id, service, method, method_param, description, schedule_type, sched_value, is_active, ok_count, ng_count, created_at, updated_at)
       VALUES ($1, $2, 'demo', 'heartbeat', null, '데모 하트비트(중립 샘플)', 'FIXED_RATE', '60000', false, 0, 0, now(), now())
       ON CONFLICT (domain_id, service, method) DO NOTHING`,
      [randomUUID(), tenant.domainId()],
    );
    console.log(
      '완료 — http://localhost:4001 (admin/admin1234 · super/super1234 · dadmin/dadmin1234 · ' +
        'opadmin/opadmin1234 · viewer/viewer1234).',
    );
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
