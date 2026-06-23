import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MenuCache, MENU_CACHE } from '../../../domain/port/out/menu-cache';
import { TENANT_CONTEXT, TenantContext } from '../../../../shared/tenant/tenant-context';
import { TerminologyCache, TERMINOLOGY_CACHE } from '../../../domain/port/out/terminology-cache';
import { DEFAULT_DOMAIN_NAME } from '../tenant/static-tenant-context';
import {
  GET_SCREEN_META_USE_CASE,
  GetScreenMetaUseCase,
} from '../../../application/port/in/get-screen-meta.use-case';
import {
  LIST_MENUS_USE_CASE,
  ListMenusUseCase,
} from '../../../application/port/in/list-menus.use-case';
import {
  MANAGE_PLATFORM_USE_CASE,
  ManagePlatformUseCase,
} from '../../../application/port/in/manage-platform.use-case';
import {
  MANAGE_COMMON_CODES_USE_CASE,
  ManageCommonCodesUseCase,
} from '../../../application/port/in/manage-common-codes.use-case';
import { PlatformModule } from '../../platform.module';
import { buildPlatformDataSourceOptions } from './typeorm.options';

/**
 * platform 영속·캐시 통합 테스트 — 실제 Postgres('_test' DB) + 실제 Redis 대상.
 * 검증: 메뉴/컬럼 CRUD 왕복, 메뉴 트리 조립, 용어 레지스트리 라벨 해석(메모리 머지)·미등록 ⚠ 마커,
 *       Redis read-through 캐시 적중·쓰기 무효화·즉시 반영, 용어 쓰기→메타 캐시 무효화→새 라벨 반영.
 * Redis 가 떠 있어야 한다(brew services start redis). PlatformModule 부팅이 onModuleInit 으로 연결을 확인한다.
 */
describe('platform 통합 (TypeORM/Postgres + Redis)', () => {
  let app: TestingModule;
  let dataSource: DataSource;
  let listMenus: ListMenusUseCase;
  let getScreen: GetScreenMetaUseCase;
  let manage: ManagePlatformUseCase;
  let manageCodes: ManageCommonCodesUseCase;
  let cache: MenuCache;
  let termCache: TerminologyCache;
  let tenant: TenantContext;

  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        PlatformModule,
      ],
    }).compile();
    await app.init(); // Redis 캐시 어댑터들이 여기서 Redis 연결을 확인한다.
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    // synchronize(true) 가 부팅 때 보장된 기본 도메인 행을 지웠으므로, 해석된 id 그대로 복원한다.
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );
    listMenus = app.get<ListMenusUseCase>(LIST_MENUS_USE_CASE, { strict: false });
    getScreen = app.get<GetScreenMetaUseCase>(GET_SCREEN_META_USE_CASE, { strict: false });
    manage = app.get<ManagePlatformUseCase>(MANAGE_PLATFORM_USE_CASE, { strict: false });
    manageCodes = app.get<ManageCommonCodesUseCase>(MANAGE_COMMON_CODES_USE_CASE, { strict: false });
    cache = app.get<MenuCache>(MENU_CACHE, { strict: false });
    termCache = app.get<TerminologyCache>(TERMINOLOGY_CACHE, { strict: false });
  });

  afterAll(async () => {
    await app?.close(); // Redis 캐시 어댑터들이 연결을 닫는다.
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM menu_detail_buttons');
    await dataSource.query('DELETE FROM menu_detail_columns');
    await dataSource.query('DELETE FROM menu_details');
    await dataSource.query('DELETE FROM menu_buttons');
    await dataSource.query('DELETE FROM menu_columns');
    await dataSource.query('DELETE FROM menus');
    await dataSource.query('DELETE FROM terminologies');
    await dataSource.query('DELETE FROM common_code_details');
    await dataSource.query('DELETE FROM common_codes');
    // 기본 도메인 행은 남기고 테스트가 만든 둘째 도메인만 정리한다.
    await dataSource.query('DELETE FROM domains WHERE name <> $1', [DEFAULT_DOMAIN_NAME]);
    await cache.invalidate();
    await termCache.invalidate();
  });

  it('메뉴+컬럼 CRUD 왕복 — 생성하면 화면 메타로 조립돼 읽힌다', async () => {
    const menu = await manage.createMenu({
      name: 'brands',
      path: '/brands',
      menuType: 'SCREEN',
      template: 'grid',
      resourceUrl: '/recommendations/brands',
      idField: 'normalizedKey',
    });
    expect(menu.id).toBeTruthy();
    expect(menu.pageSize).toBe(20); // DB/매퍼 기본값
    expect(menu.idField).toBe('normalizedKey');

    await manage.createColumn({ menuId: menu.id, name: 'searchVolume', gridRank: 2 });
    await manage.createColumn({ menuId: menu.id, name: 'rank', gridRank: 1 });

    const screen = await getScreen.execute('/brands');
    expect(screen?.menu.template).toBe('grid');
    // gridRank 순으로 정렬돼 들어온다(순수 함수 조립).
    expect(screen?.columns.map((c) => c.name)).toEqual(['rank', 'searchVolume']);
  });

  it('용어 레지스트리 — 메뉴/컬럼/버튼 라벨이 키로 해석돼 채워진다(메모리 머지)', async () => {
    const menu = await manage.createMenu({ name: 'brands', path: '/brands', menuType: 'SCREEN', template: 'grid' });
    await manage.createColumn({ menuId: menu.id, name: 'brandName', gridRank: 1 });
    await manage.createButton({ menuId: menu.id, name: 'export', action: 'export', position: 'bottom-right' });
    await manage.setTerminology('menu', 'brands', '브랜드 랭킹');
    await manage.setTerminology('label', 'brandName', '브랜드');
    await manage.setTerminology('button', 'export', '내보내기');

    const screen = await getScreen.execute('/brands');
    expect(screen?.menu.label).toBe('브랜드 랭킹');
    expect(screen?.columns[0].label).toBe('브랜드');
    expect(screen?.buttons[0].text).toBe('내보내기');
  });

  it('명시 용어 키(term)가 있는 컬럼은 그 키로 라벨을 해석한다(없으면 label.{name} 폴백)', async () => {
    const menu = await manage.createMenu({ name: 'brands', path: '/brands', menuType: 'SCREEN', template: 'grid' });
    // 명시 키 컬럼: name(locale)과 다른 키(label.language)로 라벨을 받는다.
    await manage.createColumn({ menuId: menu.id, name: 'locale', term: 'label.language', gridRank: 1 });
    // 폴백 컬럼: term 없음 → 관례 키 label.brandName 으로 해석된다.
    await manage.createColumn({ menuId: menu.id, name: 'brandName', gridRank: 2 });
    await manage.setTerminology('label', 'language', '언어');
    await manage.setTerminology('label', 'brandName', '브랜드');

    const screen = await getScreen.execute('/brands');
    expect(screen?.columns.map((c) => [c.term, c.label])).toEqual([
      ['label.language', '언어'],
      [null, '브랜드'],
    ]);
  });

  it('명시 용어 키(term)가 있는 버튼은 그 키로 문구를 해석한다(없으면 button.{name} 폴백 — 컬럼 동형)', async () => {
    const menu = await manage.createMenu({ name: 'brands', path: '/brands', menuType: 'SCREEN', template: 'grid' });
    // 명시 키 버튼: name(save)과 다른 키(button.commit)로 문구를 받는다.
    await manage.createButton({ menuId: menu.id, name: 'save', term: 'button.commit', action: 'save', position: 'top-right' });
    // 폴백 버튼: term 없음 → 관례 키 button.export 로 해석된다.
    await manage.createButton({ menuId: menu.id, name: 'export', action: 'export', position: 'bottom-right' });
    await manage.setTerminology('button', 'commit', '반영');
    await manage.setTerminology('button', 'export', '내보내기');

    const screen = await getScreen.execute('/brands');
    expect(screen?.buttons.map((b) => [b.name, b.term, b.text])).toEqual(
      expect.arrayContaining([
        ['save', 'button.commit', '반영'],
        ['export', null, '내보내기'],
      ]),
    );
  });

  it('auth 가 걸린 버튼도 화면 메타에 그대로 실린다 — 거름은 인증 모듈(opt-in)의 응답 필터 책임, 미도입 호스트는 전체 버튼', async () => {
    const menu = await manage.createMenu({ name: 'brands', path: '/brands', menuType: 'SCREEN', template: 'grid' });
    await manage.createButton({ menuId: menu.id, name: 'secured', action: 'save', position: 'top-right', auth: 'btn:secured' });
    await manage.createButton({ menuId: menu.id, name: 'open', action: 'export', position: 'top-right' });

    const screen = await getScreen.execute('/brands');
    // auth 값이 응답에 실려야 인증 모듈(및 소비측)이 읽을 수 있다 — 조립은 권한을 모르고 거르지 않는다.
    expect(screen?.buttons.map((b) => [b.name, b.auth])).toEqual(
      expect.arrayContaining([
        ['secured', 'btn:secured'],
        ['open', null],
      ]),
    );
    expect(screen?.buttons).toHaveLength(2);
  });

  it('미등록 용어는 ⚠ 마커로 채운다(빈 라벨·침묵 금지)', async () => {
    const menu = await manage.createMenu({ name: 'orphan', path: '/orphan', menuType: 'SCREEN', template: 'grid' });
    await manage.createColumn({ menuId: menu.id, name: 'mystery', gridRank: 1 });
    // 용어를 설정하지 않았다 → 라벨 자리에 키가 ⚠ 와 함께 보인다.

    const screen = await getScreen.execute('/orphan');
    expect(screen?.menu.label).toBe('⚠menu.orphan');
    expect(screen?.columns[0].label).toBe('⚠label.mystery');
  });

  it('용어 쓰기 → 메타 캐시 무효화 → 다음 조회에 새 라벨 반영', async () => {
    const menu = await manage.createMenu({ name: 'brands', path: '/brands', menuType: 'SCREEN', template: 'grid' });
    await manage.createColumn({ menuId: menu.id, name: 'brandName', gridRank: 1 });
    await manage.setTerminology('label', 'brandName', '브랜드');

    // 첫 조회 → 라벨 '브랜드'가 메타 캐시에 baked-in.
    expect((await getScreen.execute('/brands'))?.columns[0].label).toBe('브랜드');
    expect(await cache.getScreen('/brands')).not.toBeNull();

    // 라벨 변경(용어 쓰기) → 용어+메타 캐시 무효화.
    await manage.setTerminology('label', 'brandName', '브랜드명');
    expect(await cache.getScreen('/brands')).toBeNull();

    // 다음 조회는 새 라벨로 다시 조립된다.
    expect((await getScreen.execute('/brands'))?.columns[0].label).toBe('브랜드명');
  });

  it('캐시 초기화 — DB 직접 변경(앱 밖 쓰기)이 clearCaches 후 조회에 반영된다', async () => {
    const menu = await manage.createMenu({ name: 'brands', path: '/brands', menuType: 'SCREEN', template: 'grid' });
    await manage.createColumn({ menuId: menu.id, name: 'brandName', gridRank: 1 });
    await manage.setTerminology('label', 'brandName', '브랜드');
    expect((await getScreen.execute('/brands'))?.columns[0].label).toBe('브랜드'); // 캐시 채움

    // DBeaver 류의 DB 직접 UPDATE 를 흉내 낸다 — 유스케이스를 안 거치므로 캐시는 옛값 그대로다.
    await dataSource.query(
      `UPDATE terminologies SET value = $1 WHERE category = 'label' AND name = 'brandName'`,
      ['브랜드(직접수정)'],
    );
    expect((await getScreen.execute('/brands'))?.columns[0].label).toBe('브랜드'); // 캐시 히트=옛값

    // 캐시 초기화 → 다음 조회가 Postgres 에서 다시 조립돼 새 값이 보인다.
    await manage.clearCaches();
    expect(await cache.getScreen('/brands')).toBeNull();
    expect((await getScreen.execute('/brands'))?.columns[0].label).toBe('브랜드(직접수정)');
  });

  it('컬럼 수정·삭제가 반영된다', async () => {
    const menu = await manage.createMenu({ name: 'x', path: '/x', menuType: 'SCREEN', template: 'grid' });
    const column = await manage.createColumn({ menuId: menu.id, name: 'a', gridRank: 1, rank: 2 });
    expect(column.rank).toBe(2); // 정의 순서(rank)도 생성·복원 왕복된다

    const updated = await manage.updateColumn(column.id, { gridRank: 5, rank: 7 });
    expect(updated?.gridRank).toBe(5);
    expect(updated?.rank).toBe(7);

    await manage.deleteColumn(column.id);
    const screen = await getScreen.execute('/x');
    expect(screen?.columns).toEqual([]);
  });

  it('없는 화면은 null, 없는 대상 수정은 null', async () => {
    expect(await getScreen.execute('/missing')).toBeNull();
    expect(await manage.updateMenu('00000000-0000-0000-0000-000000000000', { name: 'z' })).toBeNull();
  });

  it('메뉴 트리 — parentId 로 중첩되고 visible=false 는 빠진다(라벨은 용어로 해석)', async () => {
    const group = await manage.createMenu({ name: 'settings', path: '/settings', menuType: 'MENU', rank: 1 });
    await manage.createMenu({
      name: 'settingsMenus',
      path: '/settings/menus',
      menuType: 'SCREEN',
      parentId: group.id,
      rank: 0,
    });
    await manage.createMenu({ name: 'hidden', path: '/hidden', menuType: 'SCREEN', visible: false });
    await manage.setTerminology('menu', 'settings', '설정');
    await manage.setTerminology('menu', 'settingsMenus', '메뉴 관리');

    const tree = await listMenus.execute();
    expect(tree.map((n) => n.label)).toEqual(['설정']); // 숨김 제외, 루트 1개
    expect(tree[0].children.map((c) => c.label)).toEqual(['메뉴 관리']);
  });

  it('표면(surface) 필터 v2 — device 미지정은 전부(웹 비파괴), 지정 시 전 표면(*)+해당 표면만(null·타 표면 제외)', async () => {
    await manage.createMenu({ name: 'webOnly', path: '/web', menuType: 'SCREEN', template: 'grid' }); // category=null(기본 표면=웹)
    await manage.createMenu({ name: 'shared', path: '/shared', menuType: 'SCREEN', template: 'grid', category: '*' }); // 전 표면 공용
    await manage.createMenu({ name: 'kioskOnly', path: '/kiosk', menuType: 'SCREEN', template: 'grid', category: 'X' });
    await manage.createMenu({ name: 'pdaOnly', path: '/pda', menuType: 'SCREEN', template: 'grid', category: 'Y' });
    await manage.setTerminology('menu', 'webOnly', '웹전용');
    await manage.setTerminology('menu', 'shared', '공용');
    await manage.setTerminology('menu', 'kioskOnly', '키오스크');
    await manage.setTerminology('menu', 'pdaOnly', 'PDA');

    // 표면 미지정(웹) = 현행(전부). 캐시 경로(기본)도 그대로 동작한다(웹 파리티 회귀 0).
    const all = await listMenus.execute();
    expect(all.map((n) => n.name).sort()).toEqual(['kioskOnly', 'pdaOnly', 'shared', 'webOnly']);

    // 표면 'X' = 전 표면(shared·*) + 표면 X(kioskOnly) 만. webOnly(null·기본 표면)·pdaOnly(Y·타 표면)는 제외 → 웹 메뉴 누수 0.
    const surfaceX = await listMenus.execute(false, 'X');
    expect(surfaceX.map((n) => n.name).sort()).toEqual(['kioskOnly', 'shared']);
  });

  it('표면 필터 + 테넌트 격리 — 표면 조회도 기본 도메인 행만 본다(다른 도메인 같은 표면 안 보임)', async () => {
    await manage.createMenu({ name: 'mineX', path: '/mine-x', menuType: 'SCREEN', template: 'grid', category: 'X' });

    const otherDomainId = 9999;
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, 'other', now(), now())`,
      [otherDomainId],
    );
    // 다른 도메인의 같은 표면(X) 메뉴를 직접 주입한다(쓰기 경로 밖).
    await dataSource.query(
      `INSERT INTO menus (id, domain_id, name, path, menu_type, category, rank, id_field, page_size, visible, created_at, updated_at)
       VALUES ('33333333-3333-3333-3333-333333333333', $1, 'theirsX', '/theirs-x', 'SCREEN', 'X', 0, 'id', 20, true, now(), now())`,
      [otherDomainId],
    );

    const surfaceX = await listMenus.execute(false, 'X');
    expect(surfaceX.map((n) => n.name)).toEqual(['mineX']); // 다른 도메인 theirsX 는 안 보인다
  });

  it('버튼은 (menuId,name) 으로 구별돼 같은 action 이 여럿이어도 따로 시드된다', async () => {
    const menu = await manage.createMenu({ name: 'demo', path: '/demo', menuType: 'SCREEN', template: 'grid' });
    await manage.createButton({ menuId: menu.id, name: 'export', action: 'export', position: 'bottom-right', rank: 1 });
    await manage.createButton({ menuId: menu.id, name: 'exportPrimary', action: 'export', position: 'bottom-right', rank: 2 });
    await manage.createButton({ menuId: menu.id, name: 'exportDanger', action: 'export', position: 'bottom-right', rank: 3 });
    await manage.setTerminology('button', 'export', '내보내기');
    await manage.setTerminology('button', 'exportPrimary', '주요내보내기');
    await manage.setTerminology('button', 'exportDanger', '위험내보내기');

    const screen = await getScreen.execute('/demo');
    expect(screen?.buttons.map((b) => b.name)).toEqual(['export', 'exportPrimary', 'exportDanger']);
    expect(screen?.buttons.map((b) => b.text)).toEqual(['내보내기', '주요내보내기', '위험내보내기']);
  });

  it('쓰기 시 domain_id 가 기본 도메인으로 채워진다 (메뉴·컬럼·버튼·용어 전부)', async () => {
    const menu = await manage.createMenu({ name: 't', path: '/t', menuType: 'SCREEN', template: 'grid' });
    await manage.createColumn({ menuId: menu.id, name: 'a', gridRank: 1 });
    await manage.createButton({ menuId: menu.id, name: 'export', action: 'export', position: 'bottom-right' });
    await manage.setTerminology('menu', 't', '티');

    // 네 테이블 모두 행이 기본 도메인 id 로 태그됐는지 직접 센다(값 비교 누락 방지).
    const domainId = tenant.domainId();
    for (const table of ['menus', 'menu_columns', 'menu_buttons', 'terminologies']) {
      const [row] = await dataSource.query(
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE domain_id = $1)::int AS tagged FROM ${table}`,
        [domainId],
      );
      expect(row.total).toBeGreaterThan(0);
      expect(row.tagged).toBe(row.total);
    }
  });

  it('테넌트 격리 — 다른 도메인의 메뉴는 기본 도메인 조회에 안 보인다', async () => {
    await manage.createMenu({ name: 'mine', path: '/mine', menuType: 'SCREEN', template: 'grid' });

    // 둘째 도메인과 그 소속 메뉴를 직접 시드한다(현 어댑터는 기본 도메인 고정이라 쓰기 경로 밖에서 주입).
    // id 는 자동증가와 안 겹치게 큰 값을 명시한다(테스트 전용 — 운영은 DB 생성).
    const otherDomainId = 9999;
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, 'other', now(), now())`,
      [otherDomainId],
    );
    await dataSource.query(
      `INSERT INTO menus (id, domain_id, name, path, menu_type, rank, id_field, page_size, visible, created_at, updated_at)
       VALUES ('22222222-2222-2222-2222-222222222222', $1, 'theirs', '/theirs', 'SCREEN', 0, 'id', 20, true, now(), now())`,
      [otherDomainId],
    );

    // 숨김 포함 전체 트리(캐시 미경유)도, path 직조회도 기본 도메인 행만 본다.
    const tree = await listMenus.execute(true);
    expect(tree.map((node) => node.name)).toEqual(['mine']);
    expect(await getScreen.execute('/theirs')).toBeNull();
  });

  it('menu_details 3테이블 — 상세 섹션·자식 컬럼/버튼이 화면 메타 details[] 로 조립된다(라벨 해석 포함)', async () => {
    const menu = await manage.createMenu({
      name: 'codes',
      path: '/settings/codes',
      menuType: 'SCREEN',
      template: 'grid',
      detailLayout: 'left-right',
      splitRatio: 70,
    });
    // B2 부터 상세 쓰기 경로가 있다 — 쓰기 API 로 만들고 읽기 조립까지 한 번에 검증한다.
    const detail = await manage.createDetail({
      menuId: menu.id,
      name: 'codeValues',
      searchUrl: '/common-codes/:id',
      masterField: 'id',
    });
    await manage.createDetailColumn({
      menuDetailId: detail.id,
      name: 'codeName',
      colType: 'string',
      gridRank: 1,
    });
    await manage.createDetailButton({ menuDetailId: detail.id, name: 'save', action: 'save', position: 'top-right', style: 'primary' });
    await manage.setTerminology('label', 'codeName', '코드값');
    await manage.setTerminology('button', 'save', '저장');

    const screen = await getScreen.execute('/settings/codes');
    expect(screen?.menu.detailLayout).toBe('left-right');
    expect(screen?.menu.splitRatio).toBe(70); // split_ratio ORM↔도메인↔메타 라운드트립

    expect(screen?.details).toHaveLength(1);
    expect(screen?.details[0].detail.searchUrl).toBe('/common-codes/:id');
    expect(screen?.details[0].detail.masterField).toBe('id');
    expect(screen?.details[0].columns.map((c) => [c.name, c.label])).toEqual([['codeName', '코드값']]);
    expect(screen?.details[0].buttons.map((b) => [b.name, b.text, b.style])).toEqual([['save', '저장', 'primary']]);
  });

  it('상세 섹션 수정·삭제 — 수정이 메타에 반영되고, 섹션 삭제는 자식 컬럼·버튼을 동반 삭제한다', async () => {
    const menu = await manage.createMenu({ name: 'mdw', path: '/mdw', menuType: 'SCREEN', template: 'grid' });
    const detail = await manage.createDetail({ menuId: menu.id, name: 'child', searchUrl: '/x/:id' });
    await manage.createDetailColumn({ menuDetailId: detail.id, name: 'col1', gridRank: 1 });
    await manage.createDetailButton({ menuDetailId: detail.id, name: 'btn1', action: 'custom', position: 'top-left' });

    // 수정 — 보낸 필드만 바뀐다(부분 수정).
    const updated = await manage.updateDetail(detail.id, { saveUrl: '/x/:id/bulk' });
    expect(updated?.saveUrl).toBe('/x/:id/bulk');
    expect(updated?.searchUrl).toBe('/x/:id');

    // 삭제 — 섹션과 자식 행이 함께 사라진다(고아 행 0).
    await manage.deleteDetail(detail.id);
    const screen = await getScreen.execute('/mdw');
    expect(screen?.details).toHaveLength(0);
    const [columns] = await dataSource.query('SELECT count(*)::int AS n FROM menu_detail_columns');
    const [buttons] = await dataSource.query('SELECT count(*)::int AS n FROM menu_detail_buttons');
    expect(columns.n).toBe(0);
    expect(buttons.n).toBe(0);
  });

  it('code-combo 옵션 bake-in — CommonCode 바인딩 컬럼에 그룹 코드값이 rank 순으로 실리고, 코드 쓰기가 메타에 반영된다', async () => {
    const group = await manageCodes.createGroup({ name: 'STATUS', description: '상태' });
    await manageCodes.saveDetails(group.id, {
      created: [
        { name: '20', description: '품절', rank: 20 },
        { name: '10', description: '판매중', rank: 10 },
      ],
      updated: [],
      deleted: [],
    });
    const menu = await manage.createMenu({ name: 'demo', path: '/demo', menuType: 'SCREEN', template: 'grid' });
    await manage.createColumn({
      menuId: menu.id,
      name: 'status',
      colType: 'number',
      gridRank: 1,
      gridEditor: 'code-combo',
      refType: 'CommonCode',
      refName: 'STATUS',
    });

    // 첫 조회 — 옵션이 rank 순으로 baked-in 되고 내부 식별자(id·parentId)·domain_id 는 안 실린다.
    const screen = await getScreen.execute('/demo');
    expect(screen?.columns[0].options).toEqual([
      { name: '10', description: '판매중', rank: 10 },
      { name: '20', description: '품절', rank: 20 },
    ]);

    // 공통코드 쓰기 → 코드+메타 캐시 동반 무효화 → 다음 조회에 새 표시명이 실린다(bake-in 일관성).
    const detailId = (await dataSource.query(
      `SELECT id FROM common_code_details WHERE name = '10'`,
    ))[0].id as string;
    await manageCodes.saveDetails(group.id, {
      created: [],
      updated: [{ id: detailId, patch: { description: '판매 중' } }],
      deleted: [],
    });
    expect(await cache.getScreen('/demo')).toBeNull();
    const fresh = await getScreen.execute('/demo');
    expect(fresh?.columns[0].options?.[0]).toEqual({ name: '10', description: '판매 중', rank: 10 });
  });

  it('Redis read-through 캐시 — 조회 시 채워지고, 쓰기 시 무효화돼 즉시 반영된다', async () => {
    const menu = await manage.createMenu({ name: 'b', path: '/b', menuType: 'SCREEN', template: 'grid' });
    await manage.createColumn({ menuId: menu.id, name: 'one', gridRank: 1 });

    // 첫 조회 → 캐시에 채워진다(read-through).
    await getScreen.execute('/b');
    expect(await cache.getScreen('/b')).not.toBeNull();

    // 컬럼 추가(쓰기) → 캐시 무효화.
    await manage.createColumn({ menuId: menu.id, name: 'two', gridRank: 2 });
    expect(await cache.getScreen('/b')).toBeNull();

    // 다음 조회는 최신 메타로 다시 조립된다(컬럼 2개).
    const screen = await getScreen.execute('/b');
    expect(screen?.columns.map((c) => c.name)).toEqual(['one', 'two']);
  });
});
