'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Grid, makeRow } from '@metaframe/web/components/data-grid/grid';
import {
  createButton,
  createDetailButton,
  deleteButton,
  deleteDetailButton,
  fetchScreenMeta,
  updateButton,
  updateDetailButton,
  type ButtonInput,
  type DetailButtonInput,
} from '@metaframe/web/lib/admin-api';
import { draftGridButtons, hasHandler } from '@metaframe/web/lib/grid/buttons';
import { CODE_GROUP, codeOptions } from '@metaframe/web/components/settings/builder-codes';
import type { CellValue } from '@metaframe/web/lib/grid/field-types';
import type { CommitPayload, GridColumn, GridRowEnvelope, RowValues } from '@metaframe/web/lib/grid/types';
import type { CodeMap, Menu, MenuButton, MenuDetail, MenuDetailButton } from '@metaframe/web/lib/api';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 버튼셋업 — 선택한 화면(SCREEN) 메뉴의 menu_buttons 를 인라인 편집 그리드로 편집하는 화면.
 *
 * 역할: 화면의 액션 버튼을 한 그리드에 펴 놓고 name(키)·용어 키·동작·위치(4분면)·스타일·아이콘·순서를
 *  편집한다. 위치 선택지는 공통코드 그룹 BUTTON_POSITION(DB)에서 온다. 저장 시 admin-api per-row
 *  create/update/delete 로 영속하고, 재조회+router.refresh() 로 그 화면 4분면 버튼 바에 즉시 반영한다
 *  (신규 백엔드 0). 표시 문구는 여기서 다루지 않는다 — 용어 키(term ?? button.{name})로만 가리키고
 *  실제 문구는 용어 관리에서 고친다.
 *  상세 섹션(detail prop)이 주어지면 그 섹션의 자식 버튼(menu_detail_buttons — 마스터 동형 + logic)을
 *  같은 그리드로 셋업한다(엔드포인트만 상세 경로).
 * 운영: 동작·스타일 선택지는 공통코드 DB 그룹(BUTTON_ACTION·BUTTON_STYLE)에서 오고, 동작은 프론트
 *  핸들러가 등록된 코드값만 노출한다(눌러도 안 되는 버튼 차단 — 목록=DB·게이트=코드). 아이콘은
 *  lucide 전체 검색 피커(선택지 메타 불요).
 */

const b = messages.builder.buttons;
const be = b.errors;
const nameRe = /^[A-Za-z][A-Za-z0-9_]*$/;

const str = (v: CellValue): string => (typeof v === 'string' ? v.trim() : '');
const nullStr = (v: CellValue): string | null => (str(v) === '' ? null : str(v));

// 용어 키 형식 — {category}.{name}(컬럼셋업과 같은 규약·백엔드 용어 PUT 경로와 동일).
const termKeyRe = /^(menu|label|button)\.[A-Za-z][A-Za-z0-9_.]*$/;

function validateName(value: CellValue, row: GridRowEnvelope, siblings: GridRowEnvelope[]): string | null {
  const v = str(value);
  if (!v) return be.nameRequired;
  if (!nameRe.test(v)) return be.namePattern;
  if (siblings.some((s) => s.clientId !== row.clientId && str(s.values.name) === v)) return be.nameDuplicate;
  return null;
}
// 용어 키는 비우면 관례 키 파생이라 OK, 적으면 키 형식이어야 한다(컬럼셋업과 동일 문구).
const validateTermKey = (value: CellValue): string | null =>
  str(value) === '' || termKeyRe.test(str(value)) ? null : messages.builder.columns.errors.termKeyPattern;
const validateRank = (value: CellValue): string | null =>
  str(value) !== '' && /^\d+$/.test(str(value)) ? null : messages.builder.columns.errors.intInvalid;

// 동작 선택지 — 목록은 BUTTON_ACTION(DB)·노출은 핸들러 게이트 통과분만(동작 없는 버튼 차단).
const actionOptions = (codes: CodeMap) =>
  codeOptions(codes, CODE_GROUP.buttonAction).filter((o) => hasHandler(o.value));

/**
 * 버튼 편집 그리드 컬럼 — 마스터·자식이 같은 모양을 쓰고(§3.10 일관성), 자식만 로직 키 칼럼을 더 가진다.
 * 동작·위치·스타일·아이콘 선택지는 공통코드 그룹의 한국어 description 으로 그린다(A2 빌더 DB화 패턴).
 */
function editColumns(codes: CodeMap, withLogic: boolean): GridColumn[] {
  const f = b.fields;
  return [
    { key: 'name', header: f.name, hint: f.nameHint, editor: 'key', width: 150, align: 'left', validate: validateName },
    { key: 'term', header: f.term, hint: f.termHint, editor: 'text', width: 150, align: 'left', validate: validateTermKey },
    { key: 'action', header: f.action, hint: f.actionHint, editor: 'select', width: 150, options: actionOptions(codes) },
    { key: 'position', header: f.position, hint: f.positionHint, editor: 'select', width: 140, options: codeOptions(codes, CODE_GROUP.buttonPosition) },
    { key: 'style', header: f.style, editor: 'select', width: 130, options: codeOptions(codes, CODE_GROUP.buttonStyle) },
    // 아이콘은 lucide 전체 검색 피커(icon-combo) — 선택지 메타 불요(카탈로그가 곧 데이터).
    { key: 'icon', header: f.icon, editor: 'icon-combo', width: 150 },
    { key: 'rank', header: f.rank, editor: 'number', width: 100, align: 'center', validate: validateRank },
    ...(withLogic
      ? [{ key: 'logic', header: f.logic, hint: f.logicHint, editor: 'text', width: 160, align: 'left' } as GridColumn]
      : []),
  ];
}

/** 마스터/자식 버튼 → 그리드 행. 공통 필드는 동형이고 자식만 logic 을 더 갖는다. */
function toRow(btn: MenuButton | MenuDetailButton): GridRowEnvelope {
  return makeRow(
    {
      name: btn.name,
      term: btn.term ?? '',
      action: btn.action,
      position: btn.position,
      style: btn.style,
      icon: btn.icon ?? '',
      rank: String(btn.rank),
      ...('logic' in btn ? { logic: btn.logic ?? '' } : {}),
    },
    btn.id,
  );
}

/** 표시 순서 — 화면 메타 조립과 같은 rank asc·name asc. */
function buildRows(buttons: Array<MenuButton | MenuDetailButton>): GridRowEnvelope[] {
  return [...buttons]
    .sort((a, b2) => (a.rank !== b2.rank ? a.rank - b2.rank : a.name.localeCompare(b2.name)))
    .map(toRow);
}

function toInput(values: RowValues): ButtonInput {
  return {
    name: str(values.name),
    term: nullStr(values.term),
    action: str(values.action),
    position: str(values.position) as ButtonInput['position'],
    style: str(values.style),
    icon: str(values.icon) === '' ? null : str(values.icon),
    rank: Number(str(values.rank)) || 0,
  };
}

function toDetailInput(values: RowValues): DetailButtonInput {
  return {
    ...toInput(values),
    logic: str(values.logic) === '' ? null : str(values.logic),
  };
}

export function ButtonSetup({
  menu,
  detail,
  codes,
  onDirtyChange,
}: {
  menu: Menu;
  detail?: MenuDetail; // 상세 섹션 — 주어지면 그 섹션의 자식 버튼(menu_detail_buttons)을 같은 그리드로 셋업한다
  codes: CodeMap; // 셋업 드롭다운 선택지(공통코드 — 위치 BUTTON_POSITION)
  onDirtyChange?: (dirty: boolean) => void; // 미저장 드래프트 유무를 빌더(탭/트리 이탈 경고)로 올린다
}) {
  const router = useRouter();
  const detailId = detail?.id;
  const [rows, setRows] = React.useState<GridRowEnvelope[] | null>(null);
  const [nextRank, setNextRank] = React.useState(0);
  const [error, setError] = React.useState(false);
  // 새 행의 기본 동작 — DB 목록(핸들러 게이트 통과분)의 첫 코드값.
  const defaultAction = actionOptions(codes)[0]?.value ?? 'export';

  const reload = React.useCallback(async (): Promise<GridRowEnvelope[]> => {
    const meta = await fetchScreenMeta(menu.path);
    // 마스터/자식은 형상이 동형이라 같은 행 변환을 쓴다 — 소스 목록만 다르다.
    const buttons = detailId
      ? (meta.details.find((section) => section.detail.id === detailId)?.buttons ?? [])
      : meta.buttons;
    setNextRank(buttons.reduce((max, btn) => Math.max(max, btn.rank), 0) + 1);
    const built = buildRows(buttons);
    setRows(built);
    setError(false);
    return built;
  }, [menu.path, detailId]);

  React.useEffect(() => {
    setRows(null);
    reload().catch(() => setError(true));
  }, [reload]);

  const commit = React.useCallback(
    async ({ created, updated, deleted }: CommitPayload): Promise<GridRowEnvelope[]> => {
      let ok = 0;
      let fail = 0;
      // 표시 문구는 영속하지 않는다 — 용어 키만 메타로 저장하고 문구는 용어 관리에서(컬럼셋업 동형).
      for (const r of created) {
        try {
          if (detailId) await createDetailButton(detailId, toDetailInput(r.values));
          else await createButton(menu.id, toInput(r.values));
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      for (const r of updated) {
        try {
          if (detailId) {
            const { name: _name, ...patch } = toDetailInput(r.values);
            await updateDetailButton(r.serverId as string, patch);
          } else {
            const { name: _name, ...patch } = toInput(r.values);
            await updateButton(r.serverId as string, patch);
          }
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      for (const r of deleted) {
        try {
          if (detailId) await deleteDetailButton(r.serverId as string);
          else await deleteButton(r.serverId as string);
          ok += 1;
        } catch {
          fail += 1;
        }
      }

      const fresh = await reload();
      router.refresh();
      if (fail === 0) toast.success(messages.builder.grid.toast.saved);
      else toast.error(messages.builder.grid.toast.savedPartial(ok, fail));
      return fresh;
    },
    [menu.id, detailId, reload, router],
  );

  if (error) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p className="text-sm text-muted-foreground">{b.error}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => reload().catch(() => setError(true))}>
          {messages.error.retry}
        </Button>
      </div>
    );
  }
  if (rows === null) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{b.loading}</p>;
  }

  return (
    <Grid
      source="draft"
      columns={editColumns(codes, !!detailId)}
      initialRows={rows}
      emptyTitle={b.emptyState.title}
      emptyBody={b.emptyState.body}
      onDirtyChange={onDirtyChange}
      buttons={draftGridButtons('add', 'duplicate', 'delete', 'save')}
      writeContract={{
        commit,
        newRow: (): RowValues => ({
          name: '',
          term: '',
          action: defaultAction,
          position: 'top-left',
          style: 'default',
          icon: '',
          rank: String(nextRank),
          ...(detailId ? { logic: '' } : {}),
        }),
      }}
    />
  );
}
