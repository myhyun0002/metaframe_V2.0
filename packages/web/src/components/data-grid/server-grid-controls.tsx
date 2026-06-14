'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  parseAsInteger,
  parseAsString,
  parseAsStringEnum,
  useQueryStates,
} from 'nuqs';
import { toast } from 'sonner';
import { GridChrome } from '@metaframe/web/components/data-grid/grid-chrome';
import { commitGridRows, fetchAllGridRows, updateColumn } from '@metaframe/web/lib/admin-api';
import { toWireValues, type DefaultGridSort, type GridColumn, type SearchFilter } from '@metaframe/web/lib/grid/columns';
import { toGridButtons } from '@metaframe/web/lib/grid/buttons';
import type { RowValues, WriteContract } from '@metaframe/web/lib/grid/types';
import { messages } from '@metaframe/web/lib/messages';
import type { GridRow, MenuButton } from '@metaframe/web/lib/api';

/** 서버 소스 그리드 제어 묶음 — 단일 Grid 가 source==='server' 일 때만 마운트하는 props(조건부 마운트→훅 안전). */
export interface ServerGridControlsProps {
  columns: GridColumn[];
  rows: GridRow[]; // 현재 페이지 행(서버가 검색·정렬·슬라이스한 결과)
  total: number; // 필터 후 전체 건수(페이저 계산용)
  idField: string; // 행 식별 필드명(row[idField] 가 봉투 serverId) — 함수 대신 직렬화 가능한 문자열로 받는다
  resourceUrl: string; // 데이터 출처 API — 내보내기가 전체 결과를 다시 받을 때 쓴다
  saveUrl?: string | null; // bulk 저장 API(menus.grid_save_url) — 있으면 편집이 [저장]으로 영속된다(없으면 휘발)
  searchFilters: SearchFilter[]; // 메타 주도 컬럼별 검색 위젯 명세(비면 검색 바 없음)
  pageSize: number; // 기본 페이지 크기
  pageSizeOptions?: number[];
  buttons?: MenuButton[]; // 메타 주도 액션 버튼(menu_buttons) — 4분면 위치·rank 순으로 그려진다
  fixedColumns?: number | null; // 좌측 틀고정 컬럼 수(menus.fixed_columns) — null/0=고정 없음
  defaultSort?: DefaultGridSort | null; // 메타 기본 정렬(sortRank 최솟값 컬럼) — RSC 조회와 같은 값
  onActiveRowChange?: (values: RowValues | null) => void; // 활성 행 값 통지 — master-detail 자식 조회 신호
  // 영속 계약 직접 주입 — 있으면 grid_save_url 기반 bulk 저장 대신 이 계약으로 [저장]을 처리한다. 좌측에 서버
  // 그리드를 두고 저장만 전용 use-case 로 라우팅하는 커스텀 화면(계정 관리의 관리자 토글 등)이 쓴다(미지정=기존 경로).
  writeContractOverride?: WriteContract;
}

/**
 * 서버 소스 그리드 — 공용 크롬(GridChrome)에 URL 쿼리 상태(nuqs)와 서버 데이터 출처를 꽂는 어댑터.
 *
 * 역할: 검색·정렬·페이지 상태를 URL(nuqs·shallow:false)에 동기화해 변경 시 RSC 가 백엔드를 재조회하게
 *  하고(그 대기를 useTransition 으로 busy 신호화), 영속 계약(grid_save_url bulk POST)·내보내기(서버 전체
 *  재조회)·재조회(RSC refresh)·컬럼 순위 영속(menu_columns PATCH)을 서버 구현으로 주입한다. 화면 동작
 *  자체(검색폼·정렬 헤더·페이저·4분면 버튼)는 크롬이 소유한다 — 상세(디테일) 그리드와 완전 동형.
 * 운영: 행이 바뀌면 크롬이 시드 키로 DraftGrid 를 리마운트한다(드래프트는 새 서버 진실로 교체).
 */
export function ServerGridControls({
  columns,
  rows,
  total,
  idField,
  resourceUrl,
  saveUrl,
  searchFilters,
  pageSize,
  pageSizeOptions,
  buttons = [],
  fixedColumns,
  defaultSort,
  onActiveRowChange,
  writeContractOverride,
}: ServerGridControlsProps) {
  const router = useRouter();
  const filterKeys = React.useMemo(() => searchFilters.flatMap((f) => f.keys), [searchFilters]);
  // 필터 키별 URL 기본값 — 하한 키(keys[0])는 메타 검색 초기값(searchInitVal), 나머지는 빈 값. nuqs 가
  // 기본값과 같은 값을 URL 에 쓰지 않아 초기 진입 URL 이 깨끗하고, 리셋(초기값 복귀)도 URL 키 제거로 수렴한다.
  const filterDefaults = React.useMemo(() => {
    const out: Record<string, string> = {};
    for (const f of searchFilters) f.keys.forEach((k, i) => (out[k] = i === 0 ? (f.initValue ?? '') : ''));
    return out;
  }, [searchFilters]);
  // 메타 버튼 → 정규화(4분면 바 소비 형상). 그릴지 말지는 크롬·레지스트리가 판정한다.
  const gridButtons = React.useMemo(() => toGridButtons(buttons), [buttons]);

  // sort 기본값 = 메타 기본 정렬(sortRank — RSC 조회와 같은 값이라 헤더 강조·데이터가 일치한다).
  // 메타 기본이 없으면 ''(중립) — 키가 없으면 백엔드가 자기 기본 정렬을 적용한다. 정렬 해제(키 제거)도
  // 같은 기본값으로 돌아온다(초기 로드와 동일 상태).
  const parsers = React.useMemo(
    () => ({
      sort: parseAsString.withDefault(defaultSort?.sort ?? ''),
      dir: parseAsStringEnum(['asc', 'desc']).withDefault(defaultSort?.dir ?? 'asc'),
      page: parseAsInteger.withDefault(1),
      size: parseAsInteger.withDefault(pageSize),
      ...Object.fromEntries(filterKeys.map((k) => [k, parseAsString.withDefault(filterDefaults[k] ?? '')])),
    }),
    [filterKeys, filterDefaults, pageSize, defaultSort],
  );

  // 서버 라운드트립(shallow:false) 동안 isPending 이 true — 크롬이 busy 오버레이를 띄운다.
  const [isPending, startTransition] = React.useTransition();

  // shallow:false → 값이 바뀌면 서버에서 재조회(RSC 가 다시 돈다). startTransition 으로 그 대기를 isPending 에 묶는다.
  const [query, setQuery] = useQueryStates(parsers, {
    history: 'replace',
    shallow: false,
    startTransition,
  });
  const filterQuery = query as unknown as Record<string, string>;
  const filters = React.useMemo(
    () => Object.fromEntries(filterKeys.map((k) => [k, filterQuery[k] ?? ''])),
    [filterKeys, filterQuery],
  );

  // 영속 계약 — 메뉴 메타에 grid_save_url 이 있을 때만. [저장]이 분류된 변경분을 bulk POST 하고 서버 진실을
  // 재조회한다(리마운트로 드래프트 교체). 행값은 컬럼 타입 def 의 commitValue 로 와이어 값으로 역직렬화한다
  // (code-combo 코드값 '10'→10 등). 반환 봉투는 재조회 도착 전 표시용(커밋 행을 깨끗하게).
  const writeContract = React.useMemo<WriteContract | undefined>(() => {
    // 주입 계약이 있으면 그대로 쓴다 — [저장]을 전용 use-case 로 라우팅하는 커스텀 화면 경로.
    if (writeContractOverride) return writeContractOverride;
    if (!saveUrl) return undefined;
    return {
      commit: async (payload) => {
        await commitGridRows(saveUrl, payload, (values) => toWireValues(columns, values, idField));
        toast.success(messages.builder.grid.toast.saved);
        router.refresh();
        return [...payload.created, ...payload.updated].map((r) => ({ ...r, origin: { ...r.values } }));
      },
    };
  }, [writeContractOverride, saveUrl, router, columns, idField]);

  return (
    <GridChrome
      columns={columns}
      rows={rows}
      total={total}
      idField={idField}
      searchFilters={searchFilters}
      pageSize={pageSize}
      pageSizeOptions={pageSizeOptions}
      buttons={gridButtons}
      fixedColumns={fixedColumns}
      // 데이터 출처(resourceUrl)로 그리드를 식별해 정렬·검색·페이지 리마운트를 넘어 스크롤 위치를 잇는다.
      scrollKey={resourceUrl}
      onActiveRowChange={onActiveRowChange}
      writeContract={writeContract}
      query={{ sort: query.sort, dir: query.dir, page: query.page, size: query.size, filters }}
      setQuery={setQuery as unknown as (patch: Record<string, string | number | null>) => void}
      isPending={isPending}
      // 내보내기 — 현재 검색조건으로 전체 결과를 서버에서 다시 받는다(현재 페이지가 아님).
      fetchAllRows={(q) => fetchAllGridRows(resourceUrl, q)}
      refresh={() => router.refresh()}
      // 헤더 드래그 재정렬의 컬럼 순위 영속(menu_columns PATCH) — 끝나면 RSC 재조회로 메타 진실 재동기화.
      persistColumnRank={(id, gridRank) => updateColumn(id, { gridRank })}
      onReorderSettled={() => router.refresh()}
      onReorderResult={(ok) =>
        ok ? toast.success(messages.grid.reorderSaved) : toast.error(messages.grid.reorderFailed)
      }
    />
  );
}
