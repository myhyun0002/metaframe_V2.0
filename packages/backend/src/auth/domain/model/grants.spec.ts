import { AuthPrincipal } from '../../../shared/auth/auth-principal';
import { RowScopeContributorRegistry } from '../../../shared/auth/row-scope-registry';
import {
  buildRowScope,
  filterTreeByRoles,
  Grants,
  hasPermission,
  hasRole,
  permissionsBeyondGrants,
} from './grants';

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

describe('filterTreeByRoles — 메뉴 트리 거름', () => {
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
    const filtered = filterTreeByRoles(tree, grants({ roles: ['viewer'] }));
    expect(filtered.map((n) => n.name)).toEqual(['open']);
    expect(filtered[0].children).toEqual([]);
  });

  it('역할이 맞으면 하위까지 유지된다(입력 불변)', () => {
    const tree = [node('secret', ['ops'], [node('grandchild', null)])];
    const filtered = filterTreeByRoles(tree, grants({ roles: ['ops'] }));
    expect(filtered[0].children.map((n) => n.name)).toEqual(['grandchild']);
    expect(tree[0].children.length).toBe(1);
  });
});
