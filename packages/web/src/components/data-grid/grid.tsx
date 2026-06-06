'use client';

import * as React from 'react';
import { DraftGrid, type DraftGridProps } from '@metaframe/web/components/data-grid/draft-grid';
import {
  ServerGridControls,
  type ServerGridControlsProps,
} from '@metaframe/web/components/data-grid/server-grid-controls';
import {
  type CommitPayload,
  type GridColumn,
  type GridRowEnvelope,
  type RowValues,
  type WriteContract,
} from '@metaframe/web/lib/grid/types';

/**
 * 단일 그리드 호스트 — 어드민의 모든 표가 쓰는 하나의 그리드(ADR 0030·0031). 표 본체는 DraftGrid 하나이고,
 * source 는 "데이터가 어디서 오는가"만 가른다.
 *
 * 역할: source==='server' 면 서버가 처리한 한 페이지를 받아 검색·정렬·페이저·URL 동기화·busy 크롬을 가진
 *  ServerGridControls(공용 GridChrome 의 URL 어댑터)를 (그때만) 마운트한다 — 거기서 nuqs/useTransition 등
 *  서버 전용 훅이 조건부로 살고, 표 자체는 서버 행을 봉투로 시드한 DraftGrid 가 그린다. source==='draft' 면
 *  메모리 드래프트를 DraftGrid 에 직접 넘긴다. 어느 소스든 셀 선택·복사·편집·붙여넣기·undo 는 항상 켜진다.
 * 운영: 버튼은 전부 buttons(메타 menu_buttons 또는 draftGridButtons 코드 스펙)로만 그려지고, 행추가/삭제/복제
 *  능력도 거기서 파생된다(버튼 없으면 닫힘). 영속(저장)만 writeContract 게이트 — server 는 메뉴 메타
 *  grid_save_url 이 있을 때 자동 배선되고, 없으면 편집은 메모리에서만(휘발·RSC 재조회 시 폐기). draft 는
 *  [저장] 시 변경분을 분류해 writeContract.commit 에 넘긴다(호출측이 영속·재조회).
 */

export { makeRow, isDirty } from '@metaframe/web/components/data-grid/draft-grid';
export type { GridColumn, GridRowEnvelope, RowValues, WriteContract, CommitPayload };

// 서버 소스 그리드 — 읽기 컬럼(menu_columns 매핑)·서버 처리 페이지·제어 묶음을 그대로 받는다.
interface ServerGridProps extends ServerGridControlsProps {
  source: 'server';
}

// 드래프트(메모리) 그리드 — 통합 컬럼·초기 행 봉투·(옵셔널) 영속 계약.
interface DraftSourceProps extends DraftGridProps {
  source?: 'draft';
}

export type GridProps = ServerGridProps | DraftSourceProps;

export function Grid(props: GridProps) {
  // 서버 소스면 서버 전용 제어(검색/정렬/페이저/URL/busy)를 가진 내부 컴포넌트만 마운트한다 —
  // 그 안의 nuqs/useTransition 훅이 draft 경로엔 마운트되지 않게(조건부 마운트로 훅 규칙 보존).
  if (props.source === 'server') {
    const { source: _source, ...rest } = props;
    return <ServerGridControls {...rest} />;
  }
  const { source: _source, ...rest } = props;
  return <DraftGrid {...rest} />;
}
