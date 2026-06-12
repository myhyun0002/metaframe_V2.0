import {
  entityOfResourceUrl,
  menuPermissionBase,
  requiredButtonKey,
} from './menu-permission';

describe('menuPermissionBase', () => {
  it('데이터 화면(resourceUrl=/data/{entity})은 엔티티명으로 환원한다', () => {
    expect(menuPermissionBase({ resourceUrl: '/data/sample_doc', menuType: 'SCREEN', name: 'docs' })).toBe(
      'sample_doc',
    );
  });

  it('쿼리스트링이 붙어도 엔티티명만 뽑는다', () => {
    expect(
      menuPermissionBase({ resourceUrl: '/data/sample_doc?q=x', menuType: 'SCREEN', name: 'docs' }),
    ).toBe('sample_doc');
  });

  it('시스템/커스텀 SCREEN(resourceUrl 없음)은 메뉴 이름으로 환원한다', () => {
    expect(menuPermissionBase({ resourceUrl: null, menuType: 'SCREEN', name: 'accounts' })).toBe('accounts');
  });

  it('그룹(MENU)은 읽고 쓸 화면이 없으므로 null', () => {
    expect(menuPermissionBase({ resourceUrl: null, menuType: 'MENU', name: 'settings' })).toBeNull();
  });
});

describe('entityOfResourceUrl', () => {
  it('/data 경로가 아니면 null', () => {
    expect(entityOfResourceUrl('/custom/x')).toBeNull();
    expect(entityOfResourceUrl(null)).toBeNull();
  });
});

describe('requiredButtonKey', () => {
  const dataMenu = { resourceUrl: '/data/sample_doc', menuType: 'SCREEN', name: 'docs' };
  const systemMenu = { resourceUrl: null, menuType: 'SCREEN', name: 'accounts' };
  const groupMenu = { resourceUrl: null, menuType: 'MENU', name: 'settings' };

  it('명시 auth 키가 있으면 그대로 요구한다(override)', () => {
    expect(requiredButtonKey({ auth: 'custom:thing', permissionAction: 'update' }, dataMenu)).toBe(
      'custom:thing',
    );
  });

  it('데이터 화면 버튼은 {entity}:{action} 으로 환원한다(0065 키와 동일)', () => {
    expect(requiredButtonKey({ auth: null, permissionAction: 'update' }, dataMenu)).toBe(
      'sample_doc:update',
    );
    expect(requiredButtonKey({ auth: null, permissionAction: 'delete' }, dataMenu)).toBe(
      'sample_doc:delete',
    );
  });

  it('시스템 화면 버튼은 {menu.name}:{action} 으로 환원한다', () => {
    expect(requiredButtonKey({ auth: null, permissionAction: 'create' }, systemMenu)).toBe(
      'accounts:create',
    );
  });

  it('permissionAction 미지정 버튼은 권한 무관(항상 노출)', () => {
    expect(requiredButtonKey({ auth: null, permissionAction: null }, systemMenu)).toBeNull();
    expect(requiredButtonKey({ auth: null }, systemMenu)).toBeNull();
  });

  it('그룹 메뉴는 환원 베이스가 없어 항상 노출', () => {
    expect(requiredButtonKey({ auth: null, permissionAction: 'create' }, groupMenu)).toBeNull();
  });
});
