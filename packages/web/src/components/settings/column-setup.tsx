'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import {
  Grid,
  makeRow,
} from '@metaframe/web/components/data-grid/grid';
import {
  createColumn,
  createDetailColumn,
  deleteColumn,
  deleteDetailColumn,
  fetchScreenMeta,
  setEntityColumnRef,
  updateColumn,
  updateDetailColumn,
  type ColumnInput,
} from '@metaframe/web/lib/admin-api';
import { entityOfMenu } from '@metaframe/web/lib/menu-entity';
import { draftGridButtons } from '@metaframe/web/lib/grid/buttons';
import { searchEditorIssue } from '@metaframe/web/lib/grid/columns';
import type { CellValue } from '@metaframe/web/lib/grid/field-types';
import type {
  CommitPayload,
  GridColumn,
  GridRowEnvelope,
  RowValues,
} from '@metaframe/web/lib/grid/types';
import { allOptionSets, allOptionSources } from '@metaframe/web/lib/grid/field-types';
import { CODE_GROUP, codeOptions } from '@metaframe/web/components/settings/builder-codes';
import type { CodeGroup, CodeMap, Menu, MenuColumn, MenuDetail } from '@metaframe/web/lib/api';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 컬럼셋업 — 선택한 화면(SCREEN) 메뉴의 menu_columns 를 인라인 편집 그리드로 편집하는 화면(3 모드 공용).
 *
 * 역할: mode 에 따라 한 그리드를 그린다 — master(모든 컬럼·추가/복제/삭제·name·용어 키(term)·colType·
 *  정의 순서(rank)·각 순위·width), search(searchRank>0 파생·검색위젯/바인딩(refType·refName)/연산자/순위
 *  PATCH), grid(gridRank>0 파생·폭/정렬/형식/편집위젯/바인딩/정렬순위 PATCH — 마스터·자식 동형).
 *  저장 시 기존 admin-api per-row create/update/delete 로 영속하고, 재조회해 router.refresh() 로 그 화면
 *  (/brands 등)에 즉시 반영한다(신규 백엔드 0). 파생 모드는 PATCH 만 한다. 표시 라벨 텍스트는 여기서
 *  다루지 않는다 — 라벨은 용어 키(term ?? label.{name})로만 가리키고 실제 문구는 용어 관리에서 고친다.
 * 운영: 메뉴/탭 전환 시 마운트되며 그때 메타를 1회 조회한다(3상태). 저장은 그리드가 자가 갱신하므로 보류된
 *  검증 위반 행이 살아 있다(§7.6). gridRank/searchRank 0 = 제외(파생 뷰에서 빠짐).
 *  드롭다운 선택지(값 종류·정렬·위젯·연산자)는 하드코딩이 아니라 공통코드 DB 그룹(codes prop — 빌더
 *  페이지 RSC 가 1회 로드)에서 온다 — 코드값 행 추가가 곧 선택지 확장이다.
 */

type SetupMode = 'master' | 'search' | 'grid';

// 마스터(menu_columns)·자식(menu_detail_columns) 컬럼 메타의 공통 형상 — 소속 id 만 다르고 동형이라
// 셋업 그리드는 이 형상만 본다(상세 탭 재사용의 근거).
type ColumnMeta = Omit<MenuColumn, 'menuId'>;

const c = messages.builder.columns;
const ce = c.errors;
const nameRe = /^[A-Za-z][A-Za-z0-9_]*$/;

// 셀 값(문자열) 유틸 — 빈/숫자/널 변환은 한 곳에서.
const str = (v: CellValue): string => (typeof v === 'string' ? v.trim() : '');
const numStr = (n: number | null): string => (n === null ? '' : String(n));
const nullInt = (v: CellValue): number | null => (str(v) === '' ? null : Number(str(v)));
const nullStr = (v: CellValue): string | null => (str(v) === '' ? null : str(v));

// 용어 키 형식 — {category}.{name}(category=menu|label|button, 백엔드 용어 PUT 경로와 동일 규약).
const termKeyRe = /^(menu|label|button)\.[A-Za-z][A-Za-z0-9_.]*$/;

// 셀 검증기(순수) — 같은 그리드 다른 행과 중복검사는 siblings 로.
function validateName(value: CellValue, row: GridRowEnvelope, siblings: GridRowEnvelope[]): string | null {
  const v = str(value);
  if (!v) return ce.nameRequired;
  if (!nameRe.test(v)) return ce.namePattern;
  if (siblings.some((s) => s.clientId !== row.clientId && str(s.values.name) === v)) return ce.nameDuplicate;
  return null;
}
// 용어 키는 비우면 관례 키 파생이라 OK, 적으면 키 형식이어야 한다.
const validateTermKey = (value: CellValue): string | null =>
  str(value) === '' || termKeyRe.test(str(value)) ? null : ce.termKeyPattern;
const validateInt = (value: CellValue): string | null =>
  str(value) === '' || /^-?\d+$/.test(str(value)) ? null : ce.intInvalid;

// 채움 매핑(ref_field_map) — 비우면 OK(동명 자동만), 적으면 문자열→문자열 JSON 객체여야 한다.
function validateRefFieldMap(value: CellValue): string | null {
  const v = str(value);
  if (v === '') return null;
  try {
    const parsed = JSON.parse(v) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return ce.refFieldMapInvalid;
    if (!Object.values(parsed as Record<string, unknown>).every((x) => typeof x === 'string')) {
      return ce.refFieldMapInvalid;
    }
    return null;
  } catch {
    return ce.refFieldMapInvalid;
  }
}

// 순서 셀(gridRank·searchRank·sortRank) 검증기 팩토리 — 그 필드 key 를 잡아 같은 그리드 형제 행과 비교한다.
// 0/빈칸 = 숨김(여러 개 허용). 음수 금지. 양수는 같은 필드 안에서 유일해야 한다(컬럼 순서가 결정적이게).
const validateRank =
  (field: string) =>
  (value: CellValue, row: GridRowEnvelope, siblings: GridRowEnvelope[]): string | null => {
    const raw = str(value);
    if (raw === '') return null; // 빈칸 = 숨김
    if (!/^-?\d+$/.test(raw)) return ce.intInvalid; // 숫자 형식 먼저
    const n = Number(raw);
    if (n < 0) return ce.rankNegative; // 음수 금지(0=숨김, 양수=순서)
    if (n === 0) return null; // 0 = 숨김(중복 허용)
    // 양수는 같은 필드 안에서 유일해야 한다 — 다른 행이 같은 양수면 그 셀들에 충돌 표시.
    const clash = siblings.some((s) => s.clientId !== row.clientId && Number(str(s.values[field])) === n);
    return clash ? ce.rankDuplicate(n) : null;
  };

// 바인딩 종류(refType) 선택지 — menu_columns.ref_type 의 닫힌 두 종류 + 해제.
const refTypeOptions = () => {
  const fd = messages.builder.details.fields;
  return [
    { value: '', label: fd.refTypeNone },
    { value: 'OptionSet', label: fd.refTypeOptionSet },
    { value: 'CommonCode', label: fd.refTypeCommonCode },
  ];
};

// 선택지 세트(refName) 선택지 — 같은 행의 바인딩 종류를 따라 갈린다: OptionSet=등록된 정적 세트 +
// 동적 소스(원격 로드) 열거, CommonCode=공통코드 그룹 열거(자유 입력 대신 드롭다운 — 이름 오타 방지).
const refNameOptionsFor = (groups: CodeGroup[]) => (values: RowValues) => {
  const none = { value: '', label: c.fields.refNameNone };
  if (nullStr(values.refType) === 'CommonCode') {
    return [
      none,
      ...groups.map((g) => ({ value: g.name, label: g.description ? `${g.name} — ${g.description}` : g.name })),
    ];
  }
  return [none, ...[...allOptionSets(), ...allOptionSources()].map((set) => ({ value: set, label: set }))];
};

// searchRank>0(조회셋업에 보이는 행)인데 위젯이 검색폼에 정상 노출 안 되면 인라인 경고(§7.6).
// 위젯 없음·미구현 → searchEditorHidden / 옵션셋 위젯인데 바인딩(선택지 세트)이 없거나 미등록 →
// searchEditorOptionSetMissing(런타임 "준비 중" 死박스).
function warnSearchEditor(value: CellValue, row: GridRowEnvelope): string | null {
  const rank = nullInt(row.values.searchRank);
  if (rank === null || rank <= 0) return null;
  const refName = nullStr(row.values.refName);
  // 행 값에 실린 원본 refType(공통코드 바인딩이면 'CommonCode')을 따른다 — 없으면 세트 입력=OptionSet.
  const refType = nullStr(row.values.refType) ?? (refName ? 'OptionSet' : null);
  const issue = searchEditorIssue(nullStr(value), refType, refName);
  if (issue === 'noWidget') return c.fields.searchEditorHidden;
  if (issue === 'noOptionSet') return c.fields.searchEditorOptionSetMissing;
  return null;
}

/** mode 별 그리드 컬럼 정의 — 드롭다운 선택지는 공통코드 그룹(codes)에서, 바인딩 세트는 종류 따라
 *  정적 세트/공통코드 그룹(groups) 드롭다운에서 그린다(마스터·자식 동형). */
function columnsFor(mode: SetupMode, codes: CodeMap, groups: CodeGroup[]): GridColumn[] {
  const f = c.fields;
  const fd = messages.builder.details.fields;
  if (mode === 'search') {
    return [
      { key: 'name', header: messages.builder.grid.colHeader, editor: 'key', width: 170, align: 'left' },
      { key: 'searchRank', header: f.searchRank, hint: f.searchRankHint, editor: 'number', width: 110, align: 'center', validate: validateRank('searchRank') },
      { key: 'searchEditor', header: f.searchEditor, editor: 'select', options: codeOptions(codes, CODE_GROUP.searchEditor, f.searchEditorNone), width: 150, warn: warnSearchEditor },
      { key: 'refType', header: fd.refType, editor: 'select', options: refTypeOptions(), width: 150 },
      { key: 'refName', header: f.refName, hint: f.refNameHint, editor: 'select', optionsFor: refNameOptionsFor(groups), width: 150 },
      { key: 'searchOper', header: f.searchOper, hint: f.searchOperHint, editor: 'select', options: codeOptions(codes, CODE_GROUP.searchOper, f.alignNone), width: 140 },
    ];
  }
  if (mode === 'grid') {
    return [
      { key: 'name', header: messages.builder.grid.colHeader, editor: 'key', width: 160, align: 'left' },
      { key: 'gridRank', header: f.gridRank, hint: f.gridRankHint, editor: 'number', width: 110, align: 'center', validate: validateRank('gridRank') },
      { key: 'gridWidth', header: f.gridWidth, hint: f.gridWidthHint, editor: 'number', width: 100, align: 'center', validate: validateInt },
      { key: 'gridAlign', header: f.gridAlign, editor: 'select', options: codeOptions(codes, CODE_GROUP.gridAlign, f.alignNone), width: 110 },
      { key: 'gridFormat', header: f.gridFormat, hint: f.gridFormatHint, editor: 'text', width: 120 },
      { key: 'gridEditor', header: f.gridEditor, hint: f.gridEditorHint, editor: 'select', options: codeOptions(codes, CODE_GROUP.gridEditor, f.gridEditorNone), width: 160 },
      { key: 'refType', header: fd.refType, editor: 'select', options: refTypeOptions(), width: 150 },
      { key: 'refName', header: f.refName, hint: f.refNameHint, editor: 'select', optionsFor: refNameOptionsFor(groups), width: 150 },
      // lookup 소스(엔티티 참조) — gridEditor='lookup' 일 때 팝업·표시명을 정한다. 옵션 소스(refType/refName)와 별개.
      { key: 'refEntity', header: f.refEntity, hint: f.refEntityHint, editor: 'text', width: 150, align: 'left' },
      { key: 'refValueField', header: f.refValueField, hint: f.refValueFieldHint, editor: 'text', width: 130, align: 'left' },
      { key: 'refDisplayField', header: f.refDisplayField, hint: f.refDisplayFieldHint, editor: 'text', width: 130, align: 'left' },
      // 다중 채움 명시 매핑(JSON) — lookup 선택 시 동명 외 컬럼을 매핑한다. 비우면 동명 자동만.
      { key: 'refFieldMap', header: f.refFieldMap, hint: f.refFieldMapHint, editor: 'text', width: 160, align: 'left', validate: validateRefFieldMap },
      { key: 'sortRank', header: f.sortRank, hint: f.sortRankHint, editor: 'number', width: 100, align: 'center', validate: validateRank('sortRank') },
      { key: 'reverseSort', header: f.reverseSort, editor: 'checkbox', width: 90, align: 'center' },
    ];
  }
  // master — 순위(정의 순서)가 첫 칸(참조 어드민 동형: 행 순서를 정하는 칸을 맨 왼쪽에).
  // 표시 라벨 칸은 없다 — 라벨은 용어 키(term)가 가리키고 실제 문구는 용어 관리에서 고친다(단일 출처).
  return [
    { key: 'rank', header: f.rank, editor: 'number', width: 100, align: 'center', validate: validateRank('rank') },
    { key: 'name', header: f.name, hint: f.nameHint, editor: 'key', width: 160, align: 'left', validate: validateName },
    { key: 'term', header: f.term, hint: f.termHint, editor: 'text', width: 150, align: 'left', validate: validateTermKey },
    { key: 'description', header: f.description, hint: f.descriptionHint, editor: 'text', width: 180, align: 'left' },
    { key: 'colType', header: f.colType, editor: 'select', options: codeOptions(codes, CODE_GROUP.colType), width: 120 },
    { key: 'searchRank', header: f.searchRank, hint: f.searchRankHint, editor: 'number', width: 100, align: 'center', validate: validateRank('searchRank') },
    { key: 'gridRank', header: f.gridRank, hint: f.gridRankHint, editor: 'number', width: 100, align: 'center', validate: validateRank('gridRank') },
    { key: 'gridWidth', header: f.gridWidth, hint: f.gridWidthHint, editor: 'number', width: 100, align: 'center', validate: validateInt },
  ];
}

/** mode 별 한 컬럼 메타 → 편집 행 값(마스터·자식 동형). */
function toRow(col: ColumnMeta, mode: SetupMode): GridRowEnvelope {
  if (mode === 'search') {
    return makeRow(
      {
        name: col.name,
        searchRank: numStr(col.searchRank),
        searchEditor: col.searchEditor ?? '',
        refName: col.refName ?? '',
        refType: col.refType ?? '',
        searchOper: col.searchOper ?? '',
      },
      col.id,
    );
  }
  if (mode === 'grid') {
    return makeRow(
      {
        name: col.name,
        gridRank: numStr(col.gridRank),
        gridWidth: numStr(col.gridWidth),
        gridAlign: col.gridAlign ?? '',
        gridFormat: col.gridFormat ?? '',
        gridEditor: col.gridEditor ?? '',
        refName: col.refName ?? '',
        refType: col.refType ?? '',
        refEntity: col.refEntity ?? '',
        refValueField: col.refValueField ?? '',
        refDisplayField: col.refDisplayField ?? '',
        refFieldMap: col.refFieldMap ?? '',
        sortRank: numStr(col.sortRank),
        reverseSort: col.reverseSort,
      },
      col.id,
    );
  }
  return makeRow(
    {
      name: col.name,
      term: col.term ?? '',
      description: col.description ?? '',
      colType: col.colType,
      // 컬럼 정의 자체 순서 — 0(미지정)은 빈칸으로 보여 노이즈를 줄인다(저장 시 다시 0).
      rank: col.rank ? String(col.rank) : '',
      searchRank: numStr(col.searchRank),
      gridRank: numStr(col.gridRank),
      gridWidth: numStr(col.gridWidth),
    },
    col.id,
  );
}

// 한 화면의 컬럼을 mode 에 맞게 거르고 정렬해 편집 행으로 만든다(파생 모드는 rank>0 만).
function buildRows(columns: ColumnMeta[], mode: SetupMode): GridRowEnvelope[] {
  if (mode === 'search') {
    return columns
      .filter((col) => (col.searchRank ?? 0) > 0)
      .sort((a, b) => (a.searchRank ?? 0) - (b.searchRank ?? 0))
      .map((col) => toRow(col, mode));
  }
  if (mode === 'grid') {
    return columns
      .filter((col) => (col.gridRank ?? 0) > 0)
      .sort((a, b) => (a.gridRank ?? 0) - (b.gridRank ?? 0))
      .map((col) => toRow(col, mode));
  }
  // master: 전체 컬럼. 정의 순서 rank(0/null 은 뒤로) 순 — rank 미지정 행끼리는 기존 관례(gridRank
  // 0/null 뒤로 → 이름순)를 유지해 rank 도입 전 화면의 행 순서가 그대로다.
  const tail = (n: number | null | undefined) => (n ?? 0) || Number.POSITIVE_INFINITY;
  return [...columns]
    .sort(
      (a, b) =>
        tail(a.rank) - tail(b.rank) || tail(a.gridRank) - tail(b.gridRank) || a.name.localeCompare(b.name),
    )
    .map((col) => toRow(col, mode));
}

// 바인딩 칸 → PATCH 쌍. 세트(refName)를 비우면 해제, 있으면 행의 바인딩 종류(refType) 값을 그대로 저장한다
// — 종류를 안 고른 채 세트만 적으면 기존 기본(OptionSet)으로 본다.
function refPatch(values: RowValues): Pick<ColumnInput, 'refType' | 'refName'> {
  const refName = nullStr(values.refName);
  if (!refName) return { refType: null, refName: null };
  return { refType: (nullStr(values.refType) ?? 'OptionSet') as ColumnInput['refType'], refName };
}

/** master 신규 컬럼 → 전체 ColumnInput(미편집 필드는 기본값). */
function toCreateInput(values: RowValues): ColumnInput {
  return {
    name: str(values.name),
    term: nullStr(values.term),
    description: nullStr(values.description),
    colType: str(values.colType) as ColumnInput['colType'],
    rank: nullInt(values.rank) ?? 0,
    gridRank: nullInt(values.gridRank),
    gridWidth: nullInt(values.gridWidth),
    gridAlign: null,
    gridFormat: null,
    gridEditor: null,
    sortRank: null,
    reverseSort: false,
    searchRank: nullInt(values.searchRank),
    searchEditor: null,
    searchOper: null,
    refType: null,
    refName: null,
  };
}

/** mode 별 변경 PATCH(편집한 필드만). name 은 키라 보내지 않는다. */
function toPatch(values: RowValues, mode: SetupMode): Partial<Omit<ColumnInput, 'name'>> {
  if (mode === 'search') {
    return {
      searchRank: nullInt(values.searchRank),
      searchEditor: nullStr(values.searchEditor),
      searchOper: nullStr(values.searchOper),
      ...refPatch(values),
    };
  }
  if (mode === 'grid') {
    return {
      gridRank: nullInt(values.gridRank),
      gridWidth: nullInt(values.gridWidth),
      gridAlign: (nullStr(values.gridAlign) as ColumnInput['gridAlign']) ?? null,
      gridFormat: nullStr(values.gridFormat),
      gridEditor: nullStr(values.gridEditor),
      sortRank: nullInt(values.sortRank),
      reverseSort: values.reverseSort === true,
      ...refPatch(values),
      // lookup 소스(엔티티 참조) — menu_columns 에 저장(웹 lookup 팝업·표시명). 엔티티 화면이면 commit 이
      // 같은 값을 엔티티 컬럼에도 반영한다(표시 조인 단일 출처).
      refEntity: nullStr(values.refEntity),
      refValueField: nullStr(values.refValueField),
      refDisplayField: nullStr(values.refDisplayField),
      refFieldMap: nullStr(values.refFieldMap),
    };
  }
  return {
    term: nullStr(values.term),
    description: nullStr(values.description),
    colType: str(values.colType) as ColumnInput['colType'],
    rank: nullInt(values.rank) ?? 0,
    searchRank: nullInt(values.searchRank),
    gridRank: nullInt(values.gridRank),
    gridWidth: nullInt(values.gridWidth),
  };
}

export function ColumnSetup({
  menu,
  mode,
  codes,
  codeGroups = [],
  detail,
  onDirtyChange,
}: {
  menu: Menu;
  mode: SetupMode;
  codes: CodeMap; // 드롭다운 선택지 코드그룹(BUILDER_CODE_GROUPS) — 빌더 페이지 RSC 가 로드해 내려준다
  codeGroups?: CodeGroup[]; // 공통코드 그룹 목록 — CommonCode 바인딩의 선택지 세트 드롭다운
  detail?: MenuDetail; // 상세 섹션 — 주어지면 그 섹션의 자식 컬럼(menu_detail_columns)을 같은 그리드로 셋업한다
  onDirtyChange?: (dirty: boolean) => void; // 미저장 드래프트 유무를 빌더(탭/트리 이탈 경고)로 올린다
}) {
  const router = useRouter();
  const [columns, setColumns] = React.useState<ColumnMeta[] | null>(null);
  const [error, setError] = React.useState(false);
  const detailId = detail?.id;

  const reload = React.useCallback(async (): Promise<ColumnMeta[]> => {
    const meta = await fetchScreenMeta(menu.path);
    // 자식 스코프면 그 섹션의 컬럼만 — 마스터 컬럼과 동형이라 이후 경로가 전부 공유된다.
    const fresh = detailId
      ? (meta.details.find((section) => section.detail.id === detailId)?.columns ?? [])
      : meta.columns;
    setColumns(fresh);
    setError(false);
    return fresh;
  }, [menu.path, detailId]);

  React.useEffect(() => {
    setColumns(null);
    reload().catch(() => setError(true));
  }, [reload]);

  // [저장] — 분류된 변경분을 admin-api 로 영속(부분 실패 격리)하고, 재조회+셸 갱신 후 그 mode 의 서버 진실 행을 돌려준다.
  // 자식 스코프면 같은 흐름으로 상세 컬럼 엔드포인트만 갈아 끼운다(그리드·검증 경로 공유).
  // 라벨 문구는 여기서 안 쓴다 — 용어 키만 영속하고 문구는 용어 관리에서(미등록 키는 ⚠ 폴백으로 보인다).
  const commit = React.useCallback(
    async ({ created, updated, deleted }: CommitPayload): Promise<GridRowEnvelope[]> => {
      let ok = 0;
      let fail = 0;
      // 신규(master 만) — 전체 입력.
      for (const r of created) {
        try {
          if (detailId) await createDetailColumn(detailId, toCreateInput(r.values));
          else await createColumn(menu.id, toCreateInput(r.values));
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      // 변경 — 편집 필드 PATCH.
      for (const r of updated) {
        try {
          const patch = toPatch(r.values, mode);
          if (detailId) await updateDetailColumn(r.serverId as string, patch);
          else await updateColumn(r.serverId as string, patch);
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      // 삭제(master 만).
      for (const r of deleted) {
        try {
          if (detailId) await deleteDetailColumn(r.serverId as string);
          else await deleteColumn(r.serverId as string);
          ok += 1;
        } catch {
          fail += 1;
        }
      }

      // lookup 소스 엔티티 반영 — 그리드셋업(master 스코프)에서 참조를 바꾼 컬럼을, 화면이 엔티티 화면이면
      // 같은 참조로 엔티티 컬럼에도 맞춘다(표시 조인 buildRefSpecs 가 읽는 단일 출처·死메타 재발 방지).
      // 엔티티/컬럼이 없으면 백엔드가 조용히 흘려보낸다(시스템 화면 컬럼=정상 no-op).
      const entityName = mode === 'grid' && !detailId ? entityOfMenu(menu) : null;
      if (entityName) {
        for (const r of updated) {
          try {
            await setEntityColumnRef(entityName, str(r.values.name), {
              refEntity: nullStr(r.values.refEntity),
              refValueField: nullStr(r.values.refValueField),
              refDisplayField: nullStr(r.values.refDisplayField),
            });
          } catch {
            fail += 1;
          }
        }
      }

      const fresh = await reload();
      router.refresh(); // RSC 엔진 화면(/brands 등) 갱신 → 즉시 반영
      if (fail === 0) toast.success(messages.builder.grid.toast.saved);
      else toast.error(messages.builder.grid.toast.savedPartial(ok, fail));
      return buildRows(fresh, mode);
    },
    [menu.id, mode, detailId, reload, router],
  );

  if (error) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p className="text-sm text-muted-foreground">{c.error}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => reload().catch(() => setError(true))}>
          {messages.error.retry}
        </Button>
      </div>
    );
  }
  if (columns === null) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{c.loading}</p>;
  }

  const empty = mode === 'search' ? c.searchEmpty : mode === 'grid' ? c.gridEmpty : c.masterEmpty;
  const nextGridRank = columns.reduce((max, col) => Math.max(max, col.gridRank ?? 0), 0) + 1;
  const nextRank = columns.reduce((max, col) => Math.max(max, col.rank ?? 0), 0) + 1;

  return (
    <Grid
      source="draft"
      columns={columnsFor(mode, codes, codeGroups)}
      initialRows={buildRows(columns, mode)}
      emptyTitle={empty.title}
      emptyBody={empty.body}
      onDirtyChange={onDirtyChange}
      // 파생 탭(조회·그리드셋업)은 컬럼 집합을 안 바꾼다 — 마스터에서만 행 추가/복제/삭제, 저장은 공통.
      buttons={
        mode === 'master'
          ? draftGridButtons('add', 'duplicate', 'delete', 'save')
          : draftGridButtons('save')
      }
      writeContract={{
        commit,
        // 행 드래그 재정렬 — 드롭 시 그 모드의 순위 필드 드래프트에 1..N 재부여(저장으로 영속).
        // master=컬럼 정의 순서(rank)·search=검색 순서·grid=그리드 순서 — 3축 독립.
        reorder: { field: mode === 'master' ? 'rank' : mode === 'search' ? 'searchRank' : 'gridRank' },
        newRow: () => ({ name: '', term: '', description: '', colType: 'string', rank: String(nextRank), searchRank: '', gridRank: String(nextGridRank), gridWidth: '' }),
      }}
    />
  );
}
