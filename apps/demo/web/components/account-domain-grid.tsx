'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Grid, makeRow } from '@metaframe/web/components/data-grid/grid';
import { draftGridButtons } from '@metaframe/web/lib/grid/buttons';
import { useCan } from '@metaframe/web/lib/auth/permission-provider';
import {
  listDomains,
  moveAccountToDomain,
  type DomainView,
} from '@metaframe/web/lib/tenant-admin-client';
import type { GridColumn, GridRowEnvelope, RowValues } from '@metaframe/web/lib/grid/types';
import { messages } from '@/lib/messages';

const a = messages.b2b.account;

/** 셀 값(문자열·숫자·null 등)을 문자열로 좁힌다(빈 값은 ''). */
function asString(v: unknown): string {
  return typeof v === 'string' ? v : v == null ? '' : String(v);
}

/** 셀 값을 도메인 id(양의 정수)로 좁힌다(아니면 null). */
function asDomainId(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * 도메인 배정 그리드(우측·클라이언트) — 좌측에서 고른 계정을 어느 도메인에 둘지 그리드 모양으로 바꾼다.
 *
 * 역할: 전체 도메인을 행으로 나열하고(체크·도메인명·설명), 선택 계정의 현재 소속 도메인 행만 체크해 보인다.
 *       계정은 도메인 하나에만 속하므로 한 행만 체크(라디오 의미)이고, 바꾼 뒤 [저장]하면 전용 use-case
 *       moveAccountToDomain(super 독점·이전 도메인 역할 끊김)으로 옮긴다. 도메인 생성/추가는 이 화면이 아니다
 *       (별도 도메인 관리) — 여기선 배정만 한다.
 * 운영: 행 미선택이면 안내, 비-super 면 도메인 이동 권한이 없어 현재 소속만 읽기로 보인다(super 만 도메인 목록·
 *       이동 가능 — 서버가 최종 강제). 저장 성공 시 좌측 그리드를 재조회해 바뀐 소속을 반영한다.
 */
export function AccountDomainGrid({ account, onMoved }: { account: RowValues | null; onMoved: () => void }) {
  const can = useCan();
  const isSuper = can('super');

  // 행 미선택 — 카드 골격은 두고 안내만(빈 화면 금지).
  if (!account || asString(account.id) === '') {
    return (
      <Shell>
        <Hint text={a.pickHint} />
      </Shell>
    );
  }

  // 비-super 는 도메인 이동(super 독점)을 못 한다 — 현재 소속 이름만 읽기로 보인다.
  if (!isSuper) {
    return (
      <Shell>
        <div className="flex flex-col gap-1.5 px-1 py-2">
          <span className="text-xs font-medium text-muted-foreground">{a.domainSection}</span>
          <span className="text-sm">{asString(account.domain) || '—'}</span>
          <p className="mt-1 text-xs text-muted-foreground">{a.levelDomainReadonly}</p>
        </div>
      </Shell>
    );
  }

  // 계정이 바뀌면 그리드를 통째로 새로 마운트해 도메인 목록·체크를 그 계정 기준으로 다시 시드한다.
  return (
    <DomainGrid
      key={asString(account.id)}
      accountId={asString(account.id)}
      currentDomainId={asDomainId(account.domainId)}
      onMoved={onMoved}
    />
  );
}

/** 카드 셸 — 제목·설명 + 본문을 카드 한 표면으로 묶는다(좌측 그리드 카드 구획과 동형). */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col rounded-md border border-border bg-card p-4 shadow-sm">
      <div className="mb-3 shrink-0">
        <h2 className="text-sm font-semibold">{a.domainAssignTitle}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{a.domainAssignDesc}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </div>
  );
}

/** 안내 한 줄(행 미선택·로딩 등). */
function Hint({ text }: { text: string }) {
  return <p className="px-1 py-8 text-center text-sm text-muted-foreground">{text}</p>;
}

/** 선택 계정의 도메인 배정 그리드 — 도메인 목록의 3상태(로딩·에러·목록)를 보이고 현재 소속을 체크로 표시한다. */
function DomainGrid({
  accountId,
  currentDomainId,
  onMoved,
}: {
  accountId: string;
  currentDomainId: number | null;
  onMoved: () => void;
}) {
  const router = useRouter();
  const [domains, setDomains] = React.useState<DomainView[] | null>(null);
  const [error, setError] = React.useState(false);

  // 도메인 목록(super 전용) — 그리드 행의 원천. 실패는 3상태(에러)로 안내한다.
  React.useEffect(() => {
    let alive = true;
    setError(false);
    listDomains()
      .then((d) => alive && setDomains(d))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <Shell><p className="px-1 py-8 text-center text-sm text-destructive">{messages.b2b.error}</p></Shell>;
  if (domains === null) return <Shell><Hint text={messages.b2b.loading} /></Shell>;
  if (domains.length === 0) return <Shell><Hint text={messages.b2b.admin.empty} /></Shell>;

  // 컬럼: 체크(편집)·도메인명·설명(읽기 전용 static). 체크는 한 행만 — 저장 시 검증으로 강제한다.
  const columns: GridColumn[] = [
    {
      key: 'checked',
      header: a.domainAssign,
      editor: 'boolean',
      align: 'center',
      width: 64,
      // 계정은 도메인 하나에만 속한다 — 변경된 행 저장 시 체크가 정확히 1개가 아니면 막는다(라디오 의미).
      validate: (_value, _row, siblings) =>
        siblings.filter((r) => r.values.checked === true).length === 1 ? null : a.domainOne,
    },
    { key: 'name', header: a.colDomain, editor: 'readonly', align: 'left' },
    { key: 'description', header: a.colDesc, editor: 'readonly', align: 'left' },
  ];

  // 현재 소속 도메인 행만 체크된 채로 시드한다. serverId 에 도메인 id 를 박아 저장 시 대상 도메인을 집는다.
  const initialRows: GridRowEnvelope[] = domains.map((d) =>
    makeRow({ checked: d.id === currentDomainId, name: d.name, description: d.description ?? '' }, String(d.id)),
  );

  return (
    <Shell>
      <Grid
        source="draft"
        columns={columns}
        initialRows={initialRows}
        buttons={draftGridButtons('save')}
        emptyTitle={messages.b2b.admin.empty}
        emptyBody=""
        writeContract={{
          // [저장] — 체크된 도메인으로 옮긴다(전용 use-case). 같은 도메인이면 dirty 가 아니라 저장 대상이 아니다.
          commit: async ({ updated }) => {
            const target = updated.find((r) => r.values.checked === true);
            if (target && target.serverId) await moveAccountToDomain(accountId, Number(target.serverId));
            toast.success(a.done);
            router.refresh(); // 좌측 그리드 재조회 — 바뀐 소속·역할 정리를 반영한다.
            onMoved();
            return updated.map((r) => ({ ...r, origin: { ...r.values } }));
          },
        }}
      />
    </Shell>
  );
}
