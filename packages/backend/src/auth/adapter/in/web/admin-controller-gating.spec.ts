import 'reflect-metadata';
import { PATH_METADATA } from '@nestjs/common/constants';
import { AdminController } from './admin.controller';
import { MenuAuthorityController } from './menu-authority.controller';
import { REQUIRE_PERMISSION_KEY, RequirePermissionMeta } from './account-flags.decorator';

/**
 * 운영 컨트롤러의 권한 게이팅 메타를 정적으로 강제한다 — 모든 라우트 핸들러에 @RequirePermission(메서드 또는
 * 클래스 레벨)이 붙어 요구 권한 키가 결정되는지 검사한다. 데코를 빠뜨린 운영 메서드는 인증만으로 열리는 구멍이라,
 * 미래에 키 없는 운영 엔드포인트가 추가되면 이 테스트가 깨져 그 구멍을 막는다(死메타 — 설정했는데 안 먹힘 방지).
 */

/** 한 컨트롤러 프로토타입에서 HTTP 라우트로 매핑된 메서드 이름들 — @Get/@Post 등이 PATH 메타를 심은 핸들러. */
function routeMethods(controller: new (...args: never[]) => unknown): string[] {
  const proto = controller.prototype as Record<string, unknown>;
  return Object.getOwnPropertyNames(proto)
    .filter((name) => name !== 'constructor')
    .filter((name) => Reflect.getMetadata(PATH_METADATA, proto[name] as object) !== undefined);
}

/** 라우트가 결정하는 권한 키 — 메서드 레벨 우선, 없으면 클래스 레벨(@RequirePermission)로 환원. */
function resolvedPermission(
  controller: new (...args: never[]) => unknown,
  method: string,
): RequirePermissionMeta | undefined {
  const proto = controller.prototype as Record<string, unknown>;
  return (
    (Reflect.getMetadata(REQUIRE_PERMISSION_KEY, proto[method] as object) as RequirePermissionMeta) ??
    (Reflect.getMetadata(REQUIRE_PERMISSION_KEY, controller) as RequirePermissionMeta)
  );
}

describe('운영 컨트롤러 권한 게이팅 — 모든 라우트에 @RequirePermission(데코 누락 0)', () => {
  // 메서드 이름 → 요구 권한 키. 새 라우트가 추가되면 여기 등록 + 데코가 함께 강제된다.
  const ADMIN_KEYS: Record<string, string> = {
    listAccounts: 'accounts:read',
    accountsGrid: 'accounts:read',
    domainOptions: 'accounts:read',
    saveAccounts: 'accounts:read',
    saveDomain: 'accounts:read',
    createAccount: 'accounts:create',
    updateAccount: 'accounts:update',
    resetPassword: 'accounts:update',
    unlockAccount: 'accounts:update',
    accountRoles: 'accounts:read',
    assignRole: 'accounts:update',
    revokeRole: 'accounts:update',
    listRoles: 'roles:read',
    rolesGrid: 'roles:read',
    accountsOfRole: 'roles:read',
    createRole: 'roles:create',
    rolePermissions: 'roles:read',
    grantPermission: 'roles:update',
    revokePermission: 'roles:update',
    listPermissions: 'roles:read',
    createPermission: 'roles:update',
  };

  it('AdminController — 21개 라우트 전부 @RequirePermission 이 붙고 키 매핑이 정확하다', () => {
    const methods = routeMethods(AdminController);
    expect(methods.sort()).toEqual(Object.keys(ADMIN_KEYS).sort());

    for (const method of methods) {
      const meta = resolvedPermission(AdminController, method);
      // 데코 누락 = 인증만으로 열리는 구멍. 빠진 메서드는 여기서 즉시 드러난다.
      expect(meta).toBeDefined();
      expect(`${meta!.base}:${meta!.action}`).toBe(ADMIN_KEYS[method]);
    }
  });

  it('MenuAuthorityController — 모든 라우트가 클래스 레벨 roles:update 로 환원된다', () => {
    const methods = routeMethods(MenuAuthorityController);
    expect(methods.length).toBeGreaterThan(0);
    for (const method of methods) {
      const meta = resolvedPermission(MenuAuthorityController, method);
      expect(meta).toBeDefined();
      expect(`${meta!.base}:${meta!.action}`).toBe('roles:update');
    }
  });
});
