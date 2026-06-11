'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import {
  AccountView,
  PermissionView,
  RoleView,
  assignRole,
  accountRoles,
  createAccount,
  createPermission,
  createRole,
  grantPermission,
  listAccounts,
  listPermissions,
  listRoles,
  myPermissionKeys,
  revokeRole,
} from '@metaframe/web/lib/tenant-admin-client';
import { messages } from '@/lib/messages';

const m = messages.b2b;

/** 계정 + 그 역할 — 화면 표에 함께 그린다(역할은 계정마다 따로 받아 합친다). */
interface AccountRow {
  account: AccountView;
  roles: RoleView[];
}

/**
 * 도메인 관리(데모 검증 화면) — 도메인 운영자가 자기 도메인의 계정·역할·권한을 관리한다.
 *
 * 역할: GET/POST/DELETE /api/admin/* 를 소비한다. 계정 목록/생성·역할 부여·회수, 역할 목록/생성·권한
 *       부여(위임 경계 — 자기 권한 안에서만 선택지)·회수, 권한 목록/생성. 위임·테넌트 스코프는 서버가
 *       최종 강제(@RequireAdmin)하므로 화면은 못 줄 권한은 선택지에서 빼 미리 막고(편의), 실패는 서버
 *       안내 문구를 토스트로 보인다(§7.6). admin 이 아니면 403→전용 안내.
 */
export default function DomainAdminPage() {
  const [rows, setRows] = useState<AccountRow[]>([]);
  const [roles, setRoles] = useState<RoleView[]>([]);
  const [permissions, setPermissions] = useState<PermissionView[]>([]);
  const [myPerms, setMyPerms] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState(false);

  // 폼 상태.
  const [acc, setAcc] = useState({ loginId: '', name: '', password: '' });
  const [roleName, setRoleName] = useState('');
  const [perm, setPerm] = useState({ key: '', name: '' });
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(false);
    setForbidden(false);
    try {
      const [accounts, roleList, permList, mine] = await Promise.all([
        listAccounts(),
        listRoles(),
        listPermissions(),
        myPermissionKeys(),
      ]);
      const withRoles = await Promise.all(
        accounts.map(async (account) => ({ account, roles: await accountRoles(account.id) })),
      );
      setRows(withRoles);
      setRoles(roleList);
      setPermissions(permList);
      setMyPerms(mine);
    } catch (err) {
      if (err instanceof Error && err.message.includes('도메인 운영자')) setForbidden(true);
      else setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  /** 액션을 감싸 busy·토스트·재로딩을 일원화한다. */
  async function run(fn: () => Promise<unknown>, okMessage = m.admin.done) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast(okMessage);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : m.error);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-muted-foreground">{m.loading}</p>;
  if (forbidden) return <p className="text-sm text-muted-foreground">{m.admin.forbidden}</p>;
  if (error)
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">{m.error}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          {m.retry}
        </Button>
      </div>
    );

  // 위임 경계 UI — 권한 부여 선택지는 자기가 가진 권한만(서버가 최종 강제, 여기선 미리 안 보임).
  const grantablePermissions = permissions.filter((p) => myPerms.includes(p.key));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-auto">
      <header>
        <h1 className="text-xl font-semibold">{m.admin.title}</h1>
        <p className="text-sm text-muted-foreground">{m.admin.subtitle}</p>
      </header>

      {/* 계정 */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{m.admin.accountsTitle}</h2>
        <table className="w-full max-w-3xl border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-4 font-medium">아이디</th>
              <th className="py-2 pr-4 font-medium">이름</th>
              <th className="py-2 pr-4 font-medium">상태</th>
              <th className="py-2 font-medium">역할</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ account, roles: accRoles }) => (
              <tr key={account.id} className="border-b align-top last:border-0">
                <td className="py-2 pr-4">{account.loginId}</td>
                <td className="py-2 pr-4">{account.name}</td>
                <td className="py-2 pr-4">{account.status}</td>
                <td className="py-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {accRoles.map((r) => (
                      <span
                        key={r.id}
                        className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs"
                      >
                        {r.name}
                        <button
                          type="button"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => void run(() => revokeRole(account.id, r.id))}
                          aria-label={`${r.name} ${m.admin.revoke}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <select
                      className="h-7 rounded-md border border-input bg-background px-1 text-xs"
                      value=""
                      onChange={(e) => {
                        const roleId = e.target.value;
                        if (roleId) void run(() => assignRole(account.id, roleId));
                      }}
                    >
                      <option value="">+ {m.admin.assignRole}</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form
          className="flex max-w-3xl flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!acc.loginId.trim() || !acc.name.trim() || !acc.password) return;
            void run(() => createAccount(acc.loginId.trim(), acc.name.trim(), acc.password)).then(() =>
              setAcc({ loginId: '', name: '', password: '' }),
            );
          }}
        >
          <Input
            className="w-36"
            value={acc.loginId}
            onChange={(e) => setAcc({ ...acc, loginId: e.target.value })}
            placeholder={m.admin.loginIdPlaceholder}
          />
          <Input
            className="w-36"
            value={acc.name}
            onChange={(e) => setAcc({ ...acc, name: e.target.value })}
            placeholder={m.admin.namePlaceholder}
          />
          <Input
            className="w-44"
            type="password"
            value={acc.password}
            onChange={(e) => setAcc({ ...acc, password: e.target.value })}
            placeholder={m.admin.passwordPlaceholder}
          />
          <Button type="submit" disabled={busy || !acc.loginId.trim() || !acc.name.trim() || !acc.password}>
            {m.admin.createAccount}
          </Button>
        </form>
      </section>

      {/* 역할 + 권한 부여(위임 경계) */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{m.admin.rolesTitle}</h2>
        <table className="w-full max-w-3xl border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-4 font-medium">역할</th>
              <th className="py-2 font-medium">{m.admin.grantPermission}</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="py-2 pr-4">{r.name}</td>
                <td className="py-2">
                  <select
                    className="h-7 rounded-md border border-input bg-background px-1 text-xs"
                    value=""
                    onChange={(e) => {
                      const key = e.target.value;
                      if (key) void run(() => grantPermission(r.id, key));
                    }}
                  >
                    <option value="">+ {m.admin.pickPermission}</option>
                    {grantablePermissions.map((p) => (
                      <option key={p.id} value={p.key}>
                        {p.name} ({p.key})
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form
          className="flex max-w-3xl items-center gap-2"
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
            placeholder={m.admin.roleNamePlaceholder}
          />
          <Button type="submit" disabled={busy || !roleName.trim()}>
            {m.admin.createRole}
          </Button>
        </form>
      </section>

      {/* 권한 */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{m.admin.permissionsTitle}</h2>
        <table className="w-full max-w-3xl border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-4 font-medium">키</th>
              <th className="py-2 pr-4 font-medium">이름</th>
              <th className="py-2 font-medium">내 보유</th>
            </tr>
          </thead>
          <tbody>
            {permissions.map((p) => (
              <tr key={p.id} className="border-b last:border-0">
                <td className="py-2 pr-4 font-mono text-xs">{p.key}</td>
                <td className="py-2 pr-4">{p.name}</td>
                <td className="py-2">{myPerms.includes(p.key) ? '●' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <form
          className="flex max-w-3xl flex-wrap items-center gap-2"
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
            placeholder={m.admin.namePlaceholder}
          />
          <Button type="submit" disabled={busy || !perm.key.trim() || !perm.name.trim()}>
            권한 만들기
          </Button>
        </form>
      </section>
    </div>
  );
}
