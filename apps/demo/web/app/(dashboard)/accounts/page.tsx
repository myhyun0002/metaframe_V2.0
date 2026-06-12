'use client';

import { useEffect, useMemo, useState } from 'react';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@metaframe/web/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@metaframe/web/components/ui/select';
import { GridChrome } from '@metaframe/web/components/data-grid/grid-chrome';
import type { GridColumn, SearchFilter } from '@metaframe/web/lib/grid/columns';
import type { GridRow } from '@metaframe/web/lib/api';
import { ACCOUNT_LEVELS, AccountLevel, levelOf } from '@metaframe/web/lib/account-level';
import {
  DomainView,
  RoleView,
  accountRoles,
  assignRole,
  createAccount,
  createDomain,
  designateDomainAdmin,
  getActiveDomain,
  listAccounts,
  listAllAccounts,
  listDomains,
  listRoles,
  myAuthority,
  resetAccountPassword,
  revokeRole,
  setAccountLevel,
  setActiveDomain,
  unlockAccount,
  updateAccount,
} from '@metaframe/web/lib/tenant-admin-client';
import { textColumn, textFilter, useClientGrid } from '@/lib/use-client-grid';
import { messages } from '@/lib/messages';

const a = messages.b2b.account;
const sup = messages.b2b.super;

const PAGE_SIZE = 20;

/** 계정 한 건(내부 모델) — admin(자기 도메인)·super(전 도메인) 목록을 한 형태로 다룬다. */
interface Account {
  id: string;
  loginId: string;
  name: string;
  status: string;
  level: AccountLevel;
  domainId?: number;
}

/**
 * 계정 관리(데모 운영 화면) — 계정 그리드(검색·정렬·페이징·다중선택)와 하단 액션바로 일괄 운영하고,
 * 생성/수정은 모달 폼으로, 역할 부여는 수정 폼 안에서 한다. super 는 전 도메인 계정을 보고 도메인을 전환·
 * 운영(생성·운영자 지정)한다. 권한·위임·테넌트 스코프는 서버가 최종 강제하므로(@RequireAdmin/@RequireSuper)
 * 화면은 받은 것만 그리고 실패는 서버 안내 문구를 토스트로 보인다(§7.6).
 */
export default function AccountsPage() {
  const [isSuper, setIsSuper] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [roles, setRoles] = useState<RoleView[]>([]);
  const [domains, setDomains] = useState<DomainView[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // 열린 모달 — 'create'=계정 생성, 'edit'=선택 1건 수정/역할, 'password'=비번 변경, null=닫힘.
  const [modal, setModal] = useState<'create' | 'edit' | 'password' | null>(null);
  const [editRoles, setEditRoles] = useState<RoleView[]>([]);
  const [acc, setAcc] = useState({ loginId: '', name: '', password: '' });
  const [newPassword, setNewPassword] = useState('');
  const [assignKey, setAssignKey] = useState(0);
  const [domainForm, setDomainForm] = useState({ name: '', desc: '' });
  const [adminForm, setAdminForm] = useState({ loginId: '', name: '', password: '' });

  async function load() {
    setLoading(true);
    setError(false);
    setForbidden(false);
    try {
      const mine = await myAuthority();
      let rows: Account[];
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
        rows = own.map((x) => ({ id: x.id, loginId: x.loginId, name: x.name, status: x.status, level: levelOf(x) }));
      }
      setIsSuper(mine.isSuper);
      setAccounts(rows);
      setRoles(await listRoles());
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

  /** 액션을 감싸 busy·토스트·재로딩을 일원화한다(여러 건은 호출측이 Promise.all 로 묶어 넘긴다). */
  async function run(fn: () => Promise<unknown>, okMessage: string = a.done): Promise<void> {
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

  const domainName = (id?: number) => domains.find((d) => d.id === id)?.name ?? String(id ?? '');

  // 그리드 행(로컬라이즈한 표시값) — 검색·정렬은 이 값 기준(클라이언트).
  const rows: GridRow[] = useMemo(
    () =>
      accounts.map((x) => ({
        id: x.id,
        loginId: x.loginId,
        name: x.name,
        domain: isSuper ? domainName(x.domainId) : '',
        level: a.level[x.level],
        status: x.status === 'active' ? a.statusActive : a.statusDisabled,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accounts, isSuper, domains],
  );

  const columns: GridColumn[] = useMemo(() => {
    const cols: GridColumn[] = [textColumn('loginId', a.colLoginId), textColumn('name', a.colName)];
    if (isSuper) cols.push(textColumn('domain', a.colDomain));
    cols.push(textColumn('level', a.colLevel, 'center'), textColumn('status', a.colStatus, 'center'));
    return cols;
  }, [isSuper]);

  const searchFilters: SearchFilter[] = useMemo(
    () => [textFilter('loginId', a.colLoginId), textFilter('name', a.colName)],
    [],
  );

  const grid = useClientGrid(rows, searchFilters, PAGE_SIZE);

  // 선택 계정(운영 대상). super 는 활성 도메인 계정만 운영 가능(서버도 최종 강제).
  const selectedAccounts = accounts.filter((x) => selectedIds.has(x.id));
  const single = selectedAccounts.length === 1 ? selectedAccounts[0] : null;

  async function openEdit() {
    if (!single) return;
    try {
      setEditRoles(await accountRoles(single.id));
    } catch {
      setEditRoles([]);
    }
    setModal('edit');
  }

  // 선택 계정 일괄 상태 변경(활성/비활성/잠금해제) — 각 건을 서버에 반영하고 한 번만 재로딩.
  function bulk(fn: (id: string) => Promise<unknown>, okMessage: string) {
    void run(() => Promise.all(selectedAccounts.map((x) => fn(x.id))), okMessage).then(() =>
      setSelectedIds(new Set()),
    );
  }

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

  const unassignedRoles = roles.filter((r) => !editRoles.some((s) => s.id === r.id));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-auto pb-8">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">{a.title}</h1>
          <p className="text-sm text-muted-foreground">{a.subtitle}</p>
          {isSuper && activeId != null && (
            <p className="mt-1 text-sm text-primary">{a.active(domainName(activeId))}</p>
          )}
        </div>
        <Button size="sm" onClick={() => { setAcc({ loginId: '', name: '', password: '' }); setModal('create'); }}>
          {a.addTitle}
        </Button>
      </header>

      {/* 계정 그리드 — 검색·정렬·페이징·다중선택 */}
      <Card>
        <CardHeader>
          <CardTitle>{a.accountsTitle}</CardTitle>
          <CardDescription>{a.accountsDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[28rem]">
            <GridChrome
              columns={columns}
              rows={grid.page.items}
              total={grid.page.total}
              idField="id"
              searchFilters={searchFilters}
              pageSize={PAGE_SIZE}
              query={grid.query}
              setQuery={grid.patchQuery}
              isPending={false}
              fetchAllRows={grid.fetchAllRows}
              refresh={() => void load()}
              persistColumnRank={() => Promise.resolve()}
              scrollKey="accounts"
              selection={{ selectedIds, onSelectionChange: setSelectedIds }}
            />
          </div>

          {/* 하단 액션바 — 선택이 있을 때만. 일괄(활성/비활성/잠금해제) + 단건(비번·수정/역할). */}
          {selectedAccounts.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
              <span className="text-sm font-medium text-primary">{a.selectedCount(selectedAccounts.length)}</span>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => bulk((id) => updateAccount(id, { status: 'active' }), a.done)}>
                {a.activate}
              </Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => bulk((id) => updateAccount(id, { status: 'disabled' }), a.done)}>
                {a.deactivate}
              </Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => bulk((id) => unlockAccount(id), a.done)}>
                {a.unlock}
              </Button>
              <Button variant="outline" size="sm" disabled={busy || !single} onClick={() => { setNewPassword(''); setModal('password'); }}>
                {a.resetPassword}
              </Button>
              <Button variant="outline" size="sm" disabled={busy || !single} onClick={() => void openEdit()}>
                {a.editRolesBtn}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 도메인 구역(super) — 전환·생성·운영자 지정 */}
      {isSuper && (
        <Card>
          <CardHeader>
            <CardTitle>{a.domainsTitle}</CardTitle>
            <CardDescription>{a.domainsDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="divide-y rounded-md border border-border">
              {domains.map((d) => (
                <li key={d.id} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span>
                    {d.name}
                    {d.id === activeId && <span className="ml-2 text-xs text-primary">● 활성</span>}
                  </span>
                  {d.id !== activeId && (
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(async () => { await setActiveDomain(d.id); window.location.reload(); })}>
                      {a.switchTo}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-8 border-t pt-4">
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!domainForm.name.trim()) return;
                  void run(() => createDomain(domainForm.name.trim(), domainForm.desc.trim() || null)).then(() =>
                    setDomainForm({ name: '', desc: '' }),
                  );
                }}
              >
                <h3 className="text-xs font-medium text-muted-foreground">{sup.newDomain}</h3>
                <div className="grid gap-1">
                  <Label htmlFor="dom-name">{sup.namePlaceholder}</Label>
                  <Input id="dom-name" className="h-9 w-56" value={domainForm.name} onChange={(e) => setDomainForm({ ...domainForm, name: e.target.value })} />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="dom-desc">{sup.descPlaceholder}</Label>
                  <Input id="dom-desc" className="h-9 w-56" value={domainForm.desc} onChange={(e) => setDomainForm({ ...domainForm, desc: e.target.value })} />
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
                  void run(() => designateDomainAdmin(adminForm.loginId.trim(), adminForm.name.trim(), adminForm.password)).then(() =>
                    setAdminForm({ loginId: '', name: '', password: '' }),
                  );
                }}
              >
                <h3 className="text-xs font-medium text-muted-foreground">{sup.designateTitle}</h3>
                <p className="max-w-xs text-xs text-muted-foreground">{sup.designateHint}</p>
                <div className="grid gap-1">
                  <Label htmlFor="adm-loginId">{sup.adminLoginIdPlaceholder}</Label>
                  <Input id="adm-loginId" className="h-9 w-56" value={adminForm.loginId} onChange={(e) => setAdminForm({ ...adminForm, loginId: e.target.value })} />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="adm-name">{sup.adminNamePlaceholder}</Label>
                  <Input id="adm-name" className="h-9 w-56" value={adminForm.name} onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })} />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="adm-pw">{sup.passwordPlaceholder}</Label>
                  <Input id="adm-pw" type="password" className="h-9 w-56" value={adminForm.password} onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })} />
                </div>
                <Button type="submit" size="sm" disabled={busy || !adminForm.loginId.trim() || !adminForm.name.trim() || !adminForm.password}>
                  {sup.designate}
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 계정 생성 모달 */}
      {modal === 'create' && (
        <Dialog open onOpenChange={(o) => !o && setModal(null)}>
          <DialogContent className="max-w-md">
            <DialogTitle>{a.addTitle}</DialogTitle>
            <DialogDescription>{a.accountsDesc}</DialogDescription>
            <form
              className="space-y-3 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!acc.loginId.trim() || !acc.name.trim() || !acc.password) return;
                void run(() => createAccount(acc.loginId.trim(), acc.name.trim(), acc.password)).then(() => setModal(null));
              }}
            >
              <div className="grid gap-1">
                <Label htmlFor="new-loginId">{a.colLoginId}</Label>
                <Input id="new-loginId" className="h-9" value={acc.loginId} onChange={(e) => setAcc({ ...acc, loginId: e.target.value })} />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="new-name">{a.colName}</Label>
                <Input id="new-name" className="h-9" value={acc.name} onChange={(e) => setAcc({ ...acc, name: e.target.value })} />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="new-pw">{sup.passwordPlaceholder}</Label>
                <Input id="new-pw" type="password" className="h-9" value={acc.password} onChange={(e) => setAcc({ ...acc, password: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" onClick={() => setModal(null)}>
                  {a.close}
                </Button>
                <Button type="submit" size="sm" disabled={busy || !acc.loginId.trim() || !acc.name.trim() || !acc.password}>
                  {a.addTitle}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* 비밀번호 변경 모달(선택 1건) */}
      {modal === 'password' && single && (
        <Dialog open onOpenChange={(o) => !o && setModal(null)}>
          <DialogContent className="max-w-md">
            <DialogTitle>{a.resetPassword} — {single.loginId}</DialogTitle>
            <DialogDescription>{a.newPasswordPlaceholder}</DialogDescription>
            <form
              className="space-y-3 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPassword) return;
                void run(() => resetAccountPassword(single.id, newPassword)).then(() => setModal(null));
              }}
            >
              <Input type="password" className="h-9" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setModal(null)}>
                  {a.close}
                </Button>
                <Button type="submit" size="sm" disabled={busy || !newPassword}>
                  {a.resetPassword}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* 수정·역할 모달(선택 1건) — 권한레벨(super)·활성/비활성·역할 부여/회수 */}
      {modal === 'edit' && single && (
        <Dialog open onOpenChange={(o) => !o && setModal(null)}>
          <DialogContent className="max-w-md">
            <DialogTitle>{single.loginId} <span className="text-muted-foreground">({single.name})</span></DialogTitle>
            <DialogDescription>{a.panelDesc}</DialogDescription>
            <div className="space-y-4 pt-2">
              {isSuper && (
                <div className="grid gap-1">
                  <Label htmlFor="edit-level">{a.changeLevel}</Label>
                  <Select value={single.level} disabled={busy} onValueChange={(v) => void run(() => setAccountLevel(single.id, v as AccountLevel))}>
                    <SelectTrigger id="edit-level" className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_LEVELS.map((lv) => (
                        <SelectItem key={lv} value={lv}>{a.level[lv]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="grid gap-1">
                <Label>{a.rolesTitle}</Label>
                <div className="flex flex-wrap items-center gap-1">
                  {editRoles.map((r) => (
                    <span key={r.id} className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs text-primary">
                      {r.name}
                      <button
                        type="button"
                        className="text-primary/60 hover:text-destructive"
                        aria-label={`${r.name} 회수`}
                        onClick={() => void run(() => revokeRole(single.id, r.id)).then(async () => setEditRoles(await accountRoles(single.id)))}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <Select
                    key={assignKey}
                    disabled={busy || unassignedRoles.length === 0}
                    onValueChange={(roleId) => {
                      setAssignKey((k) => k + 1);
                      void run(() => assignRole(single.id, roleId)).then(async () => setEditRoles(await accountRoles(single.id)));
                    }}
                  >
                    <SelectTrigger className="h-7 w-36 text-xs">
                      <SelectValue placeholder={`+ ${a.assignRole}`} />
                    </SelectTrigger>
                    <SelectContent>
                      {unassignedRoles.map((r) => (
                        <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end">
                <Button variant="outline" size="sm" onClick={() => setModal(null)}>
                  {a.close}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
