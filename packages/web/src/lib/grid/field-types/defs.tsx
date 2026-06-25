import * as React from 'react';
import { CalendarIcon, Play, Search, Square } from 'lucide-react';
import { Badge } from '@metaframe/web/components/ui/badge';
import { DynamicIcon, useLucideCatalog } from '@metaframe/web/components/ui/dynamic-icon';
import { IconPicker } from '@metaframe/web/components/ui/icon-picker';
import { Calendar } from '@metaframe/web/components/ui/calendar';
import { DateRangePicker } from '@metaframe/web/components/ui/date-range-picker';
import { Checkbox } from '@metaframe/web/components/ui/checkbox';
import { Input } from '@metaframe/web/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@metaframe/web/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@metaframe/web/components/ui/select';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';
import {
  registerFieldType,
  urlKeysByOp,
  type CellValue,
  type DisplayCtx,
  type EditRenderProps,
  type FieldTypeDef,
  type Option,
  type SearchRenderProps,
} from './registry';
import { Button } from '@metaframe/web/components/ui/button';
import { dispatchCellAction, hasCellAction, parseButtonFormat } from '@metaframe/web/lib/grid/cell-actions';
import { deserializeByColType } from '@metaframe/web/lib/grid/types';
import { arrayItems } from '@metaframe/web/lib/grid/display-ref';
import { optionLabelOf, resolveCellText } from '@metaframe/web/lib/grid/value-resolver';
import {
  isRangeEnvelope,
  parseRangeEnvelope,
  rangeDisplayText,
  serializeRange,
} from '@metaframe/web/lib/grid/range-envelope';
import { pairIssue } from '@metaframe/web/lib/grid/range-validation';
import { fileDisplayText, fileUrl, isFileEnvelope, isImageMime, parseFileEnvelope } from '@metaframe/web/lib/grid/file-envelope';
import { fileIconFor } from '@metaframe/web/lib/grid/file-icon';
import { FileUploadCell } from '@metaframe/web/components/data-grid/file-upload-cell';
import { GridThumbnail } from '@metaframe/web/components/data-grid/grid-thumbnail';
import { LookupModal } from '@metaframe/web/components/data-grid/lookup-modal';
import { resolveLookupFill } from '@metaframe/web/lib/grid/lookup-fill';

/**
 * 내장 필드 타입 정의·등록 — 모든 타입의 표시·편집·붙여넣기·검색 동작이 모이는 한 곳.
 *
 * 역할: 파일 하단 registerFieldType 목록이 곧 지원 타입 전부다. 새 타입 추가 = 여기 등록 1회 —
 *  읽기 그리드(표시)·편집 그리드(편집/붙여넣기)·검색폼(위젯)·빌더(드롭다운)에 자동으로 나타난다.
 * 운영: 이 모듈이 로드될 때 전 타입이 레지스트리에 등록된다 — field-types(index.ts)를 통해
 *  소비하면 등록이 보장된다.
 */

// 셀 편집 위젯 공통 룩 — 편집 모드 input/select/date 한 벌(셀을 꽉 채우는 in-place 컨트롤).
// 떠 있는 흰 박스가 아니라 셀 안에서 그대로 편집되는 모양: 테두리·배경·라운드를 셀에 녹이고(투명),
// "지금 편집 중" 표시는 셀(td)의 활성 링(cell-state)이 담당한다. 높이·패딩은 여기 한 곳에서만 정한다.
// text-foreground 명시: 상태색 셀(틴트 등) 위에서도 입력 글자가 항상 또렷이 보이게 한다.
const cellControl =
  'h-full min-h-9 w-full flex-1 rounded-none border-0 bg-transparent px-2 py-0 text-sm text-foreground shadow-none ' +
  'outline-none focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-60';

// 검색폼 텍스트/숫자 입력칸 공통 룩(시안 검색바) — h48·radius12·옅은 회색 테두리(field-line)·hover 시 옅은
// 블루 테두리·포커스는 굵은 파란 링 대신 보더 색만 포인트로 바뀌는 은은한 처리(§7.3 흐릿/과강조 둘 다 회피).
const searchInputCls =
  'h-12 w-full rounded-[12px] border-field-line transition-colors hover:border-field-line-hover ' +
  'focus-visible:border-primary focus-visible:ring-0 focus-visible:ring-offset-0';

// 검증 위반 셀의 편집 위젯 표시 — 테두리·포커스 링을 위험색으로.
const invalidRing = 'border-destructive focus-visible:ring-destructive';

// Radix Select 가 빈 문자열 value 를 금지하므로, "전체"(검색 안 함=빈값/필터 없음)를 표현하는 센티널.
// 화면(트리거 value)↔실제 값(URL/onChange) 경계에서 ''(빈값)와 이 값을 양방향 매핑한다.
const ALL_VALUE = '__all__';

// boolean 붙여넣기에서 true 로 받는 값(엑셀 TRUE·1·y·예 계열). 그 외는 false.
const TRUTHY_RE = /^(true|1|y|yes|예)$/i;

// 저장·URL 값 형식. 위젯은 이 문자열을 Date 로 풀고 다시 이 형식으로 직렬화한다(값 계약 = YYYY-MM-DD).
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// datetime 셀 붙여넣기 허용 형식 — 날짜(YYYY-MM-DD) 또는 날짜+시각(ISO 'T'·공백 구분 모두). 값은 문자열 그대로 보관.
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/;
// 캘린더 년/월 드롭다운이 훑을 연도 범위 — 도매·발행 도메인에서 다룰 날짜를 넉넉히 덮는 고정 상수.
const CAL_START = new Date(2000, 0, 1);
const CAL_END = new Date(2035, 11, 31);

/** YYYY-MM-DD 문자열 → 로컬 자정 Date(시간대 밀림 없이). 형식 불일치·빈 값은 undefined(미선택). */
function isoToDate(iso: string): Date | undefined {
  if (!ISO_DATE_RE.test(iso)) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d); // 로컬 자정 — UTC 파싱의 하루 밀림 회피
}

/** Date → YYYY-MM-DD(로컬 기준). 캘린더가 고른 날짜를 저장·URL 계약 형식으로 되돌린다. */
function dateToIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 텍스트성 표시 — null/undefined=빈칸, read 모드의 gridFormat 'number'=천단위, 그 외 원값 문자열. */
function formattedText(value: unknown, ctx: DisplayCtx): string {
  if (value === null || value === undefined) return '';
  if (ctx.mode === 'read' && ctx.format === 'number' && typeof value === 'number') {
    return value.toLocaleString('ko-KR'); // 천단위 구분
  }
  return String(value);
}

/** select 표시 — 메타 값(value)을 화면 라벨로(선택지에 없으면 값 그대로). 변환은 단일 resolver 경유. */
function optionLabel(value: unknown, ctx: DisplayCtx): string {
  return optionLabelOf(value, ctx.options);
}

/** select 류 붙여넣기 — 메타 값(value) 우선, 화면 라벨(label)로도 받아 준다(엑셀에 보이는 대로). */
function pasteOption(cell: string, { options }: { options?: Option[] }) {
  const v = cell.trim();
  const opt = options?.find((o) => o.value === v) ?? options?.find((o) => o.label === v);
  return opt ? opt.value : null; // 선택지에 없으면 스킵
}

/** code-combo 표시 — 코드값을 표시명으로. 미등록 코드값은 원시값을 그대로 보이되 title 로 안내한다(침묵 금지). */
function codeComboDisplay(value: unknown, ctx: DisplayCtx): React.ReactNode {
  if (value === null || value === undefined || value === '') return '';
  const v = String(value);
  const opt = ctx.options?.find((o) => o.value === v);
  if (opt) return opt.label;
  return <span title={messages.grid.codeUnknown}>{v}</span>;
}

/** icon-combo 셀 표시 — lucide 미리보기 + 키. 카탈로그에 없는 키는 폴백 아이콘+title 안내(침묵 금지). */
function IconKeyCell({ name }: { name: string }) {
  const catalog = useLucideCatalog();
  const unknown = catalog ? !catalog.resolve(name) : false; // 로드 전엔 판정 보류(안내 없음)
  return (
    <span
      className={cn('flex items-center gap-1.5', unknown && 'text-muted-foreground')}
      title={unknown ? messages.grid.iconUnknown : undefined}
    >
      <DynamicIcon name={name} fallback={unknown ? 'default' : 'none'} className="h-4 w-4 shrink-0" />
      {name}
    </span>
  );
}

function iconComboDisplay(value: unknown): React.ReactNode {
  if (value === null || value === undefined || value === '') return '';
  return <IconKeyCell name={String(value)} />;
}

/** boolean 표시 — 예/아니오(값 없음은 빈칸). */
function boolText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return value ? messages.grid.search.boolTrue : messages.grid.search.boolFalse;
}

// ── 편집 위젯 ─────────────────────────────────────────────────────────

/** Enter(아래)/Tab(좌우)=커밋·Esc=취소 — 편집 input/select 공통 키 맵. */
function editKeyDown(p: Pick<EditRenderProps, 'onCommit' | 'onCancel'>) {
  return (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      p.onCommit('down');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      p.onCommit(e.shiftKey ? 'left' : 'right');
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      p.onCancel();
    }
  };
}

/** text/number 편집 input — 마운트 시 진입 방식대로 포커스(전체 선택=selectAll·그 외=캐럿 끝). */
function EditInput({ type, ...p }: EditRenderProps & { type: 'text' | 'number' }) {
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    if (p.entry === 'selectAll') el.select();
    else if (el.type === 'text') el.setSelectionRange(el.value.length, el.value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <input
      ref={ref}
      type={type}
      value={String(p.value ?? '')}
      aria-label={p.ariaLabel}
      autoComplete="off"
      className={cn(cellControl, p.invalid && invalidRing)}
      onChange={(e) => p.onChange(e.target.value)}
      onKeyDown={editKeyDown(p)}
      onBlur={() => p.onCommit(null)}
    />
  );
}

/** date 편집 셀 — 캘린더 popover(피커 류). 편집 진입 시 자동으로 열고, 날짜를 고르면 값 반영 후 그 셀을 커밋한다.
 *  값 계약은 YYYY-MM-DD 그대로(빈 값=미선택). 표시 모드와 같은 룩의 트리거를 셀 안에 꽉 차게 둔다. */
function EditDate(p: EditRenderProps) {
  return (
    <DatePopover
      value={String(p.value ?? '')}
      placeholder={messages.grid.search.datePlaceholder}
      ariaLabel={p.ariaLabel}
      invalid={p.invalid}
      className={cellControl} // 검색폼과 달리 편집 셀에서는 in-place 룩(셀 채움·테두리 녹임)으로 덮는다
      autoOpen={p.autoFocusOpen}
      onSelect={(iso) => p.onChange(iso)} // 드래프트에 값 반영 — 커밋은 닫힘(onClose)에서
      onClose={() => p.onCommit(null)} // 선택·Esc·바깥 클릭으로 닫히면 그 셀 커밋(이동 없음)
    />
  );
}

/** select 편집 — 고르는 순간이 곧 커밋(값 반영 후 표시 복귀·이동 없음). 진입 즉시 목록을 연다(autoFocusOpen).
 *  옵션에 빈 값('없음' 등)이 있을 수 있는데 Radix 는 빈 value 를 금지하므로 화면에서만 센티널로 매핑한다.
 *  닫힘 커밋은 마이크로태스크로 미뤄, 마우스로 항목을 고를 때 onValueChange(값 반영)가 먼저 처리되게 한다
 *  (닫힘이 먼저 와 편집이 끝나면 값이 유실되는 것을 막는다). */
function EditSelect(p: EditRenderProps) {
  const current = String(p.value ?? '');
  return (
    <Select
      // 편집 진입 시 드롭다운을 자동으로 연다(피커 류 §7.5). 닫히면 그 자리에서 커밋(표시 복귀·이동 없음).
      defaultOpen={p.autoFocusOpen}
      value={current === '' ? ALL_VALUE : current}
      onValueChange={(v) => {
        p.onChange(v === ALL_VALUE ? '' : v); // 센티널→빈값으로 되돌려 커밋(값 계약 동일)
      }}
      onOpenChange={(open) => {
        if (!open) queueMicrotask(() => p.onCommit(null)); // 값 반영 후 편집 종료
      }}
    >
      <SelectTrigger
        aria-label={p.ariaLabel}
        className={cn(cellControl, p.invalid && invalidRing)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {p.options?.map((o) => (
          <SelectItem key={o.value} value={o.value === '' ? ALL_VALUE : o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** textarea 편집 — 여러 줄 입력(Enter=줄바꿈·네이티브). Tab=커밋 이동·Esc=취소·blur=커밋. */
function EditTextarea(p: EditRenderProps) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    if (p.entry === 'selectAll') el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={String(p.value ?? '')}
      aria-label={p.ariaLabel}
      className={cn(cellControl, 'resize-none py-2 leading-tight', p.invalid && invalidRing)}
      onChange={(e) => p.onChange(e.target.value)}
      onKeyDown={(e) => {
        // Enter 는 줄바꿈(여러 줄 타입의 존재 이유) — 커밋은 Tab/Esc/blur 로.
        if (e.key === 'Tab') {
          e.preventDefault();
          p.onCommit(e.shiftKey ? 'left' : 'right');
        } else if (e.key === 'Escape') {
          e.stopPropagation();
          p.onCancel();
        }
      }}
      onBlur={() => p.onCommit(null)}
    />
  );
}

/** boolean 토글 — 모드 전이 없음(체크박스가 곧 표시·클릭=토글). 잠금 셀은 비활성+사유 툴팁. */
function BooleanToggle(p: EditRenderProps) {
  return (
    <label
      className={cn('flex h-9 items-center justify-center', p.disabled && 'cursor-not-allowed')}
      title={p.title}
    >
      <Checkbox
        variant="boolean"
        disabled={p.disabled}
        checked={p.value === true}
        aria-label={p.ariaLabel}
        onCheckedChange={(c) => p.onChange(c === true)}
      />
    </label>
  );
}

// ── 날짜 위젯(검색·편집 공통) ─────────────────────────────────────────

/**
 * 날짜 선택 버튼 + Popover 안의 한국어 Calendar — 네이티브 date input(US달력·locale 제어 불가)을 대체한다.
 * 값 계약은 YYYY-MM-DD 문자열 그대로(빈 값=미선택). 트리거 버튼은 선택값(없으면 placeholder)을 보이고,
 * 클릭하면 트리거에 앵커 고정된 달력이 뜬다. 날짜를 고르면 onChange 로 ISO 를 올리고 popover 를 닫는다.
 * 편집 셀에서는 진입 즉시 자동으로 열고(autoOpen), 선택과 동시에 onCommit 으로 그 셀을 커밋한다.
 */
function DatePopover({
  id,
  value,
  placeholder,
  ariaLabel,
  invalid,
  autoOpen,
  className,
  onSelect,
  onClose,
}: {
  id?: string;
  value: string;
  placeholder: string;
  ariaLabel?: string;
  invalid?: boolean;
  autoOpen?: boolean; // 편집 셀: 진입 즉시 달력을 연다(§7.5 피커 류)
  className?: string;
  onSelect: (iso: string) => void; // 선택한 날짜(YYYY-MM-DD)를 올린다 — 닫기는 내부에서 처리
  onClose?: () => void; // 선택 없이 닫힘(Esc·바깥 클릭) — 편집 셀이 편집을 끝내는 데 쓴다
}) {
  const [open, setOpen] = React.useState(!!autoOpen);
  const selected = isoToDate(value);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onClose?.(); // 닫히면(선택·Esc·바깥) 편집 종료를 알린다
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          aria-label={ariaLabel}
          className={cn(
            'flex h-9 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-sm',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            invalid && invalidRing,
            className,
          )}
        >
          <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
          {/* 선택값이 있으면 또렷한 본문색, 없으면 placeholder 톤 */}
          <span className={cn('truncate', !value && 'text-muted-foreground')}>
            {value || placeholder}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent>
        <Calendar
          mode="single"
          autoFocus
          startMonth={CAL_START}
          endMonth={CAL_END}
          defaultMonth={selected} // 선택값이 있으면 그 달을 펴서 연다
          selected={selected}
          onSelect={(date) => {
            if (!date) return;
            onSelect(dateToIso(date)); // 값 계약 = YYYY-MM-DD
            setOpen(false); // 고르면 즉시 닫는다
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

// ── 검색 위젯 ─────────────────────────────────────────────────────────

function SearchText(p: SearchRenderProps) {
  const key = p.keys[0];
  // 일반 텍스트 검색칸 — 돋보기 아이콘 없이 순수 입력칸이다. 돋보기는 "누르면 팝업이 뜨는 칸"(lookup)의
  // 전용 신호로만 쓴다(SearchLookup·lookup 그리드 셀) — 타이핑만 하는 칸엔 두지 않아 혼동을 없앤다.
  return (
    <Input id={p.id} type="text" value={p.values[key] ?? ''} placeholder={p.placeholder} onChange={(e) => p.onChange(key, e.target.value)} className={searchInputCls} />
  );
}

function SearchNumber(p: SearchRenderProps) {
  const key = p.keys[0];
  return (
    <Input id={p.id} type="number" inputMode="numeric" value={p.values[key] ?? ''} placeholder={p.placeholder} onChange={(e) => p.onChange(key, e.target.value)} className={searchInputCls} />
  );
}

function SearchDate(p: SearchRenderProps) {
  const key = p.keys[0];
  return (
    <DatePopover
      id={p.id}
      value={p.values[key] ?? ''}
      placeholder={messages.grid.search.datePlaceholder}
      onSelect={(iso) => p.onChange(key, iso)}
    />
  );
}

/** boolean 검색 — 전체/예/아니오 3선택 드롭다운("전체"=빈 값=필터 없음, 센티널로 표현). */
function SearchBoolean(p: SearchRenderProps) {
  const key = p.keys[0];
  return (
    <Select
      // 빈값(필터 없음)은 센티널로, 선택 시 ''로 되돌려 URL 키를 비운다(이전 계약 동일).
      value={p.values[key] ? p.values[key] : ALL_VALUE}
      onValueChange={(v) => p.onChange(key, v === ALL_VALUE ? '' : v)}
    >
      <SelectTrigger id={p.id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_VALUE}>{messages.grid.search.all}</SelectItem>
        <SelectItem value="true">{messages.grid.search.boolTrue}</SelectItem>
        <SelectItem value="false">{messages.grid.search.boolFalse}</SelectItem>
      </SelectContent>
    </Select>
  );
}

/** select 검색 — 전체+옵션 세트 드롭다운("전체"=빈 값=필터 없음, 센티널로 표현). */
function SearchSelect(p: SearchRenderProps) {
  const key = p.keys[0];
  return (
    <Select
      // 빈값(필터 없음)은 센티널로, 선택 시 ''로 되돌려 URL 키를 비운다(이전 계약 동일).
      value={p.values[key] ? p.values[key] : ALL_VALUE}
      onValueChange={(v) => p.onChange(key, v === ALL_VALUE ? '' : v)}
    >
      <SelectTrigger id={p.id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_VALUE}>{messages.grid.search.all}</SelectItem>
        {p.options?.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** multiSelect 검색 — 옵션별 shadcn 체크박스, 선택값을 콤마로 결합해 한 URL 키에 싣는다(서버 in=OR).
 *  체크박스 묶음은 폼 라벨(가리킬 단일 컨트롤이 없음)과 role="group"+aria-labelledby 로 연결한다. */
function SearchMultiSelect(p: SearchRenderProps) {
  const key = p.keys[0];
  const selected = new Set((p.values[key] ?? '').split(',').filter(Boolean));
  function toggle(value: string, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(value);
    else next.delete(value);
    p.onChange(key, [...next].join(','));
  }
  return (
    <div
      role="group"
      aria-labelledby={`${p.id}-label`} // 검색폼 라벨 id 와 묶어 그룹 접근명 부여
      className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-input bg-background px-3 py-2"
    >
      {p.options?.map((o) => {
        const itemId = `${p.id}-${o.value}`; // 옵션별 체크박스↔라벨 연결 id
        return (
          <label key={o.value} htmlFor={itemId} className="flex items-center gap-2 text-sm">
            <Checkbox
              id={itemId}
              checked={selected.has(o.value)}
              onCheckedChange={(state) => toggle(o.value, state === true)}
            />
            {o.label}
          </label>
        );
      })}
    </div>
  );
}

// 범위 단일 키(notBetween)에 두 값을 담는 구분자 — ISO 날짜·숫자에 없는 문자라 분해가 안전하다.
const RANGE_PAIR_SEP = '~';

/** 단일 키 "min~max" → [min, max](첫 구분자 기준·구분자 없으면 max 빈값). */
function splitPair(packed: string): [string, string] {
  const i = packed.indexOf(RANGE_PAIR_SEP);
  return i < 0 ? [packed, ''] : [packed.slice(0, i), packed.slice(i + 1)];
}

/** [min, max] → 단일 키 값. 둘 다 비면 빈 값(필터 없음), 아니면 "min~max". */
function joinPair(min: string, max: string): string {
  return min === '' && max === '' ? '' : `${min}${RANGE_PAIR_SEP}${max}`;
}

/** 범위 검색 2칸(이상~이하) 공통 — between 은 keys[0]=_gte·keys[1]=_lte 2키, notBetween 은 단일 키에
 *  "min~max" 로 담는다(구간 밖=OR 라 한 키). 두 형태를 min/max 값·세터로 추상화해 2칸 UI 는 동일하게 둔다.
 *  number=숫자 input 2칸, date=날짜 popover 2칸. 시각 라벨(<label htmlFor>)은 min 칸(p.id)에만 연결되므로
 *  두 칸 다 aria-label 로 접근명을 준다. placeholder 는 검색 term(무엇을 거르는지). */
function SearchRangePair({ type, ...p }: SearchRenderProps & { type: 'number' | 'date' }) {
  const single = p.keys.length === 1; // notBetween — 한 키에 두 값
  const [packedMin, packedMax] = single ? splitPair(p.values[p.keys[0]] ?? '') : ['', ''];
  const minVal = single ? packedMin : (p.values[p.keys[0]] ?? '');
  const maxVal = single ? packedMax : (p.values[p.keys[1]] ?? '');
  const setMin = (v: string) =>
    single ? p.onChange(p.keys[0], joinPair(v, maxVal)) : p.onChange(p.keys[0], v);
  const setMax = (v: string) =>
    single ? p.onChange(p.keys[0], joinPair(minVal, v)) : p.onChange(p.keys[1], v);
  // 날짜 범위(between·2키)는 듀얼먼스 피커로 — 첫클릭 시작·다음 끝·범위 밴드(시안). 값 계약(_gte/_lte) 불변.
  // notBetween(단일 키)·숫자는 기존 2칸 경로를 그대로 쓴다(보존).
  if (type === 'date' && !single) {
    return (
      <DateRangePicker
        id={p.id}
        ariaLabel={p.placeholder}
        from={minVal}
        to={maxVal}
        onChange={(from, to) => {
          setMin(from);
          setMax(to);
        }}
      />
    );
  }
  const box = (which: 'min' | 'max', value: string, set: (v: string) => void, placeholder: string) => {
    const aria =
      which === 'min'
        ? messages.grid.search.rangeMinAria(p.placeholder)
        : messages.grid.search.rangeMaxAria(p.placeholder);
    const id = which === 'min' ? p.id : undefined;
    return type === 'date' ? (
      <DatePopover id={id} ariaLabel={aria} value={value} placeholder={placeholder} onSelect={set} />
    ) : (
      <Input
        id={id}
        aria-label={aria}
        type="number"
        inputMode="numeric"
        value={value}
        placeholder={placeholder}
        onChange={(e) => set(e.target.value)}
        className="w-full"
      />
    );
  };
  return (
    <div className="flex items-center gap-2">
      {box('min', minVal, setMin, messages.grid.search.rangeMin)}
      <span className="shrink-0 text-sm text-muted-foreground">~</span>
      {box('max', maxVal, setMax, messages.grid.search.rangeMax)}
    </div>
  );
}

// ── 내장 타입 등록(이 목록이 곧 지원 타입 전부) ───────────────────────

registerFieldType({
  key: 'text',
  display: formattedText,
  displayText: formattedText,
  edit: { render: (p) => <EditInput type="text" {...p} />, emptyValue: '' },
  paste: (c) => c,
  search: { defaultOp: 'like', urlKeys: urlKeysByOp, render: (p) => <SearchText {...p} /> },
});

// 항상 잠금 — 편집·복붙·비우기 전부 막히는 표시 전용 셀. 저장 payload 제외 여부는 별개로 ignoreOnSave 메타가 toWireValues 에서 결정한다.
// 표시는 값→라벨 단일 resolver 경유 — options(코드콤보 바인딩)가 있으면 라벨로 보인다("편집 막되 변환은 그대로").
registerFieldType({
  key: 'readonly',
  lock: 'always',
  display: resolveCellText,
  displayText: resolveCellText,
  cellClass: 'text-muted-foreground',
});

// 숨김 — 그리드 메타(gridRank·sortRank)에는 있되 화면에 안 그리는 컬럼(toGridColumns 가 제외).
// 정렬 기준으로만 쓰는 컬럼(예: created_at 기본 정렬)용. 편집·검색 없음 — 만약 그려지면 빈 셀.
registerFieldType({
  key: 'hidden',
  lock: 'always',
  display: () => null,
  displayText: () => '',
});

// 행 키 — 신규 행에서만 text 로 입력하고, 저장된(서버 id 있는) 행에서는 잠긴다(키 변경 금지).
registerFieldType({
  key: 'key',
  lock: 'savedRow',
  display: formattedText,
  displayText: formattedText,
  edit: { render: (p) => <EditInput type="text" {...p} />, emptyValue: '' },
  paste: (c) => c,
});

// 여러 줄 텍스트 — 편집 위젯만 textarea(Enter=줄바꿈)이고 표시·검색은 text 와 동일 규칙.
registerFieldType({
  key: 'textarea',
  display: formattedText,
  displayText: formattedText,
  edit: { render: (p) => <EditTextarea {...p} />, emptyValue: '' },
  paste: (c) => c,
  search: { defaultOp: 'like', urlKeys: urlKeysByOp, render: (p) => <SearchText {...p} /> },
});

registerFieldType({
  key: 'number',
  display: formattedText,
  displayText: formattedText,
  edit: { render: (p) => <EditInput type="number" {...p} />, emptyValue: '' },
  paste: (c) => c, // 문자열 그대로(숫자 검증은 저장 때)
  search: { defaultOp: 'eq', urlKeys: urlKeysByOp, render: (p) => <SearchNumber {...p} /> },
  cellClass: 'tabular-nums', // 등폭 숫자 — 자릿수 정렬감
});

registerFieldType({
  key: 'date',
  display: formattedText, // ISO 문자열 그대로
  displayText: formattedText,
  edit: { render: (p) => <EditDate {...p} />, picker: true, emptyValue: '' },
  paste: (c) => (/^\d{4}-\d{2}-\d{2}$/.test(c.trim()) ? c.trim() : null), // YYYY-MM-DD 만 받는다
  search: { defaultOp: 'eq', urlKeys: urlKeysByOp, render: (p) => <SearchDate {...p} /> },
});

// 날짜+시각 — 값 계약은 ISO 문자열 그대로(텍스트 편집·형식 검사 붙여넣기). 검색은 날짜(YYYY-MM-DD) 단위로 거른다.
registerFieldType({
  key: 'datetime',
  display: formattedText,
  displayText: formattedText,
  edit: { render: (p) => <EditInput type="text" {...p} />, emptyValue: '' },
  paste: (c) => (ISO_DATETIME_RE.test(c.trim()) ? c.trim() : null),
  search: { defaultOp: 'eq', urlKeys: urlKeysByOp, render: (p) => <SearchDate {...p} /> },
});

registerFieldType({
  key: 'boolean',
  display: boolText,
  displayText: boolText,
  edit: { render: (p) => <BooleanToggle {...p} />, modeless: true, emptyValue: false },
  paste: (c) => TRUTHY_RE.test(c.trim()),
  search: { defaultOp: 'eq', urlKeys: urlKeysByOp, render: (p) => <SearchBoolean {...p} /> },
});

// 단일선택(라디오) — boolean 토글과 표시·위젯은 같되 exclusiveSelection 으로 "한 컬럼에 한 행만 true"를 강제한다.
// 한 셀을 켜면 그리드가 같은 컬럼 타 행을 데이터 주도로 모두 해제한다(분기 하드코딩 아님). 순수 입력 제약이라
// 검색은 없다(편집 전용). 백엔드도 checked≠1 을 막아 클라 우회를 차단한다(이중 강제).
registerFieldType({
  key: 'radio',
  display: boolText,
  displayText: boolText,
  edit: { render: (p) => <BooleanToggle {...p} />, modeless: true, exclusiveSelection: true, emptyValue: false },
  paste: (c) => TRUTHY_RE.test(c.trim()),
});

registerFieldType({
  key: 'select',
  display: optionLabel,
  displayText: optionLabel,
  edit: { render: (p) => <EditSelect {...p} />, picker: true, emptyValue: '' },
  paste: pasteOption,
  search: { defaultOp: 'eq', urlKeys: urlKeysByOp, render: (p) => <SearchSelect {...p} />, optionSource: true },
});

// 공통코드 바인딩 콤보 — 셀 값은 코드값(details.name 문자열)이고 화면은 표시명(description)으로 그린다.
// 선택지는 메타 baked-in options(refType='CommonCode'+refName 바인딩). select 와 달리 미등록 코드값을
// title 로 안내하고, 저장 시 colType 권위로 역직렬화한다(number 컬럼이면 '10'→10).
registerFieldType({
  key: 'code-combo',
  display: codeComboDisplay,
  displayText: optionLabel,
  edit: { render: (p) => <EditSelect {...p} />, picker: true, emptyValue: '' },
  paste: pasteOption, // 코드값·표시명 양쪽 매칭(엑셀에 보이는 대로)
  search: { defaultOp: 'eq', urlKeys: urlKeysByOp, render: (p) => <SearchSelect {...p} />, optionSource: true },
  commitValue: (value, ctx) => deserializeByColType(value, ctx.colType),
});

// 아이콘 콤보 — 셀 값은 lucide kebab 키고 화면은 미리보기+키로 그린다. 선택지는 lucide 전체 카탈로그
// (옵션 메타 불요) — 편집 진입 시 검색·페이징 피커가 셀에 앵커로 뜬다. 미등록 키=폴백 아이콘+title 안내.
registerFieldType({
  key: 'icon-combo',
  display: iconComboDisplay,
  displayText: formattedText, // 복사·내보내기는 키 그대로
  edit: {
    render: (p) => (
      <IconPicker
        value={String(p.value ?? '')}
        ariaLabel={p.ariaLabel}
        className={cellControl} // 편집 셀에서는 in-place 룩(셀 채움·테두리 녹임)으로 덮는다
        autoOpen={p.autoFocusOpen}
        onChange={(key) => p.onChange(key)} // 드래프트에 값 반영 — 커밋은 닫힘(onClose)에서
        onClose={() => p.onCommit(null)} // 선택·Esc·바깥 클릭으로 닫히면 그 셀 커밋(이동 없음)
      />
    ),
    picker: true,
    emptyValue: '',
  },
  paste: (c) => c.trim(), // lucide kebab 키 그대로 — 미등록 키는 표시에서 안내
});

// 검색 전용 — 옵션 세트에서 N개를 골라 "하나라도 일치(OR)"로 거른다. 셀 편집·표시 없음(태그 셀 표시는 후속 검토).
registerFieldType({
  key: 'multiSelect',
  display: formattedText,
  displayText: formattedText,
  search: { defaultOp: 'in', urlKeys: urlKeysByOp, render: (p) => <SearchMultiSelect {...p} />, optionSource: true },
});

// 검색 전용 composite — 한 라벨 아래 숫자 2칸(이상~이하). between=_gte/_lte 2키·notBetween=단일 키(op 따라).
registerFieldType({
  key: 'range',
  display: formattedText,
  displayText: formattedText,
  search: {
    defaultOp: 'between',
    urlKeys: urlKeysByOp,
    render: (p) => <SearchRangePair type="number" {...p} />,
  },
});

// 검색 전용 composite — 날짜 2칸(시작~끝). between=_gte/_lte·notBetween=단일 키(op 따라).
registerFieldType({
  key: 'dateRange',
  display: formattedText,
  displayText: formattedText,
  search: {
    defaultOp: 'between',
    urlKeys: urlKeysByOp,
    render: (p) => <SearchRangePair type="date" {...p} />,
  },
});

/** 편집 가능 범위 셀 — 한 컬럼에 두 값(시작~끝)을 input 2칸으로 편집해 JSON envelope 으로 직렬화한다.
 *  컨테이너 onBlur 는 포커스가 위젯 밖으로 나갈 때만 커밋한다(두 칸 사이 이동에 편집이 끊기지 않게).
 *  Enter=커밋(아래)·Esc=취소. 값 계약은 envelope 문자열(빈 양쪽=빈 값). number 칸은 type=number, 날짜·일시는
 *  ISO 텍스트(datetime 필드와 동형 — 인라인 2칸 피커의 포커스 취약성을 피한다). */
function RangePairEdit({ inputType, ...p }: EditRenderProps & { inputType: 'number' | 'text' }) {
  const env = parseRangeEnvelope(p.value) ?? { from: '', to: '' };
  const boxRef = React.useRef<HTMLDivElement>(null);
  const firstRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    firstRef.current?.focus();
  }, []);
  const update = (side: 'from' | 'to', v: string) =>
    p.onChange(side === 'from' ? serializeRange(v, env.to) : serializeRange(env.from, v));
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      p.onCommit('down');
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      p.onCancel();
    }
  };
  const cls = cn(cellControl, 'px-1', p.invalid && invalidRing);
  return (
    <div
      ref={boxRef}
      className="flex h-full items-center gap-1 px-1"
      // 포커스가 위젯(두 칸+구분자) 밖으로 나갈 때만 커밋 — 칸 사이 이동에는 편집을 유지한다.
      onBlur={(e) => {
        if (!boxRef.current?.contains(e.relatedTarget as Node | null)) p.onCommit(null);
      }}
    >
      <input
        ref={firstRef}
        type={inputType}
        value={env.from}
        aria-label={messages.grid.search.rangeMinAria(p.ariaLabel)}
        className={cls}
        onChange={(e) => update('from', e.target.value)}
        onKeyDown={onKeyDown}
      />
      <span className="shrink-0 text-xs text-muted-foreground">~</span>
      <input
        type={inputType}
        value={env.to}
        aria-label={messages.grid.search.rangeMaxAria(p.ariaLabel)}
        className={cls}
        onChange={(e) => update('to', e.target.value)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

// 편집 저장형 범위 — 한 컬럼에 시작~끝 두 값을 JSON envelope 으로 담는다(검색 전용 range/dateRange 와 키 분리).
// 표시는 'from ~ to', 검증은 range-validation 의 pairIssue 공유(from>to 안내), 빈 양쪽은 빈 값.
function rangePairDef(key: string, inputType: 'number' | 'text', numeric: boolean): FieldTypeDef {
  return {
    key,
    display: (v) => rangeDisplayText(v),
    displayText: (v) => rangeDisplayText(v),
    edit: { render: (p) => <RangePairEdit inputType={inputType} {...p} />, emptyValue: '' },
    paste: (c) => (isRangeEnvelope(c) ? c : null), // envelope 만 수용(타입 강제)
    validate: (v) => {
      const env = parseRangeEnvelope(v);
      return env ? pairIssue(env.from, env.to, numeric) : null; // 빈/원문은 통과(빈 값 허용)
    },
  };
}
registerFieldType(rangePairDef('numberRangePair', 'number', true));
registerFieldType(rangePairDef('dateRangePair', 'text', false));
registerFieldType(rangePairDef('dateTimeRangePair', 'text', false));

/** lookup 행 값(unknown)→셀 값(CellValue). null/undefined=빈문자열·boolean 유지·그 외 문자열화. */
function toCellValue(v: unknown): CellValue {
  if (v === null || v === undefined) return '';
  return typeof v === 'boolean' ? v : String(v);
}

/** lookup 편집 셀 — 편집 진입 시 중앙 LookupModal(참조 메타 그리드)을 열어 행을 고르면 값이 역류한다.
 *  셀 값=refValueField 코드, 표시는 refDisplay(`__display`)/resolveCellText 가 사람이 읽는 값으로. 참조 메타가
 *  없으면 死박스 대신 안내(§7.6). 모달이 닫히면(선택·바깥·ESC) 그 셀을 커밋한다(값 유지·이동 없음).
 *  선택 행은 현재 그리드 행의 동명 컬럼(+ref_field_map 명시 매핑)에도 한 번에 채운다(mergeRow·undo 1동작). */
function LookupCell(p: EditRenderProps) {
  const [open, setOpen] = React.useState(!!p.autoFocusOpen);
  const src = p.lookup;
  if (!src) {
    // 참조 메타 미설정 — 무엇을 채워야 하는지 title 로 안내하고 잠금 룩으로 둔다.
    return (
      <div
        className={cn(cellControl, 'flex items-center text-muted-foreground')}
        title={messages.grid.lookup.notConfigured}
      >
        {String(p.value ?? '')}
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        aria-label={p.ariaLabel}
        className={cn(cellControl, 'flex items-center justify-between gap-1 text-left', p.invalid && invalidRing)}
        onClick={() => setOpen(true)}
      >
        <span className="truncate">{String(p.value ?? '')}</span>
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      <LookupModal
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) p.onCommit(null); // 닫히면(선택·바깥·ESC) 그 셀 커밋
        }}
        titleNote={p.ariaLabel}
        resourceUrl={src.resourceUrl}
        valueField={src.valueField}
        displayField={src.displayField}
        onPick={(value, _displayText, row) => {
          p.onChange(value); // lookup 컬럼 자신엔 valueField 코드(표시는 read 조인)
          // 선택 행을 동명 컬럼(+명시 매핑)에 한 번에 채운다 — 편집 중 setCell 다중이라 커밋 시 undo 1동작.
          if (row && p.mergeRow) {
            const fill = resolveLookupFill(row, p.gridColumnKeys ?? [], p.refFieldMap);
            const values: Record<string, CellValue> = {};
            for (const [k, v] of Object.entries(fill)) values[k] = toCellValue(v);
            p.mergeRow(values);
          }
        }}
      />
    </>
  );
}

/** lookup 검색 위젯 — 편집 lookup 과 같은 중앙 팝업에서 값을 골라 필터 값(코드)으로 세팅한다. 참조 메타가
 *  없으면 死박스 대신 안내(§7.6). 검색 버튼은 현재 값(코드)을 보이고 비면 placeholder 를 보인다. */
function SearchLookup(p: SearchRenderProps) {
  const key = p.keys[0];
  const [open, setOpen] = React.useState(false);
  const src = p.lookup;
  const value = p.values[key] ?? '';
  if (!src) {
    return (
      <div
        className="flex h-10 items-center rounded-md border border-dashed border-input px-3 text-sm text-muted-foreground"
        title={messages.grid.lookup.notConfigured}
      >
        {messages.grid.lookup.notConfigured}
      </div>
    );
  }
  return (
    <>
      <button
        id={p.id}
        type="button"
        onClick={() => setOpen(true)}
        // lookup 검색칸 — 클릭하면 팝업이 뜨는 picker 다. 돋보기 아이콘을 오른쪽에 둬, 텍스트만 입력하는
        // 일반 검색칸과 구분되게 "여기를 누르면 팝업이 열린다"는 신호를 준다(텍스트는 왼쪽 정렬).
        className="flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn('truncate', !value && 'text-muted-foreground')}>{value || p.placeholder}</span>
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      <LookupModal
        open={open}
        onOpenChange={setOpen}
        titleNote={p.placeholder}
        resourceUrl={src.resourceUrl}
        valueField={src.valueField}
        displayField={src.displayField}
        onPick={(picked) => p.onChange(key, picked)}
      />
    </>
  );
}

// lookup — 컬럼 참조 메타(refUrl/refEntity 등)로 띄우는 공통 팝업에서 값을 고른다. 셀 값=코드(refValueField),
// 표시는 값→라벨 단일 resolver(refDisplay `__display` 포함)가 사람이 읽는 값으로. 편집 진입=팝업 자동 오픈(picker).
registerFieldType({
  key: 'lookup',
  // 읽기 셀도 오른쪽에 돋보기를 단다 — "이 셀을 누르면 팝업이 뜬다"는 신호(검색칸 SearchLookup 과 동형).
  // 표시값은 단일 resolver, 아이콘은 셀 타입(lookup) 표식이라 값이 비어도 보인다(빈 셀도 picker 임을 알림).
  display: (v, ctx) => (
    <span className="flex w-full items-center justify-between gap-1">
      <span className="truncate">{resolveCellText(v, ctx)}</span>
      <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
    </span>
  ),
  displayText: resolveCellText,
  edit: { render: (p) => <LookupCell {...p} />, picker: true, emptyValue: '' },
  paste: (c) => c.trim(), // 코드값 그대로(표시는 참조 해석)
  // 검색칸에서도 같은 팝업으로 값을 고른다 — 선택 코드를 eq 필터로 보낸다(소스=컬럼 ref* 해석 결과).
  search: { defaultOp: 'eq', urlKeys: urlKeysByOp, render: (p) => <SearchLookup {...p} /> },
});

/** badge/tag 공통 — 값을 secondary 배지로(빈 값은 빈칸). */
function badgeDef(key: string): FieldTypeDef {
  return {
    key,
    display: (v, ctx) => {
      const text = formattedText(v, ctx);
      return text ? <Badge variant="secondary">{text}</Badge> : null;
    },
    displayText: formattedText,
  };
}
registerFieldType(badgeDef('badge'));
registerFieldType(badgeDef('tag'));

// 배열 다값 — 원소를 칩(배지)으로 그린다. 참조 배열은 백엔드가 인라인한 표시명 콤마 문자열,
// 비참조 배열은 저장 형태(JSON 문자열 배열)를 분해하고, 깨진 값은 원본 1개 칩으로 폴백한다(arrayItems).
// 편집은 저장 형태(JSON 문자열)를 텍스트로 그대로 — 배열 전용 편집기(태그 입력)는 후속.
registerFieldType({
  key: 'array',
  display: (v) => {
    const items = arrayItems(v);
    if (items.length === 0) return null;
    return (
      <span className="flex flex-wrap items-center gap-1">
        {items.map((item, i) => (
          <Badge key={`${i}-${item}`} variant="secondary">
            {item}
          </Badge>
        ))}
      </span>
    );
  },
  displayText: (v) => arrayItems(v).join(', '),
  edit: { render: (p) => <EditInput type="text" {...p} />, emptyValue: '' },
  paste: (c) => c,
});

// 버튼 셀 — 행 단위 동작 버튼을 그린다(표시 전용·잠금). gridFormat='action:label' 이 동작 키와 버튼 문구를
// 싣는다. 클릭하면 등록된 셀 액션(registerCellAction)을 행 식별자(idField 값=ctx.rowId)와 함께 부른다 —
// 컬럼 자체는 데이터 필드에 묶이지 않아 한 그리드에 버튼 컬럼을 여러 개 둘 수 있다(컬럼명만 서로 다르면 된다).
// rowId 가 없으면(편집 그리드 등) 셀 값을 폴백으로 쓴다. 동작이 등록 안 된 액션이면 버튼을 비활성으로
// 그려(死버튼 0) 무엇을 붙여야 하는지 드러낸다.
registerFieldType({
  key: 'button',
  lock: 'always',
  display: (v, ctx) => {
    const { action, label } = parseButtonFormat(ctx.format);
    if (!action) return null;
    const value = ctx.rowId ?? String(v ?? '');
    const enabled = hasCellAction(action);
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!enabled}
        title={enabled ? undefined : '동작이 등록되지 않았어요'}
        onClick={(e) => {
          e.stopPropagation(); // 셀 선택과 버튼 클릭을 분리(첫 클릭에 바로 동작)
          dispatchCellAction(action, value);
        }}
      >
        {label || action}
      </Button>
    );
  },
  displayText: (_v, ctx) => parseButtonFormat(ctx.format).label,
});

// 상태 토글 버튼 — 셀 값(boolean)이 곧 상태라 버튼 모양을 셀 값으로 정한다(분기 데이터 주도): false→▶실행
// (누르면 활성화)·true→■중지(누르면 비활성화). 동작 키는 gridFormat(액션키만), 대상은 행 식별자(ctx.rowId).
// 표시 전용(lock always)이라 인라인 편집·저장 대상이 아니다 — 토글 효과는 서버 cell-action 이 만든다.
// 작은 아이콘 버튼이라 포인트색을 또렷하게 쓴다(실행=포인트·중지=위험). 동작 미등록이면 비활성으로 그려
// 무엇을 붙여야 하는지 드러낸다(死버튼 0).
registerFieldType({
  key: 'toggle-action',
  lock: 'always',
  display: (v, ctx) => {
    const action = (ctx.format ?? '').trim();
    if (!action) return null;
    const active = v === true; // 셀 값(is_active)이 곧 현재 상태
    const target = ctx.rowId ?? '';
    const enabled = hasCellAction(action) && !!target;
    const Icon = active ? Square : Play;
    const label = active ? messages.grid.toggleAction.stop : messages.grid.toggleAction.start;
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!enabled}
        title={enabled ? undefined : messages.grid.toggleAction.notRegistered}
        className={active ? 'text-destructive' : 'text-primary'}
        onClick={(e) => {
          e.stopPropagation(); // 셀 선택과 버튼 클릭을 분리(첫 클릭에 바로 동작)
          dispatchCellAction(action, target);
        }}
      >
        <Icon className="h-4 w-4" aria-hidden />
        {label}
      </Button>
    );
  },
  displayText: (v) => (v === true ? messages.grid.toggleAction.stop : messages.grid.toggleAction.start),
});

registerFieldType({
  key: 'link',
  display: (v, ctx) => {
    const text = formattedText(v, ctx);
    return text ? (
      <a
        href={text}
        target="_blank"
        rel="noreferrer"
        className="text-primary underline-offset-2 hover:underline"
      >
        {text}
      </a>
    ) : null;
  },
  displayText: formattedText,
});

registerFieldType({
  key: 'image',
  display: (v, ctx) => {
    const text = formattedText(v, ctx);
    return text ? <GridThumbnail src={text} /> : null;
  },
  displayText: formattedText,
});

// 파일 업로드 — 셀 값은 JSON envelope({fileId,name,mime}) 문자열(CellValue=string 유지·array 선례 동형).
// 표시: 이미지면 /api/files/:id 썸네일, 그 외는 파일명 다운로드 링크, 깨진 값은 원문 폴백.
// 편집: 재클릭/Enter→중앙 모달 자동 오픈(첫 클릭은 선택만 §7.5)→미리보기·선택/교체/드롭 즉시 업로드. files 행이 권위·envelope 는 표시 캐시.
registerFieldType({
  key: 'file',
  display: (v) => {
    const env = parseFileEnvelope(v);
    if (!env) {
      // envelope 가 아닌 값(깨짐) — 원문을 흐린 글자로 보이되 title 로 안내한다(침묵 금지).
      const text = v === null || v === undefined || v === '' ? '' : String(v);
      return text ? (
        <span className="text-muted-foreground" title={messages.grid.upload.broken}>
          {text}
        </span>
      ) : null;
    }
    const href = fileUrl(env.fileId);
    if (isImageMime(env.mime)) return <GridThumbnail src={href} title={env.name || env.fileId} />;
    // 비이미지 — 종류 아이콘(편집 미리보기와 같은 매핑)+파일명 다운로드 링크.
    const Icon = fileIconFor(env.mime);
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        download
        title={env.name || env.fileId}
        className="inline-flex max-w-full items-center gap-1.5 text-primary underline-offset-2 hover:underline"
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <span className="truncate">{env.name || env.fileId}</span>
      </a>
    );
  },
  displayText: (v) => fileDisplayText(v),
  edit: { render: (p) => <FileUploadCell {...p} />, picker: true, emptyValue: '' },
  paste: (c) => (isFileEnvelope(c) ? c : null), // envelope 만 수용(같은 파일을 여러 행이 참조 가능)
  validate: (v) => (v === '' || v == null ? null : isFileEnvelope(v) ? null : messages.grid.upload.invalid),
});
