'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import { Label } from '@metaframe/web/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@metaframe/web/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@metaframe/web/components/ui/select';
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
  listAccounts,
  listAllAccounts,
  listDomains,
  listPermissions,
  listRoles,
  myAuthority,
  resetAccountPassword,
  revokeRole,
  setAccountLevel,
  setActiveDomain,
  unlockAccount,
  updateAccount,
} from '@metaframe/web/lib/tenant-admin-client';
import { messages } from '@/lib/messages';
import { RolePermissionModal } from './role-permission-modal';

const a = messages.b2b.account;
const sup = messages.b2b.super;

/** 계정 그리드 한 행 — admin(자기 도메인)·super(전 도메인) 목록을 한 형태로 다룬다. */
interface AccountRow {
  id: string;
  loginId: string;
  name: string;
  status: string;
  level: AccountLevel;
  domainId?: number; // super 전역 목록만 채운다(admin 은 활성 도메인 단일).
}

/** 계정 그리드의 클라이언트 정렬 기준(아이디·이름) — 가져온 행을 화면에서만 정렬한다. */
type SortKey = 'loginId' | 'name';

/**
 * 통합 계정 관리(데모 검증 화면) — 계정·역할·권한·도메인을 한 화면에서 운영한다.
 *
 * 역할: 운영자(admin·super)가 좌측 계정 그리드 카드에서 계정을 고르고, 우측 운영 카드에서 권한레벨(super 만)·
 *       활성/잠금·비밀번호·역할을 운영한다. super 는 전 도메인 계정을 보고(도메인 동반) 도메인을 전환해
 *       운영하며, 도메인 카드에서 도메인 생성·운영자 지정·전환을 한다. 아래 역할·권한 카드는 역할마다
 *       권한 모달을 열거나 권한 키를 만든다. 권한·위임·테넌트 스코프는 서버가 최종 강제하므로(@RequireAdmin/
 *       @RequireSuper) 화면은 받은 것만 그리고 실패는 서버 안내 문구를 토스트로 보인다(§7.6).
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

  // 검색·필터·정렬(클라이언트).
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | AccountLevel>('all');
  const [domainFilter, setDomainFilter] = useState<'all' | number>('all');
  const [sortKey, setSortKey] = useState<SortKey>('loginId');
  const [sortAsc, setSortAsc] = useState(true);

  // 역할 권한 모달(메뉴 트리 × CRUD) — 열린 역할(없으면 닫힘).
  const [modalRole, setModalRole] = useState<RoleView | null>(null);

  // 폼·바쁨. assignKey 는 역할 부여 Select 를 선택 후 placeholder 로 되돌리려 리마운트하는 키.
  const [acc, setAcc] = useState({ loginId: '', name: '', password: '' });
  const [roleName, setRoleName] = useState('');
  const [perm, setPerm] = useState({ key: '', name: '' });
  const [domainForm, setDomainForm] = useState({ name: '', desc: '' });
  const [adminForm, setAdminForm] = useState({ loginId: '', name: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [assignKey, setAssignKey] = useState(0);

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

  /** 정렬 헤더 클릭 — 같은 컬럼이면 방향 토글, 다른 컬럼이면 그 컬럼 오름차순. */
  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  }

  const canGrant = (key: string) => fullAuthority || myPerms.includes(key);

  // 선택 계정·운영 가능 여부(super 는 활성 도메인 계정만 운영).
  const selected = accounts.find((x) => x.id === selectedId) ?? null;
  const operable = selected != null && (!isSuper || selected.domainId === activeId);

  // 검색·레벨·도메인 필터(클라이언트) → 정렬.
  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = accounts.filter((x) => {
      if (q && !x.loginId.toLowerCase().includes(q) && !x.name.toLowerCase().includes(q)) return false;
      if (levelFilter !== 'all' && x.level !== levelFilter) return false;
      if (isSuper && domainFilter !== 'all' && x.domainId !== domainFilter) return false;
      return true;
    });
    const dir = sortAsc ? 1 : -1;
    return rows.sort((x, y) => x[sortKey].localeCompare(y[sortKey], 'ko') * dir);
  }, [accounts, search, levelFilter, domainFilter, isSuper, sortKey, sortAsc]);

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

  const domainName = (id?: number) => domains.find((d) => d.id === id)?.name ?? String(id ?? '');
  const unassignedRoles = roles.filter((r) => !selectedRoles.some((s) => s.id === r.id));

  // 정렬 가능한 컬럼 헤더 — 클릭 시 정렬, 현재 기준이면 방향 아이콘.
  const sortHeader = (key: SortKey, label: string) => (
    <button
      type="button"
      onClick={() => toggleSort(key)}
      className="inline-flex items-center gap-1 font-medium hover:text-foreground"
      aria-label={a.sortBy(label)}
    >
      {label}
      {sortKey === key ? (
        sortAsc ? (
          <ArrowUp className="h-3 w-3 text-primary" />
        ) : (
          <ArrowDown className="h-3 w-3 text-primary" />
        )
      ) : (
        <ArrowUpDown className="h-3 w-3 opacity-40" />
      )}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-auto pb-8">
      <header>
        <h1 className="text-xl font-semibold">{a.title}</h1>
        <p className="text-sm text-muted-foreground">{a.subtitle}</p>
        {isSuper && activeId != null && (
          <p className="mt-1 text-sm text-primary">{a.active(domainName(activeId))}</p>
        )}
      </header>

      {/* 계정 그리드(좌) + 운영 패널(우) */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardHeader>
            <CardTitle>{a.accountsTitle}</CardTitle>
            <CardDescription>{a.accountsDesc}</CardDescription>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Input
                className="h-9 w-56"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={a.searchPlaceholder}
              />
              <Select value={levelFilter} onValueChange={(v) => setLevelFilter(v as 'all' | AccountLevel)}>
                <SelectTrigger className="h-9 w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{a.levelAll}</SelectItem>
                  {ACCOUNT_LEVELS.map((lv) => (
                    <SelectItem key={lv} value={lv}>
                      {a.level[lv]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isSuper && (
                <Select
                  value={String(domainFilter)}
                  onValueChange={(v) => setDomainFilter(v === 'all' ? 'all' : Number(v))}
                >
                  <SelectTrigger className="h-9 w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {a.colDomain}: {a.levelAll}
                    </SelectItem>
                    {domains.map((d) => (
                      <SelectItem key={d.id} value={String(d.id)}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4">{sortHeader('loginId', a.colLoginId)}</th>
                    <th className="py-2 pr-4">{sortHeader('name', a.colName)}</th>
                    {isSuper && <th className="py-2 pr-4 font-medium">{a.colDomain}</th>}
                    <th className="py-2 pr-4 font-medium">{a.colLevel}</th>
                    <th className="py-2 font-medium">{a.colStatus}</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.length === 0 ? (
                    <tr>
                      <td colSpan={isSuper ? 5 : 4} className="py-3 text-muted-foreground">
                        {a.empty}
                      </td>
                    </tr>
                  ) : (
                    sorted.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => void selectAccount(row.id)}
                        className={`cursor-pointer border-b last:border-0 ${
                          selectedId === row.id
                            ? 'bg-primary/10 ring-1 ring-inset ring-primary/40'
                            : 'hover:bg-muted'
                        }`}
                      >
                        <td className="py-2 pr-4 font-medium">{row.loginId}</td>
                        <td className="py-2 pr-4">{row.name}</td>
                        {isSuper && (
                          <td className="py-2 pr-4 text-muted-foreground">{domainName(row.domainId)}</td>
                        )}
                        <td className="py-2 pr-4">
                          <span className="rounded-md border border-primary px-1.5 py-0.5 text-xs font-medium text-primary">
                            {a.level[row.level]}
                          </span>
                        </td>
                        <td className="py-2">
                          {row.status === 'active' ? (
                            a.statusActive
                          ) : (
                            <span className="text-muted-foreground">{a.statusDisabled}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* 계정 추가 — Label+Input 쌍 */}
            <form
              className="flex flex-wrap items-end gap-2 border-t pt-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!acc.loginId.trim() || !acc.name.trim() || !acc.password) return;
                void run(() => createAccount(acc.loginId.trim(), acc.name.trim(), acc.password)).then(() =>
                  setAcc({ loginId: '', name: '', password: '' }),
                );
              }}
            >
              <div className="grid gap-1">
                <Label htmlFor="acc-loginId">{a.colLoginId}</Label>
                <Input
                  id="acc-loginId"
                  className="h-9 w-32"
                  value={acc.loginId}
                  onChange={(e) => setAcc({ ...acc, loginId: e.target.value })}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="acc-name">{a.colName}</Label>
                <Input
                  id="acc-name"
                  className="h-9 w-32"
                  value={acc.name}
                  onChange={(e) => setAcc({ ...acc, name: e.target.value })}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="acc-pw">{sup.passwordPlaceholder}</Label>
                <Input
                  id="acc-pw"
                  className="h-9 w-40"
                  type="password"
                  value={acc.password}
                  onChange={(e) => setAcc({ ...acc, password: e.target.value })}
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={busy || !acc.loginId.trim() || !acc.name.trim() || !acc.password}
              >
                {a.addTitle}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* 운영 패널(우) */}
        <Card className="lg:self-start">
          <CardHeader>
            <CardTitle>{a.panelTitle}</CardTitle>
            <CardDescription>{a.panelDesc}</CardDescription>
          </CardHeader>
          <CardContent>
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
                  <div className="grid gap-1">
                    <Label htmlFor="op-level">{a.changeLevel}</Label>
                    <Select
                      value={selected.level}
                      disabled={busy}
                      onValueChange={(v) => void run(() => setAccountLevel(selected.id, v as AccountLevel))}
                    >
                      <SelectTrigger id="op-level" className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ACCOUNT_LEVELS.map((lv) => (
                          <SelectItem key={lv} value={lv}>
                            {a.level[lv]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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

                {/* 비밀번호 변경 — Label+Input 쌍 */}
                <form
                  className="grid gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newPassword) return;
                    void run(() => resetAccountPassword(selected.id, newPassword)).then(() =>
                      setNewPassword(''),
                    );
                  }}
                >
                  <Label htmlFor="op-pw">{a.newPasswordPlaceholder}</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="op-pw"
                      type="password"
                      className="h-9 flex-1"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <Button type="submit" size="sm" disabled={busy || !newPassword}>
                      {a.resetPassword}
                    </Button>
                  </div>
                </form>

                {/* 역할 매핑 */}
                <div className="grid gap-1">
                  <Label>{a.rolesTitle}</Label>
                  <div className="flex flex-wrap items-center gap-1">
                    {selectedRoles.map((r) => (
                      <span
                        key={r.id}
                        className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs text-primary"
                      >
                        {r.name}
                        <button
                          type="button"
                          className="text-primary/60 hover:text-destructive"
                          onClick={() =>
                            void run(() => revokeRole(selected.id, r.id)).then(() =>
                              selectAccount(selected.id),
                            )
                          }
                          aria-label={`${r.name} 회수`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <Select
                      key={assignKey}
                      disabled={busy || unassignedRoles.length === 0}
                      onValueChange={(roleId) => {
                        setAssignKey((k) => k + 1); // 선택 후 placeholder 로 되돌리려 리마운트
                        void run(() => assignRole(selected.id, roleId)).then(() =>
                          selectAccount(selected.id),
                        );
                      }}
                    >
                      <SelectTrigger className="h-7 w-36 text-xs">
                        <SelectValue placeholder={`+ ${a.assignRole}`} />
                      </SelectTrigger>
                      <SelectContent>
                        {unassignedRoles.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* 도메인 카드(super 만) — super 콘솔 흡수 */}
      {isSuper && (
        <Card>
          <CardHeader>
            <CardTitle>{a.domainsTitle}</CardTitle>
            <CardDescription>{a.domainsDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto">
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
                        {d.id === activeId && <span className="ml-2 text-xs text-primary">● 활성</span>}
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
            </div>
            <div className="flex flex-wrap gap-8 border-t pt-4">
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!domainForm.name.trim()) return;
                  void run(() =>
                    createDomain(domainForm.name.trim(), domainForm.desc.trim() || null),
                  ).then(() => setDomainForm({ name: '', desc: '' }));
                }}
              >
                <h3 className="text-xs font-medium text-muted-foreground">{sup.newDomain}</h3>
                <div className="grid gap-1">
                  <Label htmlFor="dom-name">{sup.namePlaceholder}</Label>
                  <Input
                    id="dom-name"
                    className="h-9 w-56"
                    value={domainForm.name}
                    onChange={(e) => setDomainForm({ ...domainForm, name: e.target.value })}
                  />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="dom-desc">{sup.descPlaceholder}</Label>
                  <Input
                    id="dom-desc"
                    className="h-9 w-56"
                    value={domainForm.desc}
                    onChange={(e) => setDomainForm({ ...domainForm, desc: e.target.value })}
                  />
                </div>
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
                    designateDomainAdmin(
                      adminForm.loginId.trim(),
                      adminForm.name.trim(),
                      adminForm.password,
                    ),
                  ).then(() => setAdminForm({ loginId: '', name: '', password: '' }));
                }}
              >
                <h3 className="text-xs font-medium text-muted-foreground">{sup.designateTitle}</h3>
                <p className="max-w-xs text-xs text-muted-foreground">{sup.designateHint}</p>
                <div className="grid gap-1">
                  <Label htmlFor="adm-loginId">{sup.adminLoginIdPlaceholder}</Label>
                  <Input
                    id="adm-loginId"
                    className="h-9 w-56"
                    value={adminForm.loginId}
                    onChange={(e) => setAdminForm({ ...adminForm, loginId: e.target.value })}
                  />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="adm-name">{sup.adminNamePlaceholder}</Label>
                  <Input
                    id="adm-name"
                    className="h-9 w-56"
                    value={adminForm.name}
                    onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })}
                  />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="adm-pw">{sup.passwordPlaceholder}</Label>
                  <Input
                    id="adm-pw"
                    className="h-9 w-56"
                    type="password"
                    value={adminForm.password}
                    onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    busy || !adminForm.loginId.trim() || !adminForm.name.trim() || !adminForm.password
                  }
                >
                  {sup.designate}
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 역할 + 권한 카드 2단 */}
      <section className="grid gap-4 lg:grid-cols-2">
        {/* 역할 — 목록(권한 설정 모달) + 생성 */}
        <Card>
          <CardHeader>
            <CardTitle>{messages.b2b.admin.rolesTitle}</CardTitle>
            <CardDescription>{a.rolesCardDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {roles.length === 0 ? (
              <p className="text-sm text-muted-foreground">{messages.b2b.admin.empty}</p>
            ) : (
              <ul className="divide-y rounded-md border border-border">
                {roles.map((r) => (
                  <li key={r.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span>{r.name}</span>
                    <Button variant="outline" size="sm" onClick={() => setModalRole(r)}>
                      {a.permissionsBtn}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="flex items-end gap-2 border-t pt-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!roleName.trim()) return;
                void run(() => createRole(roleName.trim())).then(() => setRoleName(''));
              }}
            >
              <div className="grid flex-1 gap-1">
                <Label htmlFor="role-name">{messages.b2b.admin.roleNamePlaceholder}</Label>
                <Input
                  id="role-name"
                  className="h-9"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                />
              </div>
              <Button type="submit" size="sm" disabled={busy || !roleName.trim()}>
                {messages.b2b.admin.createRole}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* 권한 — 생성 */}
        <Card>
          <CardHeader>
            <CardTitle>{a.permissionsTitle}</CardTitle>
            <CardDescription>{a.permissionsDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!perm.key.trim() || !perm.name.trim()) return;
                void run(() => createPermission(perm.key.trim(), perm.name.trim())).then(() =>
                  setPerm({ key: '', name: '' }),
                );
              }}
            >
              <div className="grid gap-1">
                <Label htmlFor="perm-key">{a.permKeyPlaceholder}</Label>
                <Input
                  id="perm-key"
                  className="h-9 w-52"
                  value={perm.key}
                  onChange={(e) => setPerm({ ...perm, key: e.target.value })}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="perm-name">{a.permNamePlaceholder}</Label>
                <Input
                  id="perm-name"
                  className="h-9 w-36"
                  value={perm.name}
                  onChange={(e) => setPerm({ ...perm, name: e.target.value })}
                />
              </div>
              <Button type="submit" size="sm" disabled={busy || !perm.key.trim() || !perm.name.trim()}>
                {a.createPermission}
              </Button>
            </form>
          </CardContent>
        </Card>
      </section>

      {/* 역할 권한 모달(메뉴 트리 × CRUD) */}
      {modalRole && (
        <RolePermissionModal
          role={modalRole}
          permissions={permissions}
          canGrant={canGrant}
          onClose={() => setModalRole(null)}
        />
      )}
    </div>
  );
}
