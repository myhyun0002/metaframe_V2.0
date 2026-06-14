'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Switch } from '@metaframe/web/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@metaframe/web/components/ui/radio-group';
import { useCan } from '@metaframe/web/lib/auth/permission-provider';
import {
  DomainView,
  listDomains,
  moveAccountToDomain,
  setAccountLevel,
  updateAccount,
} from '@metaframe/web/lib/tenant-admin-client';
import type { RowValues } from '@metaframe/web/lib/grid/types';
import { messages } from '@/lib/messages';

const a = messages.b2b.account;

/** 권한레벨 — 계정이 가질 수 있는 세 단계(super ⊃ admin ⊃ normal). */
type Level = 'normal' | 'admin' | 'super';
const LEVELS: Level[] = ['normal', 'admin', 'super'];

/** 셀 값(문자열·숫자·null 등)을 문자열로 좁힌다(빈 값은 ''). */
function asString(v: unknown): string {
  return typeof v === 'string' ? v : v == null ? '' : String(v);
}

/** 셀 값을 권한레벨로 좁힌다(미지정·이상값은 normal). */
function asLevel(v: unknown): Level {
  const s = asString(v);
  return s === 'admin' || s === 'super' ? s : 'normal';
}

/** 셀 값을 도메인 id(양의 정수)로 좁힌다(아니면 null). */
function asDomainId(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * 계정 편집 패널(우측·클라이언트) — 좌측 그리드에서 고른 계정의 레벨·소속 도메인·활성 상태를 한 폼에서 바꾼다.
 *
 * 역할: 행을 안 골랐으면 안내만 보이고, 골랐으면 그 행 값으로 폼을 채운다. 권한레벨·소속 도메인은 super 만
 *       바꿀 수 있고(비-super 엔 읽기로 표시), 활성 토글은 accounts:update 권한이 있을 때 쓴다. [저장]은 바뀐
 *       항목만 골라 super 동작(setAccountLevel·moveAccountToDomain)·activate(updateAccount status)로 반영하고,
 *       성공하면 좌측 그리드를 다시 받게 한다(router.refresh). 모든 권한은 서버가 최종 강제한다.
 * 운영: 행이 바뀌면 key 로 폼이 새로 마운트돼 초안이 그 행 값으로 리셋된다. 도메인 목록은 super 일 때만 받는다
 *       (admin 은 도메인 목록 권한이 없어 받지 않고 현재 소속 이름만 읽기로 보인다).
 */
export function AccountEditPanel({ row }: { row: RowValues | null }) {
  const router = useRouter();

  // 행 미선택 — 카드 골격은 두고 안내만(빈 화면 금지).
  if (!row || asString(row.id) === '') {
    return (
      <PanelShell>
        <p className="px-1 py-8 text-center text-sm text-muted-foreground">{a.pickHint}</p>
      </PanelShell>
    );
  }

  // 행이 바뀌면 폼을 통째로 새로 마운트해 초안을 그 행 값으로 되돌린다(이전 행의 초안 잔류 방지).
  return <AccountEditForm key={asString(row.id)} row={row} onSaved={() => router.refresh()} />;
}

/** 패널 카드 셸 — 제목·설명 + 본문을 카드 한 표면으로 묶는다(그리드 카드 구획과 동형). */
function PanelShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col rounded-md border border-border bg-card p-4 shadow-sm">
      <div className="mb-3 shrink-0">
        <h2 className="text-sm font-semibold">{a.panelTitle}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{a.panelDesc}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </div>
  );
}

/** 선택 계정의 편집 폼 — 레벨·도메인·활성의 초안을 들고 바뀐 것만 저장한다. */
function AccountEditForm({ row, onSaved }: { row: RowValues; onSaved: () => void }) {
  const can = useCan();
  // 레벨·소속 도메인 변경은 super 독점, 활성 전환은 accounts:update(서버 최종 강제·클라는 가시성/UX).
  const canLevelDomain = can('super');
  const canActivate = can('update');

  const id = asString(row.id);
  const loginId = asString(row.loginId);
  const name = asString(row.name);
  const origLevel = asLevel(row.level);
  const origDomainId = asDomainId(row.domainId);
  const origDomainName = asString(row.domain);
  const origActive = asString(row.status) !== 'disabled';

  const [level, setLevel] = React.useState<Level>(origLevel);
  const [domainId, setDomainId] = React.useState<number | null>(origDomainId);
  const [active, setActive] = React.useState(origActive);
  const [busy, setBusy] = React.useState(false);

  // 도메인 목록 — super 만 옮길 수 있으므로 super 일 때만 받는다(admin 은 도메인 목록 권한 없음).
  const [domains, setDomains] = React.useState<DomainView[] | null>(null);
  const [domainsError, setDomainsError] = React.useState(false);
  React.useEffect(() => {
    if (!canLevelDomain) return;
    let alive = true;
    setDomainsError(false);
    listDomains()
      .then((d) => alive && setDomains(d))
      .catch(() => alive && setDomainsError(true));
    return () => {
      alive = false;
    };
  }, [canLevelDomain]);

  const levelChanged = level !== origLevel;
  const domainChanged = domainId != null && domainId !== origDomainId;
  const activeChanged = active !== origActive;
  const dirty = levelChanged || domainChanged || activeChanged;

  /** 바뀐 항목만 순서대로 반영한다 — 레벨·도메인(super)·활성(update). 실패는 서버 안내를 토스트로 보인다. */
  async function save() {
    if (!dirty || busy) return;
    setBusy(true);
    try {
      if (levelChanged) await setAccountLevel(id, level);
      if (domainChanged) await moveAccountToDomain(id, domainId!);
      if (activeChanged) await updateAccount(id, { status: active ? 'active' : 'disabled' });
      toast(a.done);
      onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PanelShell>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {/* 대상 계정 — 아이디·이름 */}
        <div>
          <p className="text-sm font-semibold">{loginId}</p>
          {name && <p className="text-xs text-muted-foreground">{name}</p>}
        </div>

        {/* 권한레벨 — super 만 편집, 비-super 엔 읽기(disabled 라디오) */}
        <Section label={a.changeLevel}>
          <RadioGroup
            value={level}
            onValueChange={(v) => setLevel(v as Level)}
            className="flex flex-col gap-1.5"
          >
            {LEVELS.map((lv) => (
              <label key={lv} className="flex cursor-pointer items-center gap-2.5 text-sm">
                <RadioGroupItem value={lv} disabled={!canLevelDomain || busy} aria-label={a.level[lv]} />
                <span>{a.level[lv]}</span>
              </label>
            ))}
          </RadioGroup>
        </Section>

        {/* 소속 도메인 — super 면 단일 선택 라디오(옮기면 이전 도메인 역할은 끊김), 비-super 면 현재 이름 읽기 */}
        <Section label={a.domainSection}>
          {canLevelDomain ? (
            <DomainPicker
              domains={domains}
              error={domainsError}
              value={domainId}
              busy={busy}
              onChange={setDomainId}
            />
          ) : (
            <p className="text-sm">{origDomainName || '—'}</p>
          )}
        </Section>

        {/* 활성화 — accounts:update 면 토글, 아니면 읽기 */}
        <Section label={a.activeSection}>
          <div className="flex items-center gap-2">
            <Switch
              checked={active}
              onCheckedChange={setActive}
              disabled={!canActivate || busy}
              aria-label={a.activeSection}
            />
            <span className="text-sm text-muted-foreground">
              {active ? a.statusActive : a.statusDisabled}
            </span>
          </div>
        </Section>

        {!canLevelDomain && (
          <p className="text-xs text-muted-foreground">{a.levelDomainReadonly}</p>
        )}

        <Button type="submit" size="sm" loading={busy} disabled={!dirty}>
          {a.save}
        </Button>
      </form>
    </PanelShell>
  );
}

/** 폼 섹션 한 칸 — 라벨 + 컨트롤(일관 간격). */
function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

/** 소속 도메인 단일 선택(super 전용) — 도메인 목록의 3상태(로딩·에러·목록)를 보이고 현재 소속을 선택 표시한다. */
function DomainPicker({
  domains,
  error,
  value,
  busy,
  onChange,
}: {
  domains: DomainView[] | null;
  error: boolean;
  value: number | null;
  busy: boolean;
  onChange: (id: number) => void;
}) {
  if (error) return <p className="text-sm text-destructive">{messages.b2b.error}</p>;
  if (domains === null) return <p className="text-sm text-muted-foreground">{messages.b2b.loading}</p>;
  if (domains.length === 0) return <p className="text-sm text-muted-foreground">{messages.b2b.admin.empty}</p>;

  return (
    <RadioGroup
      value={value != null ? String(value) : ''}
      onValueChange={(v) => onChange(Number(v))}
      className="flex max-h-48 flex-col gap-1.5 overflow-auto"
    >
      {domains.map((d) => (
        <label key={d.id} className="flex cursor-pointer items-center gap-2.5 text-sm">
          <RadioGroupItem value={String(d.id)} disabled={busy} aria-label={d.name} />
          <span className="font-medium">{d.name}</span>
        </label>
      ))}
    </RadioGroup>
  );
}
