'use client';

import * as React from 'react';
import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker, type DateRange, type DropdownProps } from 'react-day-picker';
import { ko } from 'react-day-picker/locale';
import { Popover, PopoverContent, PopoverTrigger } from '@metaframe/web/components/ui/popover';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 듀얼먼스 기간 선택기 — 단일 트리거(기간)를 누르면 두 달이 나란히 펼쳐지고, 첫 클릭=시작·다음 클릭=끝으로
 * 범위를 고른다. 좌측 프리셋(오늘·최근 7/30일·이번 달 등)·년월 드롭다운·범위 밴드·푸터 N일 칩을 갖춘다.
 *
 * 역할: 검색바 날짜 범위 입력의 공유 컴포넌트(신규 공개 표면·additive). 값 계약은 ISO YYYY-MM-DD 문자열 2개
 *  (from·to)로, 소비자가 검색 키(_gte/_lte)에 그대로 싣는다 — 기존 날짜 범위 키 계약 불변. 새 의존성 0
 *  (기존 react-day-picker v9 mode="range" numberOfMonths={2} 위 프리셋/푸터 래퍼).
 * 운영: Popover 로 트리거에 앵커 고정해 점프 없이 뜬다. 팝오버 안에서 고른 범위는 임시 상태로 들고 있다가
 *  [적용]에서만 onChange 로 커밋한다(취소=버림). 색·radius·모션은 전부 tokens.css 토큰만 참조한다.
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** ISO YYYY-MM-DD → 로컬 Date(자정). 형식이 아니면 undefined. */
function isoToDate(iso: string | undefined): Date | undefined {
  if (!iso || !ISO.test(iso)) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Date → ISO YYYY-MM-DD(로컬 기준·시간대 미포함). */
function dateToIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 표시용 YYYY.MM.DD. */
function dotted(iso: string): string {
  return iso.replace(/-/g, '.');
}

/** 두 날짜(자정) 사이 일수(끝 포함) — 푸터 N일 칩용. */
function dayCount(from: Date, to: Date): number {
  const ms = to.getTime() - from.getTime();
  return Math.floor(ms / 86_400_000) + 1;
}

interface Preset {
  key: string;
  label: string;
  /** 오늘(자정) 기준 [from, to] Date 쌍을 만든다. */
  range: (today: Date) => [Date, Date];
}

// 프리셋 테이블(분기 없이 데이터로) — 새 프리셋 = 행 추가. 라벨은 messages 단일 출처.
const PRESETS: Preset[] = [
  { key: 'today', label: messages.grid.search.dateRange.presets.today, range: (t) => [t, t] },
  {
    key: 'yesterday',
    label: messages.grid.search.dateRange.presets.yesterday,
    range: (t) => {
      const y = new Date(t);
      y.setDate(t.getDate() - 1);
      return [y, y];
    },
  },
  {
    key: 'last7',
    label: messages.grid.search.dateRange.presets.last7,
    range: (t) => {
      const s = new Date(t);
      s.setDate(t.getDate() - 6);
      return [s, t];
    },
  },
  {
    key: 'last30',
    label: messages.grid.search.dateRange.presets.last30,
    range: (t) => {
      const s = new Date(t);
      s.setDate(t.getDate() - 29);
      return [s, t];
    },
  },
  {
    key: 'thisMonth',
    label: messages.grid.search.dateRange.presets.thisMonth,
    range: (t) => [new Date(t.getFullYear(), t.getMonth(), 1), new Date(t.getFullYear(), t.getMonth() + 1, 0)],
  },
  {
    key: 'lastMonth',
    label: messages.grid.search.dateRange.presets.lastMonth,
    range: (t) => [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)],
  },
  {
    key: 'thisYear',
    label: messages.grid.search.dateRange.presets.thisYear,
    range: (t) => [new Date(t.getFullYear(), 0, 1), new Date(t.getFullYear(), 11, 31)],
  },
];

export interface DateRangePickerProps {
  /** 시작일(ISO YYYY-MM-DD). 빈 문자열=미선택. */
  from: string;
  /** 종료일(ISO YYYY-MM-DD). 빈 문자열=미선택. */
  to: string;
  /** [적용] 시 호출 — 시작·종료 ISO(미선택은 '') 를 함께 넘긴다. */
  onChange: (from: string, to: string) => void;
  id?: string;
  ariaLabel?: string;
}

export function DateRangePicker({ from, to, onChange, id, ariaLabel }: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false);
  // 팝오버 안의 임시 선택 — [적용] 전까지 부모 값을 건드리지 않는다(취소=버림).
  const [draft, setDraft] = React.useState<DateRange | undefined>();

  // 열릴 때 부모 값으로 임시 선택을 초기화한다.
  React.useEffect(() => {
    if (open) setDraft({ from: isoToDate(from), to: isoToDate(to) });
  }, [open, from, to]);

  const applyPreset = (preset: Preset) => {
    const [s, e] = preset.range(new Date());
    setDraft({ from: s, to: e });
  };

  const commit = () => {
    onChange(draft?.from ? dateToIso(draft.from) : '', draft?.to ? dateToIso(draft.to) : '');
    setOpen(false);
  };

  const hasValue = ISO.test(from) || ISO.test(to);
  const draftFrom = draft?.from;
  const draftTo = draft?.to;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          aria-label={ariaLabel ?? messages.grid.search.dateRange.trigger}
          // 닫힘=중립 보더, 열림=포인트 1.5px 보더 + 옅은 포커스 헤일로(시안 트리거)
          className={cn(
            'flex h-12 w-full items-center gap-2.5 rounded-xl border bg-background px-3.5 text-left transition-colors',
            open
              ? 'border-primary shadow-[0_0_0_4px_hsl(var(--primary)/0.12)]'
              : 'border-field-line hover:border-primary/40',
          )}
        >
          <CalendarRange className="h-[17px] w-[17px] shrink-0 text-muted-foreground" />
          {hasValue ? (
            <span className="flex items-center gap-2 type-cell-sub text-foreground">
              <span>{ISO.test(from) ? dotted(from) : messages.grid.search.dateRange.from}</span>
              <span className="text-muted-foreground">~</span>
              <span>{ISO.test(to) ? dotted(to) : messages.grid.search.dateRange.to}</span>
            </span>
          ) : (
            <span className="type-cell-sub text-muted-foreground">
              {messages.grid.search.dateRange.trigger}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        // 시안 팝오버 — radius18·깊은 그림자·scaleIn 등장
        className="w-auto overflow-hidden rounded-[18px] p-0 shadow-lg animate-[scaleIn_0.35s_var(--ease-ios)_both]"
      >
        <div className="flex">
          {/* 프리셋 컬럼 132px */}
          <div className="flex w-[132px] flex-col gap-0.5 border-r border-line-soft p-2.5">
            <span className="rounded-[10px] bg-accent-weak px-3 py-2 type-label text-primary">
              {messages.grid.search.dateRange.presets.custom}
            </span>
            {PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset)}
                className="rounded-[10px] px-3 py-2 text-left type-cell-sub text-ink-2 transition-colors hover:bg-line-soft"
              >
                {preset.label}
              </button>
            ))}
          </div>
          {/* 두 달 나란히 */}
          <DayPicker
            mode="range"
            numberOfMonths={2}
            locale={ko}
            captionLayout="dropdown"
            showOutsideDays
            selected={draft}
            onSelect={setDraft}
            defaultMonth={draftFrom ?? draftTo ?? new Date()}
            className="p-4"
            classNames={dualMonthClassNames}
            components={{
              Chevron: ({ orientation, className, ...rest }) => {
                const Icon =
                  orientation === 'left' ? ChevronLeft : orientation === 'right' ? ChevronRight : ChevronDown;
                return <Icon className={cn('h-4 w-4', className)} {...rest} />;
              },
              Dropdown: CaptionDropdown,
            }}
          />
        </div>
        {/* 푸터 — 선택 범위 텍스트 + N일 칩 + 취소/적용 */}
        <div className="flex items-center justify-between gap-3 border-t border-line-soft px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            {draftFrom && (
              <span className="type-cell-key text-foreground">
                {dotted(dateToIso(draftFrom))}
                {draftTo && ` ~ ${dotted(dateToIso(draftTo))}`}
              </span>
            )}
            {draftFrom && draftTo && (
              <span className="rounded-full bg-accent-weak px-2.5 py-0.5 type-meta text-primary">
                {messages.grid.search.dateRange.dayCount(dayCount(draftFrom, draftTo))}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-9 rounded-lg border border-field-line px-4 type-label text-ink-2 transition-colors hover:bg-line-soft"
            >
              {messages.grid.search.dateRange.cancel}
            </button>
            <button
              type="button"
              onClick={commit}
              className="h-9 rounded-lg bg-primary px-4 type-label text-primary-foreground transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-hover-blue"
            >
              {messages.grid.search.dateRange.confirm}
            </button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// 듀얼먼스 달력 클래스 — 요일(일 빨강·토 파랑)·6×7 38px·범위 밴드(accent-weak)·시작/끝 포인트 원.
const dualMonthClassNames = {
  months: 'flex gap-6',
  month: 'flex flex-col gap-3',
  month_caption: 'flex items-center justify-center gap-2 px-9 pt-1',
  caption_label: 'type-cell-key',
  dropdowns: 'flex items-center justify-center gap-1.5',
  nav: 'absolute inset-x-1 top-1 flex items-center justify-between',
  button_previous:
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-line-soft disabled:opacity-40',
  button_next:
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-line-soft disabled:opacity-40',
  month_grid: 'border-collapse',
  // 요일 헤더 줄 — 첫 칸(일)=빨강·마지막 칸(토)=파랑(시안 주간 색). 나머지는 기본 회색(weekday 클래스).
  weekdays: 'flex [&>:first-child]:text-[hsl(var(--weekend-sun))] [&>:last-child]:text-[hsl(var(--weekend-sat))]',
  weekday: 'h-[30px] w-[38px] type-meta font-semibold text-muted-foreground',
  week: 'flex',
  day: 'h-[38px] w-[38px] p-0 text-center',
  day_button:
    'inline-flex h-[38px] w-[38px] items-center justify-center rounded-full text-[13.5px] transition-colors hover:bg-line-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
  // 범위 사이 밴드 — 셀 전체에 옅은 포인트 틴트(연속 밴드), 글자는 진하게.
  range_middle: 'bg-accent-weak [&>button]:bg-transparent [&>button]:text-foreground [&>button]:hover:bg-transparent',
  // 시작/끝 — 포인트 원 + 흰 글자.
  range_start:
    'rounded-l-full bg-accent-weak [&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:shadow-[0_2px_6px_hsl(var(--primary)/0.4)]',
  range_end:
    'rounded-r-full bg-accent-weak [&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:shadow-[0_2px_6px_hsl(var(--primary)/0.4)]',
  today: '[&>button]:font-semibold [&>button]:text-primary',
  outside: 'text-ink-4',
  disabled: 'text-ink-4 opacity-40',
};

/** 년/월 선택 드롭다운 — RDP 옵션을 토큰 스타일 native select 로(Calendar 와 동형). */
function CaptionDropdown({ options, value, onChange, 'aria-label': ariaLabel }: DropdownProps) {
  return (
    <span className="relative inline-flex items-center">
      <select
        value={value}
        onChange={onChange}
        aria-label={ariaLabel}
        className="cursor-pointer appearance-none rounded-md border border-border bg-background py-1 pl-2.5 pr-6 type-cell-key transition-colors hover:bg-line-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {options?.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 text-muted-foreground" />
    </span>
  );
}
