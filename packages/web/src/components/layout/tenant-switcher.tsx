'use client';

import { useState } from 'react';
import { Building2, Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@metaframe/web/components/ui/dropdown-menu';
import {
  DomainView,
  getActiveDomain,
  listDomains,
  setActiveDomain,
} from '@metaframe/web/lib/tenant-admin-client';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 활성 도메인 선택기 — 플랫폼 운영자(super)만 셸 상단바에 보이는 도메인 전환기.
 *
 * 역할: super 가 "지금 어느 테넌트의 데이터를 볼지"를 고른다. 전환하면 세션 activeDomainId 가 바뀌고
 *       화면 전체(RSC)가 그 도메인으로 다시 그려진다(전체 새로고침). 전환은 격리를 벗는 게 아니라 좁힐
 *       도메인을 고르는 것이라, 한 번에 한 도메인만 보인다(서버가 스코프를 강제).
 * 운영: 드롭다운을 처음 열 때 도메인 목록·현재 활성 도메인을 받아온다(super 가 드물어 매 페이지 선로딩
 *       하지 않는다). 3상태(불러오는 중·비어있음·에러+재시도)를 모두 보인다(§7.5).
 */
export function TenantSwitcher() {
  const [domains, setDomains] = useState<DomainView[] | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [switching, setSwitching] = useState(false);

  async function load() {
    setLoading(true);
    setError(false);
    try {
      const [list, active] = await Promise.all([listDomains(), getActiveDomain()]);
      setDomains(list);
      setActiveId(active.domainId);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  // 드롭다운을 열 때만(처음) 목록을 받아온다.
  function onOpenChange(open: boolean) {
    if (open && domains === null && !loading) void load();
  }

  async function onSelect(domain: DomainView) {
    if (domain.id === activeId || switching) return;
    setSwitching(true);
    try {
      await setActiveDomain(domain.id);
      toast(messages.tenant.switched(domain.name));
      // 전환된 도메인으로 화면 전체를 다시 그린다 — 모든 RSC fetch 가 활성 테넌트로 스코프된다.
      window.location.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : messages.tenant.error);
      setSwitching(false);
    }
  }

  const activeName = domains?.find((d) => d.id === activeId)?.name;

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={messages.tenant.switcher}
      >
        {switching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Building2 className="h-4 w-4" />}
        <span className="max-w-[10rem] truncate">{activeName ?? messages.tenant.switcher}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-[14rem]">
        <DropdownMenuLabel>
          <div>{messages.tenant.switcher}</div>
          <div className="text-xs font-normal text-muted-foreground">{messages.tenant.switcherHint}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {loading && (
          <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {messages.tenant.loading}
          </div>
        )}
        {error && (
          <button
            type="button"
            onClick={() => void load()}
            className="w-full px-2 py-1.5 text-left text-sm text-destructive hover:bg-muted"
          >
            {messages.tenant.error} — {messages.tenant.retry}
          </button>
        )}
        {!loading && !error && domains?.length === 0 && (
          <div className="px-2 py-1.5 text-sm text-muted-foreground">{messages.tenant.empty}</div>
        )}
        {!loading &&
          !error &&
          domains?.map((domain) => (
            <DropdownMenuItem key={domain.id} onSelect={() => void onSelect(domain)}>
              <Check className={`h-4 w-4 ${domain.id === activeId ? 'opacity-100' : 'opacity-0'}`} />
              <span className="truncate">{domain.name}</span>
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
