import { INestApplicationContext, Logger } from '@nestjs/common';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from './application/port/in/manage-auth-accounts.use-case';

const logger = new Logger('AuthSeed');

/** 초기 관리자 시드 입력 — 생략하면 환경변수(AUTH_ADMIN_LOGIN_ID/AUTH_ADMIN_PASSWORD)로 폴백한다. */
export interface SeedAuthAdminOptions {
  loginId?: string;
  password?: string;
  name?: string;
}

/**
 * 'admin' 역할 + 전 권한 + 초기 관리자 1명을 멱등하게 시드한다 — 인증을 켠 호스트의 부트스트랩 계정.
 *
 * 멱등(수렴): 역할은 이름으로, 관리자 계정은 login_id 로 찾아 없을 때만 만든다 — **이미 있으면 비밀번호를
 * 절대 덮지 않는다**(시드 재실행이 운영 계정을 건드리지 않게). 'admin' 역할에는 현재 테넌트의 모든
 * permission 을 연결한다(재실행 시 새로 등록된 권한만 추가 연결 — admin=전 권한 운영 관례).
 * 호스트의 permission 시드(ensurePermission) 뒤에 호출하면 그 권한들까지 한 번에 붙는다.
 */
export async function seedAuthAdmin(
  app: INestApplicationContext,
  options: SeedAuthAdminOptions = {},
): Promise<void> {
  const manage = app.get<ManageAuthAccountsUseCase>(MANAGE_AUTH_ACCOUNTS_USE_CASE);

  const loginId = options.loginId ?? process.env.AUTH_ADMIN_LOGIN_ID ?? 'admin';
  const name = options.name ?? '관리자';

  const role = await manage.ensureRole('admin', '모든 권한을 가진 운영 역할');
  const granted = await manage.grantAllPermissionsToRole(role.id);

  // 계정은 없을 때만 만든다 — 그때만 비밀번호가 필요하다(기존 계정 재실행은 인자·env 없이 동작).
  let user = await manage.findUser(loginId);
  if (!user) {
    const password = options.password ?? process.env.AUTH_ADMIN_PASSWORD;
    if (!password) {
      throw new Error(
        `초기 관리자(${loginId}) 생성에 비밀번호가 필요해요. seedAuthAdmin 의 password 인자 또는 ` +
          'AUTH_ADMIN_PASSWORD 환경변수로 초기 비밀번호를 넘겨 주세요.',
      );
    }
    user = await manage.ensureUser({ loginId, name, password });
  }
  await manage.assignRole(user.id, role.id);

  logger.log(`인증 시드 완료 (역할 admin, 권한 연결 +${granted}, 관리자 ${loginId})`);
}
