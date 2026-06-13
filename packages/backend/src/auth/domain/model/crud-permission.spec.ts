import {
  CRUD_ACTIONS,
  crudPermissionKey,
  crudPermissionKeys,
  crudPermissionName,
  crudRequirementsFor,
  permissionNameForKey,
} from './crud-permission';

describe('crudPermissionKey/Keys — 권한 키 명명', () => {
  it('한 엔티티·한 동작은 `{entity}:{action}` 키', () => {
    expect(crudPermissionKey('orders', 'read')).toBe('orders:read');
    expect(crudPermissionKey('orders', 'delete')).toBe('orders:delete');
  });

  it('한 엔티티의 4종 키를 동작 순서대로 만든다', () => {
    expect(crudPermissionKeys('orders')).toEqual([
      'orders:read',
      'orders:create',
      'orders:update',
      'orders:delete',
    ]);
  });

  it('CRUD_ACTIONS 는 read·create·update·delete 4종', () => {
    expect([...CRUD_ACTIONS]).toEqual(['read', 'create', 'update', 'delete']);
  });

  it('표시 이름은 엔티티명 + 동작 라벨', () => {
    expect(crudPermissionName('orders', 'read')).toBe('orders 읽기');
    expect(crudPermissionName('orders', 'create')).toBe('orders 생성');
  });
});

describe('crudRequirementsFor — /data 요청 → 요구 권한 키', () => {
  it('/data 경로가 아니면 null', () => {
    expect(crudRequirementsFor('GET', '/menus/screen', null)).toBeNull();
    expect(crudRequirementsFor('GET', '/data', null)).toBeNull();
  });

  it('GET 은 목록·단건·옵션 전부 읽기', () => {
    expect(crudRequirementsFor('GET', '/data/orders', null)).toEqual({
      entity: 'orders',
      keys: ['orders:read'],
    });
    expect(crudRequirementsFor('GET', '/data/orders/42', null)?.keys).toEqual(['orders:read']);
    expect(crudRequirementsFor('GET', '/data/orders/options/status', null)?.keys).toEqual([
      'orders:read',
    ]);
  });

  it('PUT=수정·DELETE=삭제(단건)', () => {
    expect(crudRequirementsFor('PUT', '/data/orders/42', { name: 'x' })?.keys).toEqual([
      'orders:update',
    ]);
    expect(crudRequirementsFor('DELETE', '/data/orders/42', null)?.keys).toEqual(['orders:delete']);
  });

  it('POST bulk 은 본문에 담긴 op 마다 그 동작을 요구한다', () => {
    expect(crudRequirementsFor('POST', '/data/orders/bulk', { created: [{ a: 1 }] })?.keys).toEqual([
      'orders:create',
    ]);
    expect(
      crudRequirementsFor('POST', '/data/orders/bulk', {
        created: [{ a: 1 }],
        updated: [{ b: 2 }],
        deleted: ['3'],
      })?.keys,
    ).toEqual(['orders:create', 'orders:update', 'orders:delete']);
  });

  it('빈 op 목록은 그 동작을 요구하지 않는다', () => {
    expect(crudRequirementsFor('POST', '/data/orders/bulk', { created: [], updated: [] })).toBeNull();
    expect(crudRequirementsFor('POST', '/data/orders/bulk', {})).toBeNull();
  });
});

describe('permissionNameForKey — 키→표시 이름(lazy 권한 생성 단일 출처)', () => {
  it('CRUD 키는 `{base} 동작이름` 으로 환원한다', () => {
    expect(permissionNameForKey('terms:read')).toBe('terms 읽기');
    expect(permissionNameForKey('menus:delete')).toBe('menus 삭제');
  });

  it('CRUD 4종이 아닌 동작이나 콜론 없는 키는 키 문자열 그대로 둔다(범용 키)', () => {
    expect(permissionNameForKey('btn:secured')).toBe('btn:secured');
    expect(permissionNameForKey('cache:clear')).toBe('cache:clear');
    expect(permissionNameForKey('standalone')).toBe('standalone');
  });
});
