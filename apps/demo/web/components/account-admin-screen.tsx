'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Grid } from '@metaframe/web/components/data-grid/grid';
import type { ServerGridControlsProps } from '@metaframe/web/components/data-grid/server-grid-controls';
import { useCan } from '@metaframe/web/lib/auth/permission-provider';
import { setAccountLevel } from '@metaframe/web/lib/tenant-admin-client';
import type { GridRowEnvelope, RowValues, WriteContract } from '@metaframe/web/lib/grid/types';
import type { CellValue } from '@metaframe/web/lib/grid/field-types';
import { AccountDomainGrid } from '@/components/account-domain-grid';
import { messages } from '@/lib/messages';

const a = messages.b2b.account;

/**
 * 계정 관리 화면의 좌우 합성(클라이언트) — 좌측 서버 그리드(계정)와 우측 도메인 배정 그리드를 잇는다.
 *
 * 역할: 좌측은 메타가 만든 서버 그리드(검색·정렬·페이징·하단 버튼)이고, '관리자'(is_admin) 체크박스 컬럼만
 *       편집 가능하다. 토글한 행을 [저장]하면 일반 grid 저장(saveEntities)이 아니라 전용 use-case
 *       setAccountLevel('admin'/'normal')로 라우팅한다(서버 그리드에 writeContractOverride 주입). 권한레벨은
 *       super 독점이라 비-super 의 변경과 super 계정 행 변경은 저장 단계에서 막는다(셀 검증·서버도 최종 강제).
 *       행을 고르면 그 계정 기준으로 우측 도메인 배정 그리드를 띄운다.
 * 운영: 검색·정렬·페이지 전환은 좌측 그리드를 리마운트해 활성 행이 풀리므로 우측은 안내 상태로 돌아간다.
 *       저장이 성공하면 router.refresh 로 좌측 그리드가 새 상태를 다시 받는다.
 */
export function AccountAdminScreen({ master }: { master: ServerGridControlsProps }) {
  const router = useRouter();
  const can = useCan();
  // 권한레벨(=관리자 토글) 변경은 super 독점 — 클라 게이팅은 UX/안내, 서버가 최종 강제(setAccountLevel @RequireSuper).
  const isSuper = can('super');
  // 좌측 그리드의 활성 행 — 행이 바뀔 때만 갱신되고, 검색·페이지 전환(리마운트) 시 null 로 풀린다.
  const [activeRow, setActiveRow] = React.useState<RowValues | null>(null);

  // '관리자' 컬럼에 저장 차단 검증을 주입한다 — 비-super 는 변경 자체를, super 는 super 계정 행 변경을 막는다
  // (변경된 행만 검증 대상이라, 막힌 행은 셀 에러로 보류되고 나머지만 저장된다). 서버 그리드 컬럼 모델에
  // 편집 검증(validate)을 얹는 형태라 결과 타입은 추론에 맡긴다(원본 컬럼 타입 + validate).
  const columns = React.useMemo(
    () =>
      master.columns.map((c) =>
        c.key === 'isAdmin'
          ? {
              ...c,
              validate: (_value: CellValue, row: GridRowEnvelope): string | null =>
                !isSuper ? a.adminColSuperOnly : String(row.origin?.level) === 'super' ? a.adminColSuperRow : null,
            }
          : c,
      ),
    [master.columns, isSuper],
  );

  // [저장] — 변경된 계정마다 전용 use-case 로 라우팅한다(체크=admin·해제=normal). 성공 후 좌측을 재조회한다.
  const writeContract = React.useMemo<WriteContract>(
    () => ({
      commit: async ({ updated }) => {
        for (const r of updated) {
          await setAccountLevel(String(r.serverId), r.values.isAdmin === true ? 'admin' : 'normal');
        }
        toast.success(a.done);
        router.refresh();
        return updated.map((r) => ({ ...r, origin: { ...r.values } }));
      },
    }),
    [router],
  );

  return (
    <div className="flex h-full min-h-0 gap-4">
      <div className="min-h-0 min-w-0 flex-1">
        <Grid
          source="server"
          {...master}
          columns={columns}
          writeContractOverride={writeContract}
          onActiveRowChange={setActiveRow}
        />
      </div>
      <div className="min-h-0 w-[360px] shrink-0 overflow-auto">
        <AccountDomainGrid account={activeRow} onMoved={() => router.refresh()} />
      </div>
    </div>
  );
}
