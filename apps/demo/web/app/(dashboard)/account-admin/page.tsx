'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import { ACCOUNT_LEVELS, AccountLevel, levelOf } from '@metaframe/web/lib/account-level';
import {
  DomainView,
  PermissionView,
  RoleView,
  accountRoles,
  assignRole,
  createAccount,
  createDomain,
  createPermission,
  createRole,
  designateDomainAdmin,
  getActiveDomain,
  grantPermission,
  listAccounts,
  listAllAccounts,
  listDomains,
  listPermissions,
  listRoles,
  myAuthority,
  resetAccountPassword,
  revokePermission,
  revokeRole,
  rolePermissions,
  setAccountLevel,
  setActiveDomain,
  unlockAccount,
  updateAccount,
} from '@metaframe/web/lib/tenant-admin-client';
import {
  CRUD_MATRIX_ACTIONS,
  buildScreenMatrix,
  nonCrudKeys,
} from '@metaframe/web/lib/crud-matrix';
import { messages } from '@/lib/messages';

const a = messages.b2b.account;
const sup = messages.b2b.super;
const mx = messages.b2b.admin.matrix;

/** 계정 그리드 한 행 — admin(자기 도메인)·super(전 도메인) 목록을 한 형태로 다룬다. */
interface AccountRow {
  id: string;
  loginId: string;
  name: string;
  status: string;
  level: AccountLevel;
  domainId?: number; // super 전역 목록만 채운다(admin 은 활성 도메인 단일).
}

/**
 * 통합 계정 관리(데모 검증 화면) — 계정·역할·권한·도메인을 한 화면에서 운영한다.
 *
 * 역할: 운영자(admin·super)가 좌측 계정 그리드에서 계정을 고르고, 우측 패널에서 권한레벨(super 만)·활성/잠금·
 *       비밀번호·역할을 운영한다. super 는 전 도메인 계정을 보고(도메인 동반) 도메인을 전환해 운영하며, 아래
 *       도메인 구역에서 도메인 생성·운영자 지정·전환을 한다. 권한·위임·테넌트 스코프는 서버가 최종 강제하므로
 *       (@RequireAdmin/@RequireSuper) 화면은 받은 것만 그리고 실패는 서버 안내 문구를 토스트로 보인다(§7.6).
 * 운영: 마운트 시 권한·계정·역할·권한·(super)도메인을 받아 3상태로 그린다. 운영자가 아니면 403→전용 안내.
 */
export default function AccountAdminPage() {
  const [isSuper, setIsSuper] = useState(false);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [roles, setRoles] = useState<RoleView[]>([]);
  const [permissions, setPermissions] = useState<PermissionView[]>([]);
  const [myPerms, setMyPerms] = useState<string[]>([]);
  const [fullAuthority, setFullAuthority] = useState(false);
  const [domains, setDomains] = useState<DomainView[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState(false);

  // 선택 계정·그 역할(운영 패널).
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<RoleView[]>([]);
  const [newPassword, setNewPassword] = useState('');

  // 검색·필터(클라이언트).
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | AccountLevel>('all');
  const [domainFilter, setDomainFilter] = useState<'all' | number>('all');

  // 권한 매트릭스(선택 역할의 격자).
  const [matrixRoleId, setMatrixRoleId] = useState<string | null>(null);
  const [rolePerms, setRolePerms] = useState<Set<string>>(new Set());
  const [matrixBusy, setMatrixBusy] = useState(false);

  // 폼·바쁨.
  const [acc, setAcc] = useState({ loginId: '', name: '', password: '' });
  const [roleName, setRoleName] = useState('');
  const [perm, setPerm] = useState({ key: '', name: '' });
  const [domainForm, setDomainForm] = useState({ name: '', desc: '' });
  const [adminForm, setAdminForm] = useState({ loginId: '', name: '', password: '' });
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(false);
    setForbidden(false);
    try {
      const mine = await myAuthority();
      const [roleList, permList] = await Promise.all([listRoles(), listPermissions()]);
      let rows: AccountRow[];
      if (mine.isSuper) {
        const all = await listAllAccounts();
        rows = all.map((x) => ({
          id: x.id,
          loginId: x.loginId,
          name: x.name,
          status: x.status,
          level: x.level,
          domainId: x.domainId,
        }));
        const [domainList, active] = await Promise.all([listDomains(), getActiveDomain()]);
        setDomains(domainList);
        setActiveId(active.domainId);
      } else {
        const own = await listAccounts();
        rows = own.map((x) => ({
          id: x.id,
          loginId: x.loginId,
          name: x.name,
          status: x.status,
          level: levelOf(x),
        }));
      }
      setIsSuper(mine.isSuper);
      setAccounts(rows);
      setRoles(roleList);
      setPermissions(permList);
      setMyPerms(mine.keys);
      setFullAuthority(mine.full);
    } catch (err) {
      if (err instanceof Error && (err.message.includes('운영자') || err.message.includes('admin')))
        setForbidden(true);
      else setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  /** 액션을 감싸 busy·토스트·재로딩을 일원화한다. */
  async function run(fn: () => Promise<unknown>, okMessage = a.done): Promise<void> {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast(okMessage);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setBusy(false);
    }
  }

  /** 계정을 선택해 그 역할을 로드한다(자기/활성 도메인 계정만 역할이 보인다). */
  async function selectAccount(id: string) {
    setSelectedId(id);
    setNewPassword('');
    try {
      setSelectedRoles(await accountRoles(id));
    } catch {
      setSelectedRoles([]); // 타 도메인 계정 등은 역할이 안 보인다(전환 안내).
    }
  }

  /** 역할 매트릭스 — 역할 선택 시 보유 권한 격자를 로드. */
  async function selectMatrixRole(roleId: string) {
    setMatrixRoleId(roleId);
    try {
      setRolePerms(new Set(await rolePermissions(roleId)));
    } catch (err) {
      toast(err instanceof Error ? err.message : messages.b2b.error);
    }
  }

  /** 격자 체크 토글 — 낙관적 변경 후 grant/revoke, 실패면 롤백+토스트. */
  async function toggle(key: string, currentlyHas: boolean) {
    if (matrixBusy || !matrixRoleId) return;
    const prev = rolePerms;
    const next = new Set(prev);
    if (currentlyHas) next.delete(key);
    else next.add(key);
    setRolePerms(next);
    setMatrixBusy(true);
    try {
      if (currentlyHas) await revokePermission(matrixRoleId, key);
      else await grantPermission(matrixRoleId, key);
    } catch (err) {
      setRolePerms(prev);
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setMatrixBusy(false);
    }
  }

  const canGrant = (key: string) => fullAuthority || myPerms.includes(key);

  // 선택 계정·운영 가능 여부(super 는 활성 도메인 계정만 운영).
  const selected = accounts.find((x) => x.id === selectedId) ?? null;
  const operable = selected != null && (!isSuper || selected.domainId === activeId);

  // 검색·레벨·도메인 필터(클라이언트).
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((x) => {
      if (q && !x.loginId.toLowerCase().includes(q) && !x.name.toLowerCase().includes(q)) return false;
      if (levelFilter !== 'all' && x.level !== levelFilter) return false;
      if (isSuper && domainFilter !== 'all' && x.domainId !== domainFilter) return false;
      return true;
    });
  }, [accounts, search, levelFilter, domainFilter, isSuper]);

  if (loading) return <p className="text-sm text-muted-foreground">{messages.b2b.loading}</p>;
  if (forbidden) return <p className="text-sm text-muted-foreground">{a.forbidden}</p>;
  if (error)
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">{messages.b2b.error}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          {messages.b2b.retry}
        </Button>
      </div>
    );

  const grantablePermissions = permissions.filter((p) => canGrant(p.key));
  const permKeys = permissions.map((p) => p.key);
  const screenRows = buildScreenMatrix(permKeys);
  const buttonKeys = nonCrudKeys(permKeys);
  const domainName = (id?: number) => domains.find((d) => d.id === id)?.name ?? String(id ?? '');

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-auto">
      <header>
        <h1 className="text-xl font-semibold">{a.title}</h1>
        <p className="text-sm text-muted-foreground">{a.subtitle}</p>
        {isSuper && activeId != null && (
          <p className="mt-1 text-sm text-primary">{a.active(domainName(activeId))}</p>
        )}
      </header>

      {/* 계정 그리드(좌) + 운영 패널(우) */}
      <section className="flex flex-col gap-4 lg:flex-row">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-56"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={a.searchPlaceholder}
            />
            <select
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as 'all' | AccountLevel)}
            >
              <option value="all">{a.levelAll}</option>
              {ACCOUNT_LEVELS.map((lv) => (
                <option key={lv} value={lv}>
                  {a.level[lv]}
                </option>
              ))}
            </select>
            {isSuper && (
              <select
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={String(domainFilter)}
                onChange={(e) =>
                  setDomainFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
              >
                <option value="all">{a.colDomain}: {a.levelAll}</option>
                {domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium">{a.colLoginId}</th>
                <th className="py-2 pr-4 font-medium">{a.colName}</th>
                {isSuper && <th className="py-2 pr-4 font-medium">{a.colDomain}</th>}
                <th className="py-2 pr-4 font-medium">{a.colLevel}</th>
                <th className="py-2 font-medium">{a.colStatus}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isSuper ? 5 : 4} className="py-3 text-muted-foreground">
                    {a.empty}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => void selectAccount(row.id)}
                    className={`cursor-pointer border-b last:border-0 ${
                      selectedId === row.id ? 'bg-primary/10' : 'hover:bg-muted'
                    }`}
                  >
                    <td className="py-2 pr-4">{row.loginId}</td>
                    <td className="py-2 pr-4">{row.name}</td>
                    {isSuper && <td className="py-2 pr-4 text-muted-foreground">{domainName(row.domainId)}</td>}
                    <td className="py-2 pr-4">
                      <span className="rounded-md border border-primary px-1.5 py-0.5 text-xs text-primary">
                        {a.level[row.level]}
                      </span>
                    </td>
                    <td className="py-2">
                      {row.status === 'active' ? a.statusActive : a.statusDisabled}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {/* 계정 추가 */}
          <form
            className="flex flex-wrap items-center gap-2 pt-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (!acc.loginId.trim() || !acc.name.trim() || !acc.password) return;
              void run(() => createAccount(acc.loginId.trim(), acc.name.trim(), acc.password)).then(() =>
                setAcc({ loginId: '', name: '', password: '' }),
              );
            }}
          >
            <Input
              className="w-32"
              value={acc.loginId}
              onChange={(e) => setAcc({ ...acc, loginId: e.target.value })}
              placeholder={a.colLoginId}
            />
            <Input
              className="w-32"
              value={acc.name}
              onChange={(e) => setAcc({ ...acc, name: e.target.value })}
              placeholder={a.colName}
            />
            <Input
              className="w-40"
              type="password"
              value={acc.password}
              onChange={(e) => setAcc({ ...acc, password: e.target.value })}
              placeholder={sup.passwordPlaceholder}
            />
            <Button type="submit" disabled={busy || !acc.loginId.trim() || !acc.name.trim() || !acc.password}>
              {a.addTitle}
            </Button>
          </form>
        </div>

        {/* 운영 패널(우) */}
        <aside className="w-full shrink-0 space-y-3 rounded-lg border border-input p-4 lg:w-80">
          <h2 className="text-sm font-medium">{a.panelTitle}</h2>
          {!selected ? (
            <p className="text-sm text-muted-foreground">{a.pickHint}</p>
          ) : !operable ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">{selected.loginId}</p>
              <p className="text-xs text-muted-foreground">{a.otherDomainHint}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm font-medium">
                {selected.loginId} <span className="text-muted-foreground">({selected.name})</span>
              </p>

              {/* 권한레벨(super 만) */}
              {isSuper && (
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">{a.changeLevel}</label>
                  <select
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    value={selected.level}
                    disabled={busy}
                    onChange={(e) =>
                      void run(() => setAccountLevel(selected.id, e.target.value as AccountLevel))
                    }
                  >
                    {ACCOUNT_LEVELS.map((lv) => (
                      <option key={lv} value={lv}>
                        {a.level[lv]}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 활성/잠금 */}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      updateAccount(selected.id, {
                        status: selected.status === 'active' ? 'disabled' : 'active',
                      }),
                    )
                  }
                >
                  {selected.status === 'active' ? a.deactivate : a.activate}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void run(() => unlockAccount(selected.id))}
                >
                  {a.unlock}
                </Button>
              </div>

              {/* 비밀번호 변경 */}
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newPassword) return;
                  void run(() => resetAccountPassword(selected.id, newPassword)).then(() =>
                    setNewPassword(''),
                  );
                }}
              >
                <Input
                  type="password"
                  className="flex-1"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={a.newPasswordPlaceholder}
                />
                <Button type="submit" size="sm" disabled={busy || !newPassword}>
                  {a.resetPassword}
                </Button>
              </form>

              {/* 역할 매핑 */}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">{a.rolesTitle}</label>
                <div className="flex flex-wrap items-center gap-1">
                  {selectedRoles.map((r) => (
                    <span
                      key={r.id}
                      className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs"
                    >
                      {r.name}
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => void run(() => revokeRole(selected.id, r.id)).then(() => selectAccount(selected.id))}
                        aria-label={`${r.name} 회수`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <select
                    className="h-7 rounded-md border border-input bg-background px-1 text-xs"
                    value=""
                    disabled={busy}
                    onChange={(e) => {
                      const roleId = e.target.value;
                      if (roleId)
                        void run(() => assignRole(selected.id, roleId)).then(() => selectAccount(selected.id));
                    }}
                  >
                    <option value="">+ {a.assignRole}</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}
        </aside>
      </section>

      {/* 도메인 구역(super 만) — super 콘솔 흡수 */}
      {isSuper && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">{a.domainsTitle}</h2>
          <table className="w-full max-w-2xl border-collapse text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium">id</th>
                <th className="py-2 pr-4 font-medium">name</th>
                <th className="py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {domains.map((d) => (
                <tr key={d.id} className="border-b last:border-0">
                  <td className="py-2 pr-4 tabular-nums">{d.id}</td>
                  <td className="py-2 pr-4">
                    {d.name}
                    {d.id === activeId && <span className="ml-2 text-xs text-primary">●</span>}
                  </td>
                  <td className="py-2">
                    {d.id !== activeId && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await setActiveDomain(d.id);
                            window.location.reload();
                          })
                        }
                      >
                        {a.switchTo}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-6">
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!domainForm.name.trim()) return;
                void run(() => createDomain(domainForm.name.trim(), domainForm.desc.trim() || null)).then(
                  () => setDomainForm({ name: '', desc: '' }),
                );
              }}
            >
              <h3 className="text-xs font-medium text-muted-foreground">{sup.newDomain}</h3>
              <Input
                className="w-56"
                value={domainForm.name}
                onChange={(e) => setDomainForm({ ...domainForm, name: e.target.value })}
                placeholder={sup.namePlaceholder}
              />
              <Input
                className="w-56"
                value={domainForm.desc}
                onChange={(e) => setDomainForm({ ...domainForm, desc: e.target.value })}
                placeholder={sup.descPlaceholder}
              />
              <Button type="submit" size="sm" disabled={busy || !domainForm.name.trim()}>
                {sup.create}
              </Button>
            </form>
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!adminForm.loginId.trim() || !adminForm.name.trim() || !adminForm.password) return;
                void run(() =>
                  designateDomainAdmin(adminForm.loginId.trim(), adminForm.name.trim(), adminForm.password),
                ).then(() => setAdminForm({ loginId: '', name: '', password: '' }));
              }}
            >
              <h3 className="text-xs font-medium text-muted-foreground">{sup.designateTitle}</h3>
              <p className="max-w-xs text-xs text-muted-foreground">{sup.designateHint}</p>
              <Input
                className="w-56"
                value={adminForm.loginId}
                onChange={(e) => setAdminForm({ ...adminForm, loginId: e.target.value })}
                placeholder={sup.adminLoginIdPlaceholder}
              />
              <Input
                className="w-56"
                value={adminForm.name}
                onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })}
                placeholder={sup.adminNamePlaceholder}
              />
              <Input
                className="w-56"
                type="password"
                value={adminForm.password}
                onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                placeholder={sup.passwordPlaceholder}
              />
              <Button
                type="submit"
                size="sm"
                disabled={busy || !adminForm.loginId.trim() || !adminForm.name.trim() || !adminForm.password}
              >
                {sup.designate}
              </Button>
            </form>
          </div>
        </section>
      )}

      {/* 역할 + 생성 */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{messages.b2b.admin.rolesTitle}</h2>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!roleName.trim()) return;
            void run(() => createRole(roleName.trim())).then(() => setRoleName(''));
          }}
        >
          <Input
            className="w-48"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            placeholder={messages.b2b.admin.roleNamePlaceholder}
          />
          <Button type="submit" size="sm" disabled={busy || !roleName.trim()}>
            {messages.b2b.admin.createRole}
          </Button>
        </form>
      </section>

      {/* 권한 + 생성 */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{messages.b2b.admin.permissionsTitle}</h2>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!perm.key.trim() || !perm.name.trim()) return;
            void run(() => createPermission(perm.key.trim(), perm.name.trim())).then(() =>
              setPerm({ key: '', name: '' }),
            );
          }}
        >
          <Input
            className="w-48"
            value={perm.key}
            onChange={(e) => setPerm({ ...perm, key: e.target.value })}
            placeholder="권한 키(예: report:view)"
          />
          <Input
            className="w-36"
            value={perm.name}
            onChange={(e) => setPerm({ ...perm, name: e.target.value })}
            placeholder={a.colName}
          />
          <Button type="submit" size="sm" disabled={busy || !perm.key.trim() || !perm.name.trim()}>
            권한 만들기
          </Button>
        </form>
      </section>

      {/* 권한 매트릭스 — 역할 × 화면(CRUD)·버튼 */}
      <section className="space-y-3">
        <header>
          <h2 className="text-sm font-medium">{mx.title}</h2>
          <p className="text-xs text-muted-foreground">{mx.subtitle}</p>
        </header>
        <div className="flex gap-6">
          <div className="w-48 shrink-0 space-y-1">
            <h3 className="text-xs font-medium text-muted-foreground">{mx.rolesTitle}</h3>
            {roles.length === 0 ? (
              <p className="text-xs text-muted-foreground">{messages.b2b.admin.empty}</p>
            ) : (
              roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void selectMatrixRole(r.id)}
                  className={`block w-full rounded-md border px-2 py-1 text-left text-sm ${
                    matrixRoleId === r.id
                      ? 'border-primary bg-primary/10 font-medium'
                      : 'border-input hover:bg-muted'
                  }`}
                >
                  {r.name}
                </button>
              ))
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-5">
            {!matrixRoleId ? (
              <p className="text-sm text-muted-foreground">{mx.pickRoleHint}</p>
            ) : (
              <>
                <div className="space-y-2">
                  <h3 className="text-xs font-medium text-muted-foreground">{mx.screensTitle}</h3>
                  {screenRows.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{mx.noScreens}</p>
                  ) : (
                    <table className="border-collapse text-sm">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="py-1 pr-4 text-left font-medium">{mx.screenCol}</th>
                          {CRUD_MATRIX_ACTIONS.map((ac) => (
                            <th key={ac} className="w-10 py-1 text-center font-medium">
                              {mx.cols[ac]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {screenRows.map((row) => (
                          <tr key={row.entity} className="border-b last:border-0">
                            <td className="py-1 pr-4 font-mono text-xs">{row.entity}</td>
                            {CRUD_MATRIX_ACTIONS.map((ac) => {
                              const key = row.keys[ac];
                              return (
                                <td key={ac} className="py-1 text-center">
                                  {key ? (
                                    <input
                                      type="checkbox"
                                      checked={rolePerms.has(key)}
                                      disabled={matrixBusy || !canGrant(key)}
                                      onChange={() => void toggle(key, rolePerms.has(key))}
                                      aria-label={key}
                                    />
                                  ) : (
                                    <span className="text-muted-foreground">—</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-medium text-muted-foreground">{mx.buttonsTitle}</h3>
                  {buttonKeys.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{mx.noButtons}</p>
                  ) : (
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {buttonKeys.map((key) => (
                        <label key={key} className="inline-flex items-center gap-1.5 text-sm">
                          <input
                            type="checkbox"
                            checked={rolePerms.has(key)}
                            disabled={matrixBusy || !canGrant(key)}
                            onChange={() => void toggle(key, rolePerms.has(key))}
                          />
                          <span className="font-mono text-xs">{key}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
