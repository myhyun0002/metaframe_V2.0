'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import { Label } from '@metaframe/web/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@metaframe/web/components/ui/dialog';
import {
  AccountView,
  RoleView,
  accountsOfRole,
  assignRole,
  createRole,
  listAccounts,
  listRoles,
  myAuthority,
  revokeRole,
} from '@metaframe/web/lib/tenant-admin-client';
import { RoleModalRequest, setRoleModalListener } from '@/lib/role-actions';
import { RolePermissionModal } from '@/components/role-permission-modal';
import { messages } from '@/lib/messages';

const a = messages.b2b.account;
const adm = messages.b2b.admin;

/**
 * 역할 관리 화면의 모달 호스트 — 그리드 버튼/버튼 컬럼이 이벤트 버스로 보낸 신호를 받아 모달을 띄운다.
 *
 * 역할: layout 에 한 번 마운트되어 role-actions 의 이벤트 버스를 구독한다. 역할 생성·권한 설정(메뉴 권한
 *       모달·s1)·담당 계정(역할↔계정 부여) 모달을 종류별로 렌더한다. 위임 가능 권한 판정(canGrant)은
 *       현재 사용자 권한(myAuthority)으로 만든다 — 서버가 최종 강제이므로 편의 필터다. 변경 후 그리드를
 *       재조회(router.refresh)해 메타 grid 가 새 상태를 보이게 한다.
 */
export function RoleActionModals() {
  const router = useRouter();
  const [req, setReq] = useState<RoleModalRequest | null>(null);
  const [auth, setAuth] = useState<{ keys: string[]; full: boolean }>({ keys: [], full: false });

  useEffect(() => {
    setRoleModalListener(setReq);
    // 위임 경계 UI 용 — 현재 사용자가 줄 수 있는 권한(편의·서버 최종 강제).
    myAuthority()
      .then((m) => setAuth({ keys: m.keys, full: m.full }))
      .catch(() => setAuth({ keys: [], full: false }));
    return () => setRoleModalListener(null);
  }, []);

  const close = () => setReq(null);
  const refreshClose = () => {
    router.refresh();
    close();
  };
  const canGrant = (key: string) => auth.full || auth.keys.includes(key);

  if (!req) return null;
  if (req.kind === 'create') return <CreateRoleModal onClose={close} onDone={refreshClose} />;
  if (req.kind === 'permissions')
    return <RolePermissionModal role={req.role} canGrant={canGrant} onClose={refreshClose} />;
  return <RoleAccountsModal roleId={req.roleId} onClose={close} />;
}

/** 역할 생성 모달 — 이름·설명으로 새 역할을 만든다. */
function CreateRoleModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ name: '', description: '' });
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!form.name.trim() || busy) return;
    setBusy(true);
    try {
      await createRole(form.name.trim(), form.description.trim() || null);
      toast(a.done);
      onDone();
    } catch (err) {
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{adm.createRole}</DialogTitle>
        <DialogDescription>{a.rolesCardDesc}</DialogDescription>
        <form
          className="space-y-3 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor="role-name">{adm.roleNamePlaceholder}</Label>
            <Input id="role-name" className="h-9" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="role-desc">{a.permNamePlaceholder}</Label>
            <Input id="role-desc" className="h-9" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {a.close}
            </Button>
            <Button type="submit" size="sm" disabled={busy || !form.name.trim()}>
              {adm.createRole}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** 담당 계정 모달 — 이 역할을 가질 계정을 체크로 부여/회수한다. 열릴 때 전체 계정·역할 보유 계정을 받아 그린다. */
function RoleAccountsModal({ roleId, onClose }: { roleId: string; onClose: () => void }) {
  const [accounts, setAccounts] = useState<AccountView[]>([]);
  const [held, setHeld] = useState<Set<string>>(new Set());
  const [roleName, setRoleName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(false);
      try {
        const [all, mine, roles] = await Promise.all([listAccounts(), accountsOfRole(roleId), listRoles()]);
        if (!alive) return;
        setAccounts(all);
        setHeld(new Set(mine.map((x) => x.id)));
        setRoleName(roles.find((r) => r.id === roleId)?.name ?? '');
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [roleId]);

  /** 한 계정의 역할 보유를 토글한다 — 낙관적 반영 후 서버 부여/회수, 실패는 롤백+토스트. */
  async function toggle(accountId: string, currentlyHeld: boolean) {
    if (busy) return;
    const prev = held;
    const next = new Set(prev);
    if (currentlyHeld) next.delete(accountId);
    else next.add(accountId);
    setHeld(next);
    setBusy(true);
    try {
      if (currentlyHeld) await revokeRole(accountId, roleId);
      else await assignRole(accountId, roleId);
    } catch (err) {
      setHeld(prev);
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>
          {a.assignRole}
          {roleName && <span className="ml-1 text-muted-foreground">— {roleName}</span>}
        </DialogTitle>
        <DialogDescription>{a.rolesCardDesc}</DialogDescription>
        {loading ? (
          <p className="py-8 text-sm text-muted-foreground">{messages.b2b.loading}</p>
        ) : error ? (
          <p className="py-6 text-sm text-destructive">{messages.b2b.error}</p>
        ) : accounts.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">{adm.empty}</p>
        ) : (
          <ul className="max-h-[60vh] divide-y overflow-auto rounded-md border border-border">
            {accounts.map((acc) => {
              const on = held.has(acc.id);
              return (
                <li key={acc.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={busy}
                    onChange={() => void toggle(acc.id, on)}
                    aria-label={`${acc.loginId} ${a.assignRole}`}
                  />
                  <span className="font-medium">{acc.loginId}</span>
                  <span className="text-muted-foreground">{acc.name}</span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex justify-end pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            {a.close}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
