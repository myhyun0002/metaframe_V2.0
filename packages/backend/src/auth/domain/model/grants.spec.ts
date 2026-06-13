import { AuthPrincipal } from '../../../shared/auth/auth-principal';
import { RowScopeContributorRegistry } from '../../../shared/auth/row-scope-registry';
import {
  buildRowScope,
  filterTreeByAuthority,
  Grants,
  hasPermission,
  hasRole,
  permissionsBeyondGrants,
} from './grants';

/** super·admin·일반 플래그 — 단락 판정 테스트용. */
const SUPER = { isSuper: true, isAdmin: false };
const ADMIN = { isSuper: false, isAdmin: true };
const PLAIN = { isSuper: false, isAdmin: false };

const PRINCIPAL: AuthPrincipal = {
  userId: 'u-1',
  domainId: 1,
  loginId: 'tester',
  name: '테스터',
  isSuper: false,
  isAdmin: false,
};

function grants(over: Partial<Grants> = {}): Grants {
  return { roles: ['admin'], permissions: {}, ...over };
}

describe('hasRole — 메뉴/화면 허용 판정', () => {
  it('요구 역할 null·빈 배열은 무제한이다', () => {
    expect(hasRole(grants({ roles: [] }), null)).toBe(true);
    expect(hasRole(grants({ roles: [] }), [])).toBe(true);
  });

  it('교집합이 하나라도 있으면 허용, 없으면 거부한다', () => {
    expect(hasRole(grants({ roles: ['viewer', 'admin'] }), ['admin'])).toBe(true);
    expect(hasRole(grants({ roles: ['viewer'] }), ['admin'])).toBe(false);
  });

  it('특수 토큰 @super 는 super 계정만, @admin 은 admin·super 계정을 통과시킨다', () => {
    const none = grants({ roles: [] });
    expect(hasRole(none, ['@super'], SUPER)).toBe(true);
    expect(hasRole(none, ['@super'], ADMIN)).toBe(false);
    expect(hasRole(none, ['@super'], PLAIN)).toBe(false);
    expect(hasRole(none, ['@admin'], SUPER)).toBe(true);
    expect(hasRole(none, ['@admin'], ADMIN)).toBe(true);
    expect(hasRole(none, ['@admin'], PLAIN)).toBe(false);
  });

  it('super·admin 플래그는 일반 역할 항목을 역할 없이도 전부 통과한다(전 권한 단락)', () => {
    const none = grants({ roles: [] });
    expect(hasRole(none, ['ops'], SUPER)).toBe(true);
    expect(hasRole(none, ['ops'], ADMIN)).toBe(true);
    expect(hasRole(none, ['ops'], PLAIN)).toBe(false);
  });

  it('flags 미전달이면 단락 없이 역할 교집합만 본다(@토큰은 일반 역할명 취급=불일치)', () => {
    expect(hasRole(grants({ roles: [] }), ['@super'])).toBe(false);
    expect(hasRole(grants({ roles: ['ops'] }), ['ops'])).toBe(true);
  });
});

describe('hasPermission — 버튼/액션 허용 판정', () => {
  it('요구 키 null·빈 문자열은 무제한이다', () => {
    expect(hasPermission(grants(), null)).toBe(true);
    expect(hasPermission(grants(), '')).toBe(true);
  });

  it('grants 에 키가 있으면 허용(row_scope 값과 무관), 없으면 거부한다', () => {
    const g = grants({ permissions: { 'entity:manage': null, 'rows:own': 'own' } });
    expect(hasPermission(g, 'entity:manage')).toBe(true);
    expect(hasPermission(g, 'rows:own')).toBe(true);
    expect(hasPermission(g, 'cache:clear')).toBe(false);
  });

  it('super·admin 플래그는 못 가진 권한 키도 통과한다(전 권한 단락), 일반은 불변', () => {
    const g = grants({ permissions: {} });
    expect(hasPermission(g, 'cache:clear', SUPER)).toBe(true);
    expect(hasPermission(g, 'cache:clear', ADMIN)).toBe(true);
    expect(hasPermission(g, 'cache:clear', PLAIN)).toBe(false);
  });

  it('예약 토큰 @super 는 super 만, @admin 은 admin·super 만 통과한다(버튼 super 독점 가시성)', () => {
    const none = grants({ permissions: {} });
    expect(hasPermission(none, '@super', SUPER)).toBe(true);
    expect(hasPermission(none, '@super', ADMIN)).toBe(false);
    expect(hasPermission(none, '@super', PLAIN)).toBe(false);
    expect(hasPermission(none, '@admin', SUPER)).toBe(true);
    expect(hasPermission(none, '@admin', ADMIN)).toBe(true);
    expect(hasPermission(none, '@admin', PLAIN)).toBe(false);
  });
});

describe('permissionsBeyondGrants — 위임 경계(가진 것만 위임)', () => {
  it('전부 가진 권한이면 초과분이 없다(빈 배열)', () => {
    const g = grants({ permissions: { p1: null, p2: 'own' } });
    expect(permissionsBeyondGrants(g, ['p1', 'p2'])).toEqual([]);
  });

  it('못 가진 권한만 초과분으로 가려낸다', () => {
    const g = grants({ permissions: { p1: null } });
    expect(permissionsBeyondGrants(g, ['p1', 'p2', 'p3'])).toEqual(['p2', 'p3']);
  });

  it('빈 키 목록은 항상 위임 가능(초과분 없음)', () => {
    expect(permissionsBeyondGrants(grants({ permissions: {} }), [])).toEqual([]);
  });

  it('super·admin 플래그는 못 가진 권한도 초과분이 없다(전 권한 위임 면제), 일반·미전달은 불변', () => {
    const g = grants({ permissions: { p1: null } });
    expect(permissionsBeyondGrants(g, ['p1', 'p2'], SUPER)).toEqual([]);
    expect(permissionsBeyondGrants(g, ['p1', 'p2'], ADMIN)).toEqual([]);
    expect(permissionsBeyondGrants(g, ['p1', 'p2'], PLAIN)).toEqual(['p2']);
    expect(permissionsBeyondGrants(g, ['p1', 'p2'])).toEqual(['p2']);
  });
});

describe('buildRowScope — 행 수준 scope 합성', () => {
  const registry = new RowScopeContributorRegistry();

  it('row_scope 권한이 없으면 빈 scope(기존 쿼리 파리티)', () => {
    expect(buildRowScope(grants({ permissions: { 'a:b': null } }), PRINCIPAL, registry)).toEqual({});
  });

  it("내장 'own' 은 creator_id=나 조건을 만든다", () => {
    const scope = buildRowScope(grants({ permissions: { 'rows:own': 'own' } }), PRINCIPAL, registry);
    expect(scope).toEqual({ creator_id: 'u-1' });
  });

  it('등록 기여자의 값(FindOperator 포함)을 변형 없이 그대로 합성한다(L2 확장 시나리오)', () => {
    // 도메인은 typeorm 을 모른다 — 값 패스스루만 검증한다(실제 In() SQL 동작은 통합 테스트가 증명).
    const operatorLike = { kind: 'in', values: ['u-1', 'u-2'] };
    const reg = new RowScopeContributorRegistry();
    reg.register('team', () => ({ creator_id: operatorLike }));
    const scope = buildRowScope(grants({ permissions: { 'rows:team': 'team' } }), PRINCIPAL, reg);
    expect(scope.creator_id).toBe(operatorLike);
  });

  it('미등록 row_scope 키는 제한을 풀지 않고 던진다(fail-closed)', () => {
    expect(() =>
      buildRowScope(grants({ permissions: { 'rows:x': 'unknown' } }), PRINCIPAL, registry),
    ).toThrow(/unknown/);
  });

  it('같은 키 중복 등록은 거부한다', () => {
    const reg = new RowScopeContributorRegistry();
    expect(() => reg.register('own', () => ({}))).toThrow(/이미 등록/);
  });
});

describe('filterTreeByAuthority — 메뉴 트리 거름', () => {
  interface Node {
    name: string;
    authority: string[] | null;
    children: Node[];
  }
  const node = (name: string, authority: string[] | null, children: Node[] = []): Node => ({
    name,
    authority,
    children,
  });

  it('권한 밖 노드는 자식까지 통째로 제외하고, null 은 무제한이다', () => {
    const tree = [
      node('open', null, [node('child-secret', ['ops'])]),
      node('secret', ['ops'], [node('grandchild', null)]),
    ];
    const filtered = filterTreeByAuthority(tree, grants({ roles: ['viewer'] }));
    expect(filtered.map((n) => n.name)).toEqual(['open']);
    expect(filtered[0].children).toEqual([]);
  });

  it('역할이 맞으면 하위까지 유지된다(입력 불변)', () => {
    const tree = [node('secret', ['ops'], [node('grandchild', null)])];
    const filtered = filterTreeByAuthority(tree, grants({ roles: ['ops'] }));
    expect(filtered[0].children.map((n) => n.name)).toEqual(['grandchild']);
    expect(tree[0].children.length).toBe(1);
  });

  it('@super 노드는 super 만, @admin 노드는 admin·super 만 본다(일반은 둘 다 숨김)', () => {
    const tree = [node('superOnly', ['@super']), node('adminArea', ['@admin']), node('open', null)];
    const namesFor = (flags: { isSuper: boolean; isAdmin: boolean }) =>
      filterTreeByAuthority(tree, grants({ roles: [] }), flags).map((n) => n.name);
    expect(namesFor(SUPER)).toEqual(['superOnly', 'adminArea', 'open']);
    expect(namesFor(ADMIN)).toEqual(['adminArea', 'open']);
    expect(namesFor(PLAIN)).toEqual(['open']);
  });

  it('super·admin 은 일반 역할 메뉴도 역할 없이 전부 본다(전 권한 단락)', () => {
    const tree = [node('opsScreen', ['ops'])];
    expect(filterTreeByAuthority(tree, grants({ roles: [] }), SUPER).map((n) => n.name)).toEqual(['opsScreen']);
    expect(filterTreeByAuthority(tree, grants({ roles: [] }), ADMIN).map((n) => n.name)).toEqual(['opsScreen']);
    expect(filterTreeByAuthority(tree, grants({ roles: [] }), PLAIN)).toEqual([]);
  });
});
