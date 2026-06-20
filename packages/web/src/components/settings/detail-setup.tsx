'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@metaframe/web/components/ui/select';
import { Input } from '@metaframe/web/components/ui/input';
import { Grid, makeRow } from '@metaframe/web/components/data-grid/grid';
import { useUnsavedGuard } from '@metaframe/web/components/data-grid/unsaved-guard';
import { ButtonSetup } from '@metaframe/web/components/settings/button-setup';
import { ColumnSetup } from '@metaframe/web/components/settings/column-setup';
import { CODE_GROUP } from '@metaframe/web/components/settings/builder-codes';
import { Field } from '@metaframe/web/components/settings/form-kit';
import {
  createDetail,
  deleteDetail,
  fetchScreenMeta,
  updateDetail,
  updateMenu,
  type DetailInput,
} from '@metaframe/web/lib/admin-api';
import { draftGridButtons } from '@metaframe/web/lib/grid/buttons';
import type { CellValue } from '@metaframe/web/lib/grid/field-types';
import type { CommitPayload, GridColumn, GridRowEnvelope, RowValues } from '@metaframe/web/lib/grid/types';
import type { CodeGroup, CodeMap, Menu, ScreenDetail } from '@metaframe/web/lib/api';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 상세 탭 — 선택한 화면(SCREEN)의 master-detail 메타를 편집하는 빌더 화면.
 *
 * 역할: ① 배치(menus.detail_layout)를 VIEW_LAYOUT 공통코드 드롭다운으로 즉시 저장하고
 *  ② 상세 섹션(menu_details)을 인라인 편집 그리드로 CRUD 하며 ③ 저장된 섹션을 골라 자식
 *  컬럼/조회/그리드/버튼을 상위 셋업 탭과 4탭 동형으로 셋업한다 — 기존 컬럼셋업·버튼셋업
 *  재사용(자식 전용 셋업 화면 없음 — §3.5).
 * 운영: 섹션 행을 저장하면 그 화면이 master-detail 로 동작한다(엔진은 details[] 유무만 본다).
 *  자식 컬럼의 CommonCode 바인딩(refType/refName)은 '자식 그리드' 서브탭에서 입력한다.
 */

const t = messages.builder.details;
const te = t.errors;
const nameRe = /^[A-Za-z][A-Za-z0-9_]*$/;

const str = (v: CellValue): string => (typeof v === 'string' ? v.trim() : '');
const nullStr = (v: CellValue): string | null => (str(v) === '' ? null : str(v));

// Radix Select 는 빈 문자열 value 금지 — '없음' 선택지는 센티널로 표현한다(menu-form 과 동일 규약).
const NONE_VALUE = '__none__';

function validateName(value: CellValue, row: GridRowEnvelope, siblings: GridRowEnvelope[]): string | null {
  const v = str(value);
  if (!v) return te.nameRequired;
  if (!nameRe.test(v)) return te.namePattern;
  if (siblings.some((s) => s.clientId !== row.clientId && str(s.values.name) === v)) return te.nameDuplicate;
  return null;
}

// 섹션 그리드 컬럼 — 엔진이 소비하는 핵심 계약 필드만(name·조회/저장 URL·마스터 키·데이터 속성).
function sectionColumns(): GridColumn[] {
  const f = t.fields;
  return [
    { key: 'name', header: f.name, hint: f.nameHint, editor: 'key', width: 150, align: 'left', validate: validateName },
    { key: 'searchUrl', header: f.searchUrl, hint: f.searchUrlHint, editor: 'text', width: 200, align: 'left' },
    { key: 'masterField', header: f.masterField, hint: f.masterFieldHint, editor: 'text', width: 130, align: 'left' },
    { key: 'saveUrl', header: f.saveUrl, hint: f.saveUrlHint, editor: 'text', width: 200, align: 'left' },
    { key: 'dataProp', header: f.dataProp, hint: f.dataPropHint, editor: 'text', width: 130, align: 'left' },
  ];
}

function toRow(section: ScreenDetail): GridRowEnvelope {
  const d = section.detail;
  return makeRow(
    {
      name: d.name,
      searchUrl: d.searchUrl ?? '',
      masterField: d.masterField ?? '',
      saveUrl: d.saveUrl ?? '',
      dataProp: d.dataProp ?? '',
    },
    d.id,
  );
}

// 섹션은 name asc — 화면 메타 조립의 결정적 정렬과 같은 순서로 보인다.
function buildRows(details: ScreenDetail[]): GridRowEnvelope[] {
  return [...details].sort((a, b) => a.detail.name.localeCompare(b.detail.name)).map(toRow);
}

function toInput(values: RowValues): DetailInput {
  return {
    name: str(values.name),
    searchUrl: nullStr(values.searchUrl),
    masterField: nullStr(values.masterField),
    saveUrl: nullStr(values.saveUrl),
    dataProp: nullStr(values.dataProp),
  };
}

/** 자식 셋업 서브탭 키 — 상위 셋업 탭과 4탭 동형: 컬럼(전체)/조회(검색)/그리드(표시·바인딩)/버튼. */
type SubTab = 'columns' | 'search' | 'grid' | 'buttons';

export function DetailSetup({
  menu,
  codes,
  codeGroups = [],
  onDirtyChange,
}: {
  menu: Menu;
  codes: CodeMap; // 셋업 드롭다운 코드그룹(VIEW_LAYOUT 포함) — 빌더 페이지 RSC 가 로드해 내려준다
  codeGroups?: CodeGroup[]; // 공통코드 그룹 목록 — 자식 셋업 CommonCode 바인딩 드롭다운
  onDirtyChange?: (dirty: boolean) => void; // 미저장 드래프트 유무를 빌더(탭/트리 이탈 경고)로 올린다
}) {
  const router = useRouter();
  const [details, setDetails] = React.useState<ScreenDetail[] | null>(null);
  const [error, setError] = React.useState(false);
  // 배치 선택값 — 저장 실패 시 원복할 수 있게 로컬로 든다(''=미지정).
  const [layout, setLayout] = React.useState(menu.detailLayout ?? '');
  // 분리 비율 입력값(문자열·''=미지정/기본 50). 저장 실패 시 원복할 수 있게 직전 저장값을 따로 든다.
  const [ratio, setRatio] = React.useState(menu.splitRatio == null ? '' : String(menu.splitRatio));
  const savedRatio = React.useRef(menu.splitRatio == null ? '' : String(menu.splitRatio));
  const [sectionId, setSectionId] = React.useState('');
  const [subTab, setSubTab] = React.useState<SubTab>('columns');

  // 이 탭 안의 그리드(섹션·자식 셋업)별 dirty 를 모아 상위에 합산 보고한다 — 한 그리드의 false 가
  // 다른 그리드의 미저장 드래프트를 덮지 않게(키별 집계).
  const dirtyMap = React.useRef<Record<string, boolean>>({});
  const reportDirty = React.useCallback(
    (key: string) => (dirty: boolean) => {
      dirtyMap.current[key] = dirty;
      onDirtyChange?.(Object.values(dirtyMap.current).some(Boolean));
    },
    [onDirtyChange],
  );
  // 서브탭·섹션 전환 시 자식 셋업 그리드의 미저장 드래프트를 확인받는다(상위 탭 가드와 같은 UX).
  const { requestLeave, dialog: leaveDialog } = useUnsavedGuard(() => !!dirtyMap.current.child);

  const reload = React.useCallback(async (): Promise<ScreenDetail[]> => {
    const meta = await fetchScreenMeta(menu.path);
    setDetails(meta.details);
    setError(false);
    return meta.details;
  }, [menu.path]);

  React.useEffect(() => {
    setDetails(null);
    reload().catch(() => setError(true));
  }, [reload]);

  // 배치 변경 — 즉시 PATCH(menus.detail_layout). 실패하면 선택을 원복하고 알린다(§7.6).
  async function changeLayout(value: string) {
    const next = value === NONE_VALUE ? '' : value;
    const prev = layout;
    setLayout(next);
    try {
      await updateMenu(menu.id, { detailLayout: next || null });
      toast.success(t.layoutSaved);
      router.refresh(); // 엔진 화면 배치 즉시 반영
    } catch {
      setLayout(prev);
      toast.error(t.layoutFailed);
    }
  }

  // 분리 비율 커밋(blur·Enter) — 직전 저장값과 같으면 아무것도 안 한다. 빈값=기본(null)으로 저장.
  // 형식 위반(1~99 밖)은 입력을 직전 저장값으로 원복하고 알린다(死박스 대신 즉시 안내·§7.6).
  async function commitRatio() {
    const raw = ratio.trim();
    if (raw === savedRatio.current) return; // 변화 없음
    if (raw !== '' && !/^\d+$/.test(raw)) {
      setRatio(savedRatio.current);
      toast.error(t.splitRatioInvalid);
      return;
    }
    const value = raw === '' ? null : Number(raw);
    if (value !== null && (value < 1 || value > 99)) {
      setRatio(savedRatio.current);
      toast.error(t.splitRatioInvalid);
      return;
    }
    const normalized = value === null ? '' : String(value);
    setRatio(normalized);
    try {
      await updateMenu(menu.id, { splitRatio: value });
      savedRatio.current = normalized;
      toast.success(t.splitRatioSaved);
      router.refresh(); // 엔진 화면 비율 즉시 반영
    } catch {
      setRatio(savedRatio.current);
      toast.error(t.splitRatioFailed);
    }
  }

  // 섹션 그리드 [저장] — per-row CRUD(부분 실패 격리) 후 재조회·셸 갱신(컬럼셋업과 같은 흐름).
  const commit = React.useCallback(
    async ({ created, updated, deleted }: CommitPayload): Promise<GridRowEnvelope[]> => {
      let ok = 0;
      let fail = 0;
      for (const r of created) {
        try {
          await createDetail(menu.id, toInput(r.values));
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      for (const r of updated) {
        try {
          const { name: _name, ...patch } = toInput(r.values);
          await updateDetail(r.serverId as string, patch);
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      for (const r of deleted) {
        try {
          await deleteDetail(r.serverId as string);
          ok += 1;
        } catch {
          fail += 1;
        }
      }

      const fresh = await reload();
      router.refresh();
      if (fail === 0) toast.success(messages.builder.grid.toast.saved);
      else toast.error(messages.builder.grid.toast.savedPartial(ok, fail));
      return buildRows(fresh);
    },
    [menu.id, reload, router],
  );

  if (error) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p className="text-sm text-muted-foreground">{t.error}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => reload().catch(() => setError(true))}>
          {messages.error.retry}
        </Button>
      </div>
    );
  }
  if (details === null) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{t.loading}</p>;
  }

  const selected = details.find((section) => section.detail.id === sectionId) ?? null;
  const layoutOptions = codes[CODE_GROUP.viewLayout] ?? [];
  const subTabs: { key: SubTab; label: string }[] = [
    { key: 'columns', label: t.subTabs.columns },
    { key: 'search', label: t.subTabs.search },
    { key: 'grid', label: t.subTabs.grid },
    { key: 'buttons', label: t.subTabs.buttons },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-auto p-1">
      {leaveDialog}

      {/* 배치(detail_layout)·분리 비율(split_ratio) — 둘 다 고르거나 입력하면 즉시 PATCH 저장 */}
      <div className="flex shrink-0 flex-wrap items-start gap-4">
        <div className="w-56">
          <Field label={t.layout} htmlFor="detail-layout" hint={t.layoutHint}>
            <Select value={layout === '' ? NONE_VALUE : layout} onValueChange={(v) => void changeLayout(v)}>
              <SelectTrigger id="detail-layout">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE_VALUE}>{t.layoutNone}</SelectItem>
                {layoutOptions.map((code) => (
                  <SelectItem key={code.name} value={code.name}>
                    {code.description}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <div className="w-40">
          <Field label={t.splitRatio} htmlFor="detail-split-ratio" hint={t.splitRatioHint}>
            <Input
              id="detail-split-ratio"
              type="number"
              min={1}
              max={99}
              inputMode="numeric"
              placeholder="50"
              value={ratio}
              onChange={(e) => setRatio(e.target.value)}
              onBlur={() => void commitRatio()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
          </Field>
        </div>
      </div>

      {/* 상세 섹션(menu_details) 인라인 편집 그리드 */}
      <div className="min-h-[16rem] shrink-0">
        <Grid
          source="draft"
          columns={sectionColumns()}
          initialRows={buildRows(details)}
          emptyTitle={t.emptyState.title}
          emptyBody={t.emptyState.body}
          onDirtyChange={reportDirty('sections')}
          buttons={draftGridButtons('add', 'delete', 'save')}
          writeContract={{
            commit,
            newRow: () => ({ name: '', searchUrl: '', masterField: '', saveUrl: '', dataProp: '' }),
          }}
        />
      </div>

      {/* 자식 컬럼/버튼 셋업 — 저장된 섹션을 골라 기존 셋업 그리드를 재사용한다 */}
      <div className="shrink-0 border-t pt-4">
        <div className="max-w-xs">
          <Field label={t.pickSection} htmlFor="detail-section" hint={t.pickSectionHint}>
            <Select
              value={sectionId === '' ? NONE_VALUE : sectionId}
              onValueChange={(v) =>
                requestLeave(() => {
                  reportDirty('child')(false);
                  setSectionId(v === NONE_VALUE ? '' : v);
                })
              }
            >
              <SelectTrigger id="detail-section">
                <SelectValue placeholder={t.pickSectionNone} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE_VALUE}>{t.pickSectionNone}</SelectItem>
                {details.map((section) => (
                  <SelectItem key={section.detail.id} value={section.detail.id}>
                    {section.detail.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        {selected && (
          <div className="mt-4">
            <div className="mb-3 flex gap-1 border-b">
              {subTabs.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    key !== subTab &&
                    requestLeave(() => {
                      reportDirty('child')(false);
                      setSubTab(key);
                    })
                  }
                  aria-current={subTab === key ? 'page' : undefined}
                  className={cn(
                    'border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                    subTab === key
                      ? 'border-primary text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            {/* 섹션·서브탭마다 key 로 remount(서버 진실 1회 조회 — 상위 셋업 탭과 같은 규약) */}
            <div className="min-h-[16rem]">
              {subTab === 'columns' ? (
                <ColumnSetup
                  key={`detail-${selected.detail.id}-columns`}
                  menu={menu}
                  mode="master"
                  codes={codes}
                  codeGroups={codeGroups}
                  detail={selected.detail}
                  onDirtyChange={reportDirty('child')}
                />
              ) : subTab === 'search' ? (
                <ColumnSetup
                  key={`detail-${selected.detail.id}-search`}
                  menu={menu}
                  mode="search"
                  codes={codes}
                  codeGroups={codeGroups}
                  detail={selected.detail}
                  onDirtyChange={reportDirty('child')}
                />
              ) : subTab === 'grid' ? (
                <ColumnSetup
                  key={`detail-${selected.detail.id}-grid`}
                  menu={menu}
                  mode="grid"
                  codes={codes}
                  codeGroups={codeGroups}
                  detail={selected.detail}
                  onDirtyChange={reportDirty('child')}
                />
              ) : (
                <ButtonSetup
                  key={`detail-${selected.detail.id}-buttons`}
                  menu={menu}
                  detail={selected.detail}
                  codes={codes}
                  onDirtyChange={reportDirty('child')}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
