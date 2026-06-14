'use client';

import * as React from 'react';
import { Grid } from '@metaframe/web/components/data-grid/grid';
import type { ServerGridControlsProps } from '@metaframe/web/components/data-grid/server-grid-controls';
import type { RowValues } from '@metaframe/web/lib/grid/types';
import { AccountEditPanel } from '@/components/account-edit-panel';

/**
 * 계정 관리 화면의 좌우 합성(클라이언트) — 좌측 서버 그리드의 행 선택을 우측 편집 패널로 잇는다.
 *
 * 역할: 좌측은 메타가 만든 서버 그리드(검색·정렬·페이징·하단 버튼=비밀번호·역할·잠금)이고, 행을 고르면
 *       그 행 값(레벨·소속 도메인·상태 포함)을 우측 편집 패널에 넘겨 레벨·도메인·활성을 한 폼에서 바꾸게 한다.
 *       master-detail 의 좌측 그리드 + 우측 자식 그리드 구조를, 우측만 "편집 폼"으로 바꾼 형태다.
 * 운영: 검색·정렬·페이지 전환은 좌측 그리드를 리마운트해 활성 행이 풀리므로 우측 패널은 안내 상태로 돌아간다.
 *       우측 저장이 성공하면 router.refresh 로 좌측 그리드가 새 상태를 다시 받는다(편집 패널 내부에서 호출).
 */
export function AccountAdminScreen({ master }: { master: ServerGridControlsProps }) {
  // 좌측 그리드의 활성 행 — 행이 바뀔 때만 갱신되고, 검색·페이지 전환(리마운트) 시 null 로 풀린다.
  const [activeRow, setActiveRow] = React.useState<RowValues | null>(null);

  return (
    <div className="flex h-full min-h-0 gap-4">
      <div className="min-h-0 min-w-0 flex-1">
        <Grid source="server" {...master} onActiveRowChange={setActiveRow} />
      </div>
      <div className="min-h-0 w-[340px] shrink-0 overflow-auto">
        <AccountEditPanel row={activeRow} />
      </div>
    </div>
  );
}
