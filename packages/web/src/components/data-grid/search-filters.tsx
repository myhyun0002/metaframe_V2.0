'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import { Button } from '@metaframe/web/components/ui/button';
import { fieldType, optionSource, type Option } from '@metaframe/web/lib/grid/field-types';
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

/** 검색칸 자리의 상태 안내 박스 — 로딩·빈·준비 중(점선) / 에러(위험색)를 같은 골격으로 그린다. */
function FilterNotice({ tone, children }: { tone: 'muted' | 'error'; children: React.ReactNode }) {
  return (
    <div
      className={
        tone === 'error'
          ? 'flex h-10 items-center gap-2 rounded-md border border-destructive/50 px-3 text-sm text-destructive'
          : 'flex h-10 items-center gap-2 rounded-md border border-dashed border-input px-3 text-sm text-muted-foreground'
      }
    >
      {children}
    </div>
  );
}

/** 위젯 렌더 한 곳 — 정적(bake-in) 옵션이든 원격 로드 옵션이든 같은 방식으로 def.search 가 그린다. */
function renderWidget(
  filter: SearchFilter,
  drafts: Record<string, string>,
  onChange: (key: string, value: string) => void,
  options: Option[] | undefined,
) {
  return fieldType(filter.widget).search?.render({
    id: filter.keys[0],
    keys: filter.keys,
    values: drafts,
    onChange,
    options,
    placeholder: filter.label,
    lookup: filter.lookup,
  });
}

/**
 * 원격 옵션 검색칸 — 등록된 동적 소스(OptionSource)에서 선택지를 받아 위젯을 그린다.
 * 3상태(§7.5): 로딩(불러오는 중)·빈(소스에 값 없음 안내)·에러(원인+재시도, §7.6). 받으면 정적 옵션과
 * 동일하게 위젯을 렌더한다 — bake-in 경로와 분기 없이 같은 renderWidget 을 쓴다.
 */
function RemoteOptionsField({
  filter,
  drafts,
  onChange,
}: {
  filter: SearchFilter;
  drafts: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  const [state, setState] = React.useState<
    { status: 'loading' } | { status: 'error' } | { status: 'ready'; options: Option[] }
  >({ status: 'loading' });

  const load = React.useCallback(() => {
    const source = optionSource(filter.refName ?? '');
    if (!source) return; // 호출측이 등록 여부를 확인하고 마운트한다 — 사라진 등록은 그대로 로딩 유지 없이 무시
    setState({ status: 'loading' });
    source.load().then(
      (options) => setState({ status: 'ready', options }),
      () => setState({ status: 'error' }),
    );
  }, [filter.refName]);
  React.useEffect(load, [load]);

  if (state.status === 'loading') {
    return <FilterNotice tone="muted">{messages.grid.search.optionsLoading}</FilterNotice>;
  }
  if (state.status === 'error') {
    return (
      <FilterNotice tone="error">
        <span className="min-w-0 flex-1 truncate" title={messages.grid.search.optionsError}>
          {messages.grid.search.optionsError}
        </span>
        <button
          type="button"
          onClick={load}
          className="shrink-0 rounded-sm font-medium underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {messages.grid.search.optionsRetry}
        </button>
      </FilterNotice>
    );
  }
  // 빈 결과 ≠ 에러 — 소스는 살아 있는데 값이 0개인 상태를 중립 톤으로 안내한다(§7.6).
  if (state.options.length === 0) {
    return <FilterNotice tone="muted">{messages.grid.search.optionsEmpty}</FilterNotice>;
  }
  return <>{renderWidget(filter, drafts, onChange, state.options)}</>;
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
  // 위젯 입력 → 드래프트 반영(정적·원격 옵션 경로가 공유하는 단일 onChange).
  const draftChange = React.useCallback(
    (key: string, value: string) => setDrafts((prev) => ({ ...prev, [key]: value })),
    [],
  );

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
    // 검색칸이 많거나(좁은 폭에서 1열로 쌓일 때) 펼쳤을 때 검색폼이 그리드 영역을 잠식하지 않게,
    // 검색 카드를 컨테이너(검색+그리드)의 최대 절반(max-h-50%)으로 캡한다 — 그리드는 항상 절반
    // 이상 확보된다. 카드가 캡에 닿으면 필드 영역만 내부 스크롤되고 더보기/리셋/조회 줄은 항상
    // 보인다(드롭다운/피커는 포털이라 이 스크롤 박스에 잘리지 않는다).
    <div className="flex max-h-[50%] min-h-0 shrink-0 flex-col rounded-[18px] border bg-card p-[22px] shadow-sm">
      {/* overflow-y-auto 는 스크롤 컨테이너라 자식의 박스 밖(포커스 링 ring-offset+ring-2 ≈ 3px)을 잘라낸다.
          p-1(4px) 안쪽 여백으로 입력칸 포커스 링이 잘리지 않을 자리를 확보한다(가장자리 필드도 링이 온전히 보인다). */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-1 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((filter) => (
          <div key={filter.name} className="flex flex-col gap-1">
            {/* id 는 multiSelect 등 단일 컨트롤이 없는 위젯이 role="group" aria-labelledby 로 가리키는 대상.
                htmlFor 는 단일 컨트롤(text/select/date/number)일 때 클릭 포커스를 연결한다. */}
            <label
              id={`${filter.keys[0]}-label`}
              htmlFor={filter.keys[0]}
              // pl-3 = 입력칸 가로 안쪽 패딩(px-3)과 같은 들여쓰기 — 라벨 글자가 입력칸 콘텐츠 시작선에
              // 맞춰 살짝 오른쪽에서 시작한다(박스 왼쪽 테두리에 딱 붙지 않게).
              className="pl-3 type-label text-muted-foreground"
              title={filter.hint}
            >
              {labelFor(filter)}
            </label>
            {/* 입력 위젯 — 타입 def 가 그린다. 다중 키(between 류)는 def 가 키별 값/onChange 를 자체 배선.
                정적(bake-in) 옵션이 없는 바인딩은 등록된 동적 소스(OptionSource)면 원격 로드로 그리고,
                미등록이면 침묵 대신 준비 중 안내를 그린다. */}
            {filter.options === undefined && filter.refName !== null && optionSource(filter.refName) ? (
              <RemoteOptionsField filter={filter} drafts={drafts} onChange={draftChange} />
            ) : filter.pending ? (
              <FilterNotice tone="muted">{messages.grid.search.pendingSource}</FilterNotice>
            ) : (
              renderWidget(filter, drafts, draftChange, filter.options)
            )}
            {/* range/dateRange 입력 위반(min>max·NaN) — 무음 빈결과 대신 무엇이 왜·어떻게(§7.6) */}
            {issues[filter.name] && (
              <p role="alert" className="pl-3 type-label text-destructive">
                {issues[filter.name]}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 flex shrink-0 items-center justify-between gap-2">
        {/* 더보기/접기 — 검색칸이 기본 노출 개수를 넘을 때만 */}
        <div>
          {collapsible && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="rounded-sm type-meta text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          {/* 조회 — solid 포인트 + 표면을 스치는 빛(sheen) 반복(시안). 호버 lift/그림자는 default variant 가 가짐. */}
          <Button
            type="button"
            variant="default"
            size="sm"
            className="relative overflow-hidden"
            onClick={applyNow}
          >
            <Search className="h-4 w-4" />
            {messages.grid.search.apply}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-0 w-2/5 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-[sheen_3.6s_ease-in-out_infinite]"
            />
          </Button>
        </div>
      </div>
    </div>
  );
}
