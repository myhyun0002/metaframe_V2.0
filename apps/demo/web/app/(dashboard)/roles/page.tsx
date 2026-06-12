'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import { Label } from '@metaframe/web/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@metaframe/web/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@metaframe/web/components/ui/dialog';
import { GridChrome } from '@metaframe/web/components/data-grid/grid-chrome';
import type { GridColumn, SearchFilter } from '@metaframe/web/lib/grid/columns';
import type { GridRow } from '@metaframe/web/lib/api';
import type { RowValues } from '@metaframe/web/lib/grid/types';
import { RoleView, createRole, listRoles, myAuthority } from '@metaframe/web/lib/tenant-admin-client';
import { textColumn, textFilter, useClientGrid } from '@/lib/use-client-grid';
import { messages } from '@/lib/messages';
import { RolePermissionModal } from './role-permission-modal';

const a = messages.b2b.account;
const adm = messages.b2b.admin;

const PAGE_SIZE = 20;

/**
 * 역할 관리(데모 운영 화면) — 역할 그리드(검색·정렬·페이징)에서 역할을 고르고 [권한 설정] 으로 메뉴 권한
 * 모달(전체 메뉴 × 조회·생성·수정·삭제)을 연다. 역할 생성은 모달 폼. 권한·위임은 서버가 최종 강제한다.
 */
export default function RolesPage() {
  const [roles, setRoles] = useState<RoleView[]>([]);
  const [myPerms, setMyPerms] = useState<string[]>([]);
  const [fullAuthority, setFullAuthority] = useState(false);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const [activeRoleId, setActiveRoleId] = useState<string | null>(null);
  const [modalRole, setModalRole] = useState<RoleView | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [roleForm, setRoleForm] = useState({ name: '', description: '' });

  async function load() {
    setLoading(true);
    setError(false);
    setForbidden(false);
    try {
      const mine = await myAuthority();
      setRoles(await listRoles());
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

  const canGrant = (key: string) => fullAuthority || myPerms.includes(key);

  const rows: GridRow[] = useMemo(
    () => roles.map((r) => ({ id: r.id, name: r.name, description: r.description ?? '' })),
    [roles],
  );
  const columns: GridColumn[] = useMemo(
    () => [textColumn('name', adm.roleNamePlaceholder), textColumn('description', a.permNamePlaceholder)],
    [],
  );
  const searchFilters: SearchFilter[] = useMemo(() => [textFilter('name', adm.roleNamePlaceholder)], []);
  const grid = useClientGrid(rows, searchFilters, PAGE_SIZE);

  const activeRole = roles.find((r) => r.id === activeRoleId) ?? null;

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

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-auto pb-8">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">{a.rolesPageTitle}</h1>
          <p className="text-sm text-muted-foreground">{a.rolesPageSubtitle}</p>
        </div>
        <Button size="sm" onClick={() => { setRoleForm({ name: '', description: '' }); setCreateOpen(true); }}>
          {adm.createRole}
        </Button>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>{adm.rolesTitle}</CardTitle>
          <CardDescription>{a.rolesCardDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[26rem]">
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
              scrollKey="roles"
              onActiveRowChange={(values: RowValues | null) =>
                setActiveRoleId(values && typeof values.id === 'string' ? values.id : null)
              }
            />
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
            <span className="text-sm text-muted-foreground">
              {activeRole ? activeRole.name : a.pickHint}
            </span>
            <Button variant="outline" size="sm" disabled={!activeRole} onClick={() => activeRole && setModalRole(activeRole)}>
              {a.permissionsBtn}
            </Button>
          </div>
        </CardContent>
      </Card>

      {createOpen && (
        <Dialog open onOpenChange={(o) => !o && setCreateOpen(false)}>
          <DialogContent className="max-w-md">
            <DialogTitle>{adm.createRole}</DialogTitle>
            <DialogDescription>{a.rolesCardDesc}</DialogDescription>
            <form
              className="space-y-3 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!roleForm.name.trim()) return;
                void run(() => createRole(roleForm.name.trim(), roleForm.description.trim() || null)).then(() =>
                  setCreateOpen(false),
                );
              }}
            >
              <div className="grid gap-1">
                <Label htmlFor="role-name">{adm.roleNamePlaceholder}</Label>
                <Input id="role-name" className="h-9" value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="role-desc">{a.permNamePlaceholder}</Label>
                <Input id="role-desc" className="h-9" value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                  {a.close}
                </Button>
                <Button type="submit" size="sm" disabled={busy || !roleForm.name.trim()}>
                  {adm.createRole}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {modalRole && (
        <RolePermissionModal role={modalRole} canGrant={canGrant} onClose={() => setModalRole(null)} />
      )}
    </div>
  );
}
