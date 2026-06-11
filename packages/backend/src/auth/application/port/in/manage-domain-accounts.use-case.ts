export const MANAGE_DOMAIN_ACCOUNTS_USE_CASE = Symbol('MANAGE_DOMAIN_ACCOUNTS_USE_CASE');

/**
 * 도메인 운영자(admin) 위임 경계 안의 계정/역할 쓰기 입력 포트 — admin 영역 HTTP(S4)가 쓰는 진입점.
 *
 * 역할: admin 은 자기 도메인의 역할/권한만 다루되, "남에게 줄 수 있는 것은 자기가 가진 것뿐"이라는 위임
 *       경계를 강제한다. 실제 멱등 쓰기·캐시 무효화는 ManageAuthAccounts 에 위임하고, 이 포트는 그 앞에
 *       경계 검사만 더한다. super 는 도메인 셋업 권한이라 위임 검사에서 면제된다.
 * 운영: 대상 역할이 현재(자기) 도메인에 없으면 404(타 도메인 비노출), 가진 권한 범위를 벗어나면 403.
 */
export interface ManageDomainAccountsUseCase {
  /** 역할에 권한 키 하나를 단다 — super 가 아니면 부여자가 그 권한을 직접 가져야 한다(없으면 403). */
  grantPermissionToRole(roleId: string, permissionKey: string): Promise<void>;
  /** 사용자에게 역할을 부여한다 — super 가 아니면 그 역할의 권한 전부가 부여자 권한 안이어야 한다(초과면 403). */
  assignRole(userId: string, roleId: string): Promise<void>;
}
