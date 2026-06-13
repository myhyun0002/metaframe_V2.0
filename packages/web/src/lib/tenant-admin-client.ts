import { apiFetch } from '@metaframe/web/lib/auth-client';
import type { MenuNode } from '@metaframe/web/lib/api';

/**
 * B2B 멀티테넌트 운영 영역의 브라우저 클라이언트 — super 콘솔·admin 관리 화면이 쓰는 쓰기/읽기 함수 모음.
 *
 * 역할: same-origin `/api/super/*`·`/api/admin/*` 프록시를 apiFetch(CSRF 자동·401 로그인 이동)로 친다.
 *       서버가 권한(@RequireSuper/@RequireAdmin)·위임 경계·테넌트 스코프를 최종 강제하므로, 화면은 받은
 *       결과만 그리고 실패(403/404/400)는 서버 안내 문구를 그대로 보인다(§7.6).
 * 운영: 응답이 실패면 서버 message 를 담아 throw 한다 — 호출 화면이 catch 해 토스트/인라인으로 안내한다.
 */

/** 테넌트(도메인) 한 건 — super 콘솔 목록·선택기. */
export interface DomainView {
  id: number;
  name: string;
  description: string | null;
}

/** 계정 한 건 — admin 목록(자격 해시는 서버가 비워 보낸다). */
export interface AccountView {
  id: string;
  loginId: string;
  name: string;
  status: string;
  isSuper: boolean;
  isAdmin: boolean;
}

/** super 전역 목록의 계정 한 건 — 소속 도메인(domainId)과 권한레벨을 함께 본다(자격 해시 비노출). */
export interface SuperAccountView {
  id: string;
  loginId: string;
  name: string;
  status: string;
  domainId: number;
  level: 'normal' | 'admin' | 'super';
}

/** 역할 한 건. */
export interface RoleView {
  id: string;
  name: string;
  description: string | null;
}

/** 권한 한 건. */
export interface PermissionView {
  id: string;
  key: string;
  name: string;
  rowScope: string | null;
  description: string | null;
}

/** apiFetch 한 번 — 실패면 서버 안내 문구를 담아 throw, 성공이면 JSON(없으면 null)을 돌려준다. */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(path, {
    ...init,
    headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...init.headers },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const message = body && typeof body.message === 'string' ? body.message : `요청 실패(HTTP ${res.status})`;
    throw new Error(message);
  }
  return body as T;
}

/**
 * 셸이 그릴 메뉴 트리(GET /menus)를 브라우저에서 직접 받는다 — 권한 모달 같은 클라이언트 컴포넌트용.
 * lib/api 의 getMenuTree 는 next/headers 기반 RSC 전용이라 클라이언트가 못 쓰므로, apiFetch 로 같은 트리를 받는다.
 * 실패는 request 가 서버 안내 문구로 throw 한다 — 호출 화면이 3상태(에러)로 안내한다(RSC 판은 셸 회복용으로 []).
 */
export function getMenuTreeClient(): Promise<MenuNode[]> {
  return request('/api/menus');
}

/**
 * 메뉴 가시성(read) 토글 — 역할명을 메뉴 authority 에 더한다(그 역할 보유자에게 메뉴가 보인다).
 * authority 가 가시성 단일 출처(§3.5)라, 권한 모달의 "조회" 체크가 이 호출이다. @admin·자기 도메인만(서버 강제).
 */
export function addMenuAuthority(menuId: string, role: string): Promise<void> {
  return request(`/api/admin/menus/${menuId}/authority`, {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
}

/** 메뉴 가시성(read) 토글 해제 — 역할명을 메뉴 authority 에서 뺀다(그 역할 보유자는 메뉴를 못 본다). */
export function removeMenuAuthority(menuId: string, role: string): Promise<void> {
  return request(`/api/admin/menus/${menuId}/authority/${encodeURIComponent(role)}`, { method: 'DELETE' });
}

// ── super 영역(플랫폼 운영자) ───────────────────────────────────────────────

export function listDomains(): Promise<DomainView[]> {
  return request('/api/super/domains');
}

export function createDomain(name: string, description?: string | null): Promise<DomainView> {
  return request('/api/super/domains', { method: 'POST', body: JSON.stringify({ name, description }) });
}

export function getActiveDomain(): Promise<{ domainId: number }> {
  return request('/api/super/active-domain');
}

export function setActiveDomain(domainId: number): Promise<{ domainId: number }> {
  return request('/api/super/active-domain', { method: 'POST', body: JSON.stringify({ domainId }) });
}

export function designateDomainAdmin(
  loginId: string,
  name: string,
  password: string,
): Promise<{ userId: string; loginId: string }> {
  return request('/api/super/domain-admin', {
    method: 'POST',
    body: JSON.stringify({ loginId, name, password }),
  });
}

/** 전 도메인 계정 목록(domainFilter 주면 그 도메인만) — super 전용. */
export function listAllAccounts(domainFilter?: number): Promise<SuperAccountView[]> {
  const q = domainFilter != null ? `?domainId=${domainFilter}` : '';
  return request(`/api/super/accounts${q}`);
}

/** 계정 권한레벨 변경 — super 전용(활성 도메인 안·자기강등 금지·서버 최종 강제). */
export function setAccountLevel(
  accountId: string,
  level: 'normal' | 'admin' | 'super',
): Promise<void> {
  return request(`/api/super/accounts/${accountId}/level`, {
    method: 'POST',
    body: JSON.stringify({ level }),
  });
}

// ── admin 영역(도메인 운영자) ───────────────────────────────────────────────

/**
 * 현재 로그인 사용자가 가진 권한 키 목록(/auth/me) — admin 화면의 위임 경계 UI 가 쓴다(자기 권한만 선택지로).
 * 서버가 위임을 최종 강제하므로 이 필터는 편의(못 줄 걸 미리 안 보임)지 보안 경계가 아니다.
 */
export async function myPermissionKeys(): Promise<string[]> {
  const me = await request<{ permissions?: unknown }>('/api/auth/me');
  return Array.isArray(me?.permissions) ? (me.permissions as string[]) : [];
}

/**
 * 현재 사용자의 위임 능력 — 보유 권한 키 + 전 권한 여부(super/admin). 매트릭스 격자가 "켤 수 있는" 칸을 가린다.
 * 전 권한(super/admin)이면 모든 권한을 줄 수 있어(0060 면제) 격자가 다 활성. 서버가 최종 강제이므로 편의일 뿐.
 */
export async function myAuthority(): Promise<{ keys: string[]; full: boolean; isSuper: boolean }> {
  const me = await request<{ permissions?: unknown; isSuper?: unknown; isAdmin?: unknown }>('/api/auth/me');
  return {
    keys: Array.isArray(me?.permissions) ? (me.permissions as string[]) : [],
    full: me?.isSuper === true || me?.isAdmin === true,
    isSuper: me?.isSuper === true,
  };
}

/** 역할의 현재 보유 권한 키 목록 — 매트릭스 격자의 초기 체크 상태. */
export function rolePermissions(roleId: string): Promise<string[]> {
  return request(`/api/admin/roles/${roleId}/permissions`);
}

export function listAccounts(): Promise<AccountView[]> {
  return request('/api/admin/accounts');
}

export function createAccount(loginId: string, name: string, password: string): Promise<AccountView> {
  return request('/api/admin/accounts', {
    method: 'POST',
    body: JSON.stringify({ loginId, name, password }),
  });
}

export function updateAccount(id: string, patch: { name?: string; status?: string }): Promise<void> {
  return request(`/api/admin/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
}

/** 계정 비밀번호 리셋 — admin/super(자기 도메인·정책 검사·서버 최종). */
export function resetAccountPassword(id: string, password: string): Promise<void> {
  return request(`/api/admin/accounts/${id}/password`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

/** 로그인 잠금 해제 — admin/super(자기 도메인). */
export function unlockAccount(id: string): Promise<void> {
  return request(`/api/admin/accounts/${id}/unlock`, { method: 'POST' });
}

export function accountRoles(id: string): Promise<RoleView[]> {
  return request(`/api/admin/accounts/${id}/roles`);
}

/** 한 역할을 담당(보유)한 계정 목록 — 역할 관리의 [담당 계정] 팝업 초기 체크 상태. */
export function accountsOfRole(roleId: string): Promise<AccountView[]> {
  return request(`/api/admin/roles/${roleId}/accounts`);
}

export function assignRole(accountId: string, roleId: string): Promise<void> {
  return request(`/api/admin/accounts/${accountId}/roles`, {
    method: 'POST',
    body: JSON.stringify({ roleId }),
  });
}

export function revokeRole(accountId: string, roleId: string): Promise<void> {
  return request(`/api/admin/accounts/${accountId}/roles/${roleId}`, { method: 'DELETE' });
}

export function listRoles(): Promise<RoleView[]> {
  return request('/api/admin/roles');
}

export function createRole(name: string, description?: string | null): Promise<RoleView> {
  return request('/api/admin/roles', { method: 'POST', body: JSON.stringify({ name, description }) });
}

export function grantPermission(roleId: string, permissionKey: string): Promise<void> {
  return request(`/api/admin/roles/${roleId}/permissions`, {
    method: 'POST',
    body: JSON.stringify({ permissionKey }),
  });
}

export function revokePermission(roleId: string, key: string): Promise<void> {
  return request(`/api/admin/roles/${roleId}/permissions/${encodeURIComponent(key)}`, { method: 'DELETE' });
}

export function listPermissions(): Promise<PermissionView[]> {
  return request('/api/admin/permissions');
}

export function createPermission(
  key: string,
  name: string,
  rowScope?: string | null,
): Promise<PermissionView> {
  return request('/api/admin/permissions', {
    method: 'POST',
    body: JSON.stringify({ key, name, rowScope }),
  });
}
