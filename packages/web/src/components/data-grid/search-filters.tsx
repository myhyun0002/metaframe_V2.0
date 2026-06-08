'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import { Button } from '@metaframe/web/components/ui/button';
import { fieldType } from '@metaframe/web/lib/grid/field-types';
import { rangeIssue } from '@metaframe/web/lib/grid/range-validation';
import { clearedPatchValue, resetPatch } from '@metaframe/web/lib/grid/search-init';
import { messages } from '@metaframe/web/lib/messages';
import type { SearchFilter } from '@metaframe/web/lib/grid/columns';

/**
 * 메타 주도 컬럼별 검색 폼 영역 — 검색 가능한 컬럼마다 그 term(무엇을 검색하는지)을 단 입력칸을 그린다.
 *
 * 역할: 단일 검색창 대신, menu_columns 의 search_rank 순으로 컬럼별 입력칸을 카드형 폼 영역에 띄운다.
 * 입력 위젯은 필터의 widget 키로 필드 타입 레지스트리의 def.search 가 그린다(타입 분기 없음). 각 입력은
 * 그 컬럼의 URL 키(들)(brandName·searchVolume_gte 등)에 묶이고, 타이핑 시 300ms 디바운스로 자동
 * 적용(서버 재조회)된다. 폼 영역 우측의 조회(즉시 적용)·리셋(전체 비움)은 메타가 아니라 모든 그리드에
 * 내장된 기능이다. 검색칸이 기본 노출 개수를 넘으면 더보기/접기로 접는다.
 * 운영: 조회는 디바운스를 기다리지 않고 현재 입력을 곧장 URL(=서버 쿼리)에 반영한다(force-apply).
 */
const DEBOUNCE_MS = 300;
// 기본으로 펼쳐 보일 검색칸 수 — 초과분은 더보기로 접는다. 나중 메타화 대비해 상수 한 곳에 둔다.
const DEFAULT_VISIBLE_FILTERS = 3;

/** gte/lte 위젯은 라벨에 하한·상한 의미를 덧붙여 무엇을 거르는지 분명히 한다. */
function labelFor(filter: SearchFilter): string {
  if (filter.op === 'gte') return messages.grid.search.gteLabel(filter.label);
  if (filter.op === 'lte') return messages.grid.search.lteLabel(filter.label);
  return filter.label;
}

export function SearchFilters({
  filters,
  values,
  onApply,
  onApplyResetSort,
}: {
  filters: SearchFilter[];
  values: Record<string, string>; // 확정된(URL) 값 — 키=URL 키
  onApply: (patch: Record<string, string | null>) => void; // 자동 디바운스 — 필터만 반영(정렬 유지)
  onApplyResetSort: (patch: Record<string, string | null>) => void; // 명시적 조회·리셋 — 정렬을 화면 기본으로 초기화
}) {
  // 한 컬럼이 URL 키 1~2개를 가진다(between 류=2키) — 디바운스·조회·리셋은 전체 키를 다룬다.
  const allKeys = filters.flatMap((f) => f.keys);
  // 비운 칸의 patch 값 결정에 그 키가 속한 필터(초기값 보유 여부)가 필요하다 — 키→필터 룩업.
  const filterByKey = React.useMemo(() => {
    const map: Record<string, SearchFilter> = {};
    for (const f of filters) for (const key of f.keys) map[key] = f;
    return map;
  }, [filters]);

  // 로컬 드래프트(키별). URL 값이 외부에서 바뀌면(뒤로가기 등) 맞춘다.
  const [drafts, setDrafts] = React.useState<Record<string, string>>(() => ({ ...values }));
  React.useEffect(() => {
    setDrafts({ ...values });
  }, [values]);

  // 더보기/접기: 기본 앞 DEFAULT_VISIBLE_FILTERS 개만. 단, 숨김칸에 활성값이 있으면 펼친 채 시작한다.
  const collapsible = filters.length > DEFAULT_VISIBLE_FILTERS;
  const [expanded, setExpanded] = React.useState(() =>
    filters.slice(DEFAULT_VISIBLE_FILTERS).some((f) => f.keys.some((key) => (values[key] ?? '') !== '')),
  );
  const visible = collapsible && !expanded ? filters.slice(0, DEFAULT_VISIBLE_FILTERS) : filters;

  // range/dateRange 칸별 검증(min>max·NaN) — 위반 메시지는 칸 아래 인라인, 위반 칸의 키는 적용 보류한다.
  const issues = React.useMemo<Record<string, string | null>>(() => {
    const out: Record<string, string | null> = {};
    for (const f of filters) out[f.name] = rangeIssue(f, drafts);
    return out;
  }, [filters, drafts]);
  // 위반 range 가 만든 URL 키 — 디바운스·조회에서 제외해 무음 빈결과를 막는다(사용자는 인라인 안내를 본다).
  const blockedKeys = React.useMemo(() => {
    const set = new Set<string>();
    for (const f of filters) if (issues[f.name]) f.keys.forEach((k) => set.add(k));
    return set;
  }, [filters, issues]);

  // 드래프트가 확정값과 다르면 디바운스 후 바뀐 키만 모아 한 번에 적용(자동 검색·서버 재조회).
  // 위반 range 의 키는 건너뛴다 — 잘못된 값으로 빈결과를 내지 않게(대신 인라인 안내).
  React.useEffect(() => {
    const patch: Record<string, string | null> = {};
    for (const key of allKeys) {
      if (blockedKeys.has(key)) continue;
      const draft = drafts[key] ?? '';
      // 비운 칸은 clearedPatchValue 로 — 초기값 있는 칸은 명시 빈(''), 없으면 키 제거(null).
      if (draft !== (values[key] ?? '')) patch[key] = draft || clearedPatchValue(filterByKey[key], key);
    }
    if (Object.keys(patch).length === 0) return;
    const timer = setTimeout(() => onApply(patch), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [drafts, values, allKeys, filterByKey, blockedKeys, onApply]);

  // 조회: 디바운스를 기다리지 않고 현재 드래프트 전체를 즉시 적용하고, 정렬을 화면 기본으로 되돌린다.
  // 위반 range 의 키는 제외한다(인라인 안내로 무엇이 왜·어떻게를 보인다).
  function applyNow() {
    const patch: Record<string, string | null> = {};
    for (const key of allKeys) {
      if (blockedKeys.has(key)) continue;
      patch[key] = drafts[key] || clearedPatchValue(filterByKey[key], key);
    }
    onApplyResetSort(patch);
  }

  // 리셋: 검색을 화면 기본으로 되돌린다 — 초기값(searchInitVal) 있는 칸은 그 값, 그 외는 빈칸으로.
  // 정렬도 화면 기본으로 되돌린다. drafts 는 즉시 기본값으로 보이고, URL 갱신 후 values 추종으로 재동기화된다.
  function reset() {
    const patch = resetPatch(filters);
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(patch)) if (value !== null) next[key] = value;
    setDrafts(next);
    onApplyResetSort(patch);
  }

  if (filters.length === 0) return null; // 검색칸이 없으면 폼 영역도 없다

  return (
    <div className="shrink-0 rounded-lg border bg-muted/30 p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((filter) => (
          <div key={filter.name} className="flex flex-col gap-1">
            {/* id 는 multiSelect 등 단일 컨트롤이 없는 위젯이 role="group" aria-labelledby 로 가리키는 대상.
                htmlFor 는 단일 컨트롤(text/select/date/number)일 때 클릭 포커스를 연결한다. */}
            <label
              id={`${filter.keys[0]}-label`}
              htmlFor={filter.keys[0]}
              className="text-xs font-medium text-muted-foreground"
            >
              {labelFor(filter)}
            </label>
            {/* 입력 위젯 — 타입 def 가 그린다. 다중 키(between 류)는 def 가 키별 값/onChange 를 자체 배선.
                옵션 소스 미연결(동적 ref_* 등) 칸은 침묵 대신 준비 중 안내를 그린다. */}
            {filter.pending ? (
              <div className="flex h-10 items-center rounded-md border border-dashed border-input px-3 text-sm text-muted-foreground">
                {messages.grid.search.pendingSource}
              </div>
            ) : (
              fieldType(filter.widget).search?.render({
                id: filter.keys[0],
                keys: filter.keys,
                values: drafts,
                onChange: (key, value) => setDrafts((prev) => ({ ...prev, [key]: value })),
                options: filter.options,
                placeholder: filter.label,
              })
            )}
            {/* range/dateRange 입력 위반(min>max·NaN) — 무음 빈결과 대신 무엇이 왜·어떻게(§7.6) */}
            {issues[filter.name] && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {issues[filter.name]}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        {/* 더보기/접기 — 검색칸이 기본 노출 개수를 넘을 때만 */}
        <div>
          {collapsible && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {expanded
                ? messages.grid.search.less
                : messages.grid.search.more(filters.length - DEFAULT_VISIBLE_FILTERS)}
            </button>
          )}
        </div>
        {/* 조회(즉시 적용)·리셋(전체 비움) — 폼 영역 내장 */}
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={reset}>
            {messages.grid.search.reset}
          </Button>
          <Button type="button" variant="default" size="sm" onClick={applyNow}>
            <Search className="h-4 w-4" />
            {messages.grid.search.apply}
          </Button>
        </div>
      </div>
    </div>
  );
}
