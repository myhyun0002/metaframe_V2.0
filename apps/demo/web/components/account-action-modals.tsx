'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import { Label } from '@metaframe/web/components/ui/label';
import { ActionModal } from '@metaframe/web/components/ui/action-modal';
import { AssignmentList } from '@metaframe/web/components/ui/assignment-list';
import { RadioGroup, RadioGroupItem } from '@metaframe/web/components/ui/radio-group';
import {
  DomainView,
  RoleView,
  accountRoles,
  assignRole,
  createAccount,
  listDomains,
  listRoles,
  moveAccountToDomain,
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
 *       master-detail 마스터가 새 상태를 보이게 한다. 모달 골격은 공용 ActionModal 로, 역할 배정은 공용
 *       AssignmentList 로 통일한다. 실패는 서버 안내 문구를 토스트로 보인다(§7.6).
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
  if (req.kind === 'domain')
    return <DomainAssignModal account={req.account} onClose={close} onDone={done} />;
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
    <ActionModal
      open
      onOpenChange={(o) => !o && onClose()}
      title={a.addTitle}
      description={a.addDesc}
      size="md"
      footer={
        <>
          <Button type="button" variant="destructive-outline" size="sm" onClick={onClose}>
            {a.close}
          </Button>
          <Button type="submit" form="account-create-form" size="sm" loading={busy} disabled={!valid}>
            {a.addTitle}
          </Button>
        </>
      }
    >
      <form
        id="account-create-form"
        className="space-y-3"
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
      </form>
    </ActionModal>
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
    <ActionModal
      open
      onOpenChange={(o) => !o && onClose()}
      title={a.resetPassword}
      titleNote={`— ${account.loginId}`}
      description={a.passwordDesc}
      size="md"
      footer={
        <>
          <Button type="button" variant="destructive-outline" size="sm" onClick={onClose}>
            {a.close}
          </Button>
          <Button type="submit" form="account-password-form" size="sm" loading={busy} disabled={!password}>
            {a.resetPassword}
          </Button>
        </>
      }
    >
      <form
        id="account-password-form"
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-1">
          <Label htmlFor="reset-pw">{a.newPasswordPlaceholder}</Label>
          <Input id="reset-pw" type="password" className="h-9" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      </form>
    </ActionModal>
  );
}

/** 역할 설정 모달 — 선택 계정의 역할을 체크로 부여/회수한다. 열릴 때 전체 역할·보유 역할을 받아 그린다. */
function RolesModal({ account, onClose, onDone }: { account: AccountRef; onClose: () => void; onDone: () => void }) {
  const [roles, setRoles] = useState<RoleView[]>([]);
  const [held, setHeld] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(false);
      try {
        const [all, mine] = await Promise.all([listRoles(), accountRoles(account.id)]);
        if (!alive) return;
        setRoles(all);
        setHeld(new Set(mine.map((r) => r.id)));
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [account.id]);

  /** 한 역할의 보유를 토글한다 — 낙관적 반영 후 서버 부여/회수, 실패는 롤백+토스트. */
  async function toggle(roleId: string) {
    if (busy) return;
    const currentlyHeld = held.has(roleId);
    const prev = held;
    const next = new Set(prev);
    if (currentlyHeld) next.delete(roleId);
    else next.add(roleId);
    setHeld(next);
    setBusy(true);
    try {
      if (currentlyHeld) await revokeRole(account.id, roleId);
      else await assignRole(account.id, roleId);
      setChanged(true);
    } catch (err) {
      setHeld(prev);
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setBusy(false);
    }
  }

  // 변경이 있었으면 닫을 때 그리드를 재조회한다(없으면 그냥 닫는다).
  const finish = () => (changed ? onDone() : onClose());

  return (
    <ActionModal
      open
      onOpenChange={(o) => !o && finish()}
      title={a.rolesTitle}
      titleNote={`— ${account.loginId}`}
      description={a.panelDesc}
      size="md"
      status={loading ? 'loading' : error ? 'error' : 'ready'}
      statusText={{ loading: messages.b2b.loading, error: messages.b2b.error }}
      footer={
        <Button variant="destructive-outline" size="sm" onClick={finish}>
          {a.close}
        </Button>
      }
    >
      <AssignmentList
        items={roles.map((r) => ({ id: r.id, primary: r.name, secondary: r.description }))}
        checked={held}
        onToggle={toggle}
        busy={busy}
        caption={`${a.rolesTitle} (${roles.length})`}
        emptyText={messages.b2b.admin.empty}
        itemAriaLabel={(item) => `${item.primary} ${a.assignRole}`}
      />
    </ActionModal>
  );
}

/**
 * 도메인 배정 모달(super 전용) — 선택 계정의 소속 도메인을 단일 선택 라디오로 바꾼다. 열릴 때 전체 도메인을
 * 받아 현재 소속을 선택 상태로 보이고, 다른 도메인으로 옮기면 이전 도메인의 역할은 서버에서 모두 끊긴다.
 * 계정은 도메인 하나에만 소속(1:1)이라 다중 체크가 아니라 라디오다.
 */
function DomainAssignModal({ account, onClose, onDone }: { account: AccountRef; onClose: () => void; onDone: () => void }) {
  const [domains, setDomains] = useState<DomainView[]>([]);
  const [selected, setSelected] = useState<string>(account.domainId != null ? String(account.domainId) : '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(false);
      try {
        const all = await listDomains();
        if (!alive) return;
        setDomains(all);
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [account.id]);

  // 선택이 비었거나 현재 소속 그대로면 배정할 게 없다(불필요한 요청 차단).
  const unchanged = !selected || selected === String(account.domainId ?? '');

  async function submit() {
    if (unchanged || busy) return;
    setBusy(true);
    try {
      await moveAccountToDomain(account.id, Number(selected));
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
      title={a.domainAssignTitle}
      titleNote={`— ${account.loginId}`}
      description={a.domainAssignDesc}
      size="md"
      status={loading ? 'loading' : error ? 'error' : 'ready'}
      statusText={{ loading: messages.b2b.loading, error: messages.b2b.error }}
      footer={
        <>
          <Button type="button" variant="destructive-outline" size="sm" onClick={onClose}>
            {a.close}
          </Button>
          <Button type="submit" form="account-domain-form" size="sm" loading={busy} disabled={unchanged}>
            {a.domainAssign}
          </Button>
        </>
      }
    >
      <form
        id="account-domain-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="overflow-hidden rounded-md border border-border">
          <div className="border-b bg-muted/30 px-3 py-1.5 text-xs font-medium text-muted-foreground">
            {`${a.domainAssignCaption} (${domains.length})`}
          </div>
          {domains.length === 0 ? (
            <p className="px-3 py-6 text-sm text-muted-foreground">{messages.b2b.admin.empty}</p>
          ) : (
            <RadioGroup value={selected} onValueChange={setSelected} className="max-h-[60vh] divide-y overflow-auto">
              {domains.map((d) => (
                <label key={d.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm">
                  <RadioGroupItem value={String(d.id)} disabled={busy} aria-label={d.name} />
                  <span className="font-medium">{d.name}</span>
                  {d.description && <span className="text-muted-foreground">{d.description}</span>}
                </label>
              ))}
            </RadioGroup>
          )}
        </div>
      </form>
    </ActionModal>
  );
}
