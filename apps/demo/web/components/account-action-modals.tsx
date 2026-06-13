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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@metaframe/web/components/ui/select';
import {
  RoleView,
  accountRoles,
  assignRole,
  createAccount,
  listRoles,
  resetAccountPassword,
  revokeRole,
} from '@metaframe/web/lib/tenant-admin-client';
import {
  AccountModalRequest,
  AccountRef,
  setAccountModalListener,
} from '@/lib/account-actions';
import { messages } from '@/lib/messages';

const a = messages.b2b.account;
const sup = messages.b2b.super;

/**
 * 계정 관리 화면의 입력 모달 호스트 — 그리드 버튼(account-create/password/roles)이 이벤트 버스로 보낸
 * 열기 신호를 받아 모달을 띄운다(명령형 버튼 핸들러 ↔ React 모달의 다리).
 *
 * 역할: layout 에 한 번 마운트되어 account-actions 의 이벤트 버스를 구독한다. 생성·비밀번호·역할 모달을
 *       종류별로 렌더하고, 제출하면 admin API 로 반영한 뒤 그리드를 재조회(router.refresh)해 메타
 *       master-detail 마스터가 새 상태를 보이게 한다. 실패는 서버 안내 문구를 토스트로 보인다(§7.6).
 */
export function AccountActionModals() {
  const router = useRouter();
  const [req, setReq] = useState<AccountModalRequest | null>(null);

  useEffect(() => {
    setAccountModalListener(setReq);
    return () => setAccountModalListener(null);
  }, []);

  const close = () => setReq(null);
  const done = () => {
    router.refresh(); // 메타 master-detail 마스터(서버 그리드) 재조회 — 반영 결과를 화면에 보인다.
    close();
  };

  if (!req) return null;
  if (req.kind === 'create') return <CreateAccountModal onClose={close} onDone={done} />;
  if (req.account === null) return null;
  if (req.kind === 'password')
    return <PasswordModal account={req.account} onClose={close} onDone={done} />;
  return <RolesModal account={req.account} onClose={close} onDone={done} />;
}

/** 계정 추가 모달 — 아이디·이름·비밀번호로 새 계정을 만든다(현재 도메인). */
function CreateAccountModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ loginId: '', name: '', password: '' });
  const [busy, setBusy] = useState(false);
  const valid = form.loginId.trim() && form.name.trim() && form.password;

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    try {
      await createAccount(form.loginId.trim(), form.name.trim(), form.password);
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
        <DialogTitle>{a.addTitle}</DialogTitle>
        <DialogDescription>{a.addDesc}</DialogDescription>
        <form
          className="space-y-3 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor="new-loginId">{a.colLoginId}</Label>
            <Input id="new-loginId" className="h-9" value={form.loginId} onChange={(e) => setForm({ ...form, loginId: e.target.value })} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="new-name">{a.colName}</Label>
            <Input id="new-name" className="h-9" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="new-pw">{sup.passwordPlaceholder}</Label>
            <Input id="new-pw" type="password" className="h-9" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {a.close}
            </Button>
            <Button type="submit" size="sm" loading={busy} disabled={!valid}>
              {a.addTitle}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** 비밀번호 변경 모달 — 선택 계정의 새 비밀번호를 설정한다(정책 검사는 서버). */
function PasswordModal({ account, onClose, onDone }: { account: AccountRef; onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!password || busy) return;
    setBusy(true);
    try {
      await resetAccountPassword(account.id, password);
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
        <DialogTitle>
          {a.resetPassword} — {account.loginId}
        </DialogTitle>
        <DialogDescription>{a.passwordDesc}</DialogDescription>
        <form
          className="space-y-3 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor="reset-pw">{a.newPasswordPlaceholder}</Label>
            <Input id="reset-pw" type="password" className="h-9" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {a.close}
            </Button>
            <Button type="submit" size="sm" loading={busy} disabled={!password}>
              {a.resetPassword}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** 역할 설정 모달 — 선택 계정의 역할을 부여/회수한다. 열릴 때 보유 역할·전체 역할을 받아 그린다. */
function RolesModal({ account, onClose, onDone }: { account: AccountRef; onClose: () => void; onDone: () => void }) {
  const [roles, setRoles] = useState<RoleView[]>([]);
  const [held, setHeld] = useState<RoleView[]>([]);
  const [busy, setBusy] = useState(false);
  const [assignKey, setAssignKey] = useState(0);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [all, mine] = await Promise.all([listRoles(), accountRoles(account.id)]);
        if (!alive) return;
        setRoles(all);
        setHeld(mine);
      } catch {
        if (alive) toast(messages.b2b.error);
      }
    })();
    return () => {
      alive = false;
    };
  }, [account.id]);

  async function run(work: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      setHeld(await accountRoles(account.id));
      setChanged(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setBusy(false);
    }
  }

  const unassigned = roles.filter((r) => !held.some((h) => h.id === r.id));

  return (
    <Dialog open onOpenChange={(o) => !o && (changed ? onDone() : onClose())}>
      <DialogContent className="max-w-md">
        <DialogTitle>
          {a.rolesTitle} — {account.loginId}
        </DialogTitle>
        <DialogDescription>{a.panelDesc}</DialogDescription>
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center gap-1">
            {held.map((r) => (
              <span key={r.id} className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs text-primary">
                {r.name}
                <button
                  type="button"
                  className="text-primary/60 hover:text-destructive"
                  aria-label={`${r.name} 회수`}
                  onClick={() => void run(() => revokeRole(account.id, r.id))}
                >
                  ×
                </button>
              </span>
            ))}
            <Select
              key={assignKey}
              disabled={busy || unassigned.length === 0}
              onValueChange={(roleId) => {
                setAssignKey((k) => k + 1);
                void run(() => assignRole(account.id, roleId));
              }}
            >
              <SelectTrigger className="h-7 w-36 text-xs">
                <SelectValue placeholder={`+ ${a.assignRole}`} />
              </SelectTrigger>
              <SelectContent>
                {unassigned.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => (changed ? onDone() : onClose())}>
              {a.close}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
