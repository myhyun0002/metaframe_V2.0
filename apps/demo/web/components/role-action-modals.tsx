'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import { Label } from '@metaframe/web/components/ui/label';
import { ActionModal } from '@metaframe/web/components/ui/action-modal';
import { AssignmentList } from '@metaframe/web/components/ui/assignment-list';
import {
  AccountView,
  accountsOfRole,
  assignRole,
  createRole,
  listAccounts,
  listRoles,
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
 *       모달·s1)·담당 계정(역할↔계정 부여) 모달을 종류별로 렌더한다. 모달 골격은 공용 ActionModal 로
 *       통일하고, 계정 배정은 공용 AssignmentList 로 그린다. 변경 후 그리드를 재조회(router.refresh)해
 *       메타 grid 가 새 상태를 보이게 한다.
 */
export function RoleActionModals() {
  const router = useRouter();
  const [req, setReq] = useState<RoleModalRequest | null>(null);

  useEffect(() => {
    setRoleModalListener(setReq);
    return () => setRoleModalListener(null);
  }, []);

  const close = () => setReq(null);
  const refreshClose = () => {
    router.refresh();
    close();
  };

  if (!req) return null;
  if (req.kind === 'create') return <CreateRoleModal onClose={close} onDone={refreshClose} />;
  if (req.kind === 'permissions') return <RolePermissionModal roleId={req.roleId} onClose={refreshClose} />;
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
    <ActionModal
      open
      onOpenChange={(o) => !o && onClose()}
      title={adm.createRole}
      description={a.createRoleDesc}
      size="md"
      footer={
        <>
          <Button type="button" variant="destructive-outline" size="sm" onClick={onClose}>
            {a.close}
          </Button>
          <Button type="submit" form="role-create-form" size="sm" loading={busy} disabled={!form.name.trim()}>
            {adm.createRole}
          </Button>
        </>
      }
    >
      <form
        id="role-create-form"
        className="space-y-3"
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
      </form>
    </ActionModal>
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
  async function toggle(accountId: string) {
    if (busy) return;
    const currentlyHeld = held.has(accountId);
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
    <ActionModal
      open
      onOpenChange={(o) => !o && onClose()}
      title={a.assignRole}
      titleNote={roleName ? `— ${roleName}` : undefined}
      description={a.roleAccountsDesc}
      status={loading ? 'loading' : error ? 'error' : 'ready'}
      statusText={{ loading: messages.b2b.loading, error: messages.b2b.error }}
      footer={
        <Button variant="destructive-outline" size="sm" onClick={onClose}>
          {a.close}
        </Button>
      }
    >
      <AssignmentList
        items={accounts.map((acc) => ({ id: acc.id, primary: acc.loginId, secondary: acc.name }))}
        checked={held}
        onToggle={toggle}
        busy={busy}
        caption={`${a.accountsTitle} (${accounts.length})`}
        emptyText={adm.empty}
        itemAriaLabel={(item) => `${item.primary} ${a.assignRole}`}
      />
    </ActionModal>
  );
}
