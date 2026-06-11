'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import {
  DomainView,
  createDomain,
  designateDomainAdmin,
  getActiveDomain,
  listDomains,
} from '@metaframe/web/lib/tenant-admin-client';
import { messages } from '@/lib/messages';

const m = messages.b2b;

/**
 * super 콘솔(데모 검증 화면) — 플랫폼 운영자가 도메인을 만들고 운영자를 지정한다.
 *
 * 역할: GET/POST /api/super/* 를 소비한다. 도메인 목록·생성, 그리고 상단 선택기로 고른 활성 도메인에
 *       운영자(is_admin)를 지정한다. 권한·테넌트 스코프는 서버가 최종 강제하므로(@RequireSuper) 화면은
 *       받은 것만 그리고 실패는 서버 안내 문구를 토스트로 보인다(§7.6). super 가 아니면 403→전용 안내.
 * 운영: 마운트 시 도메인 목록·현재 활성 도메인을 받아 3상태(로딩·빈·에러)로 그린다.
 */
export default function SuperConsolePage() {
  const [domains, setDomains] = useState<DomainView[] | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState(false);

  // 도메인 생성 폼.
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // 운영자 지정 폼.
  const [adminLoginId, setAdminLoginId] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [designating, setDesignating] = useState(false);

  async function load() {
    setLoading(true);
    setError(false);
    setForbidden(false);
    try {
      const [list, active] = await Promise.all([listDomains(), getActiveDomain()]);
      setDomains(list);
      setActiveId(active.domainId);
    } catch (err) {
      // 403 은 super 전용 안내, 그 외는 일반 에러(재시도).
      if (err instanceof Error && err.message.includes('플랫폼 운영자')) setForbidden(true);
      else setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || creating) return;
    setCreating(true);
    try {
      const created = await createDomain(name.trim(), desc.trim() || null);
      toast(m.super.created(created.name));
      setName('');
      setDesc('');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : m.error);
    } finally {
      setCreating(false);
    }
  }

  async function onDesignate(e: React.FormEvent) {
    e.preventDefault();
    if (!adminLoginId.trim() || !adminName.trim() || !adminPassword || designating) return;
    setDesignating(true);
    try {
      await designateDomainAdmin(adminLoginId.trim(), adminName.trim(), adminPassword);
      toast(m.super.designated(adminLoginId.trim()));
      setAdminLoginId('');
      setAdminName('');
      setAdminPassword('');
    } catch (err) {
      toast(err instanceof Error ? err.message : m.error);
    } finally {
      setDesignating(false);
    }
  }

  if (loading) return <p className="text-sm text-muted-foreground">{m.loading}</p>;
  if (forbidden) return <p className="text-sm text-muted-foreground">{m.super.forbidden}</p>;
  if (error)
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">{m.error}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          {m.retry}
        </Button>
      </div>
    );

  const activeName = domains?.find((d) => d.id === activeId)?.name ?? String(activeId);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-auto">
      <header>
        <h1 className="text-xl font-semibold">{m.super.title}</h1>
        <p className="text-sm text-muted-foreground">{m.super.subtitle}</p>
        <p className="mt-1 text-sm text-primary">{m.super.active(activeName)}</p>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">{m.super.domainsTitle}</h2>
        {domains && domains.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.super.empty}</p>
        ) : (
          <table className="w-full max-w-2xl border-collapse text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium">id</th>
                <th className="py-2 pr-4 font-medium">name</th>
                <th className="py-2 font-medium">description</th>
              </tr>
            </thead>
            <tbody>
              {domains?.map((d) => (
                <tr key={d.id} className="border-b last:border-0">
                  <td className="py-2 pr-4 tabular-nums">{d.id}</td>
                  <td className="py-2 pr-4">
                    {d.name}
                    {d.id === activeId && <span className="ml-2 text-xs text-primary">●</span>}
                  </td>
                  <td className="py-2 text-muted-foreground">{d.description ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="max-w-md space-y-3">
        <h2 className="text-sm font-medium">{m.super.newDomain}</h2>
        <form onSubmit={onCreate} className="space-y-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={m.super.namePlaceholder} />
          <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={m.super.descPlaceholder} />
          <Button type="submit" disabled={creating || !name.trim()}>
            {creating ? m.loading : m.super.create}
          </Button>
        </form>
      </section>

      <section className="max-w-md space-y-3">
        <h2 className="text-sm font-medium">{m.super.designateTitle}</h2>
        <p className="text-xs text-muted-foreground">{m.super.designateHint}</p>
        <form onSubmit={onDesignate} className="space-y-2">
          <Input
            value={adminLoginId}
            onChange={(e) => setAdminLoginId(e.target.value)}
            placeholder={m.super.adminLoginIdPlaceholder}
          />
          <Input
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            placeholder={m.super.adminNamePlaceholder}
          />
          <Input
            type="password"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            placeholder={m.super.passwordPlaceholder}
          />
          <Button
            type="submit"
            disabled={designating || !adminLoginId.trim() || !adminName.trim() || !adminPassword}
          >
            {designating ? m.loading : m.super.designate}
          </Button>
        </form>
      </section>
    </div>
  );
}
