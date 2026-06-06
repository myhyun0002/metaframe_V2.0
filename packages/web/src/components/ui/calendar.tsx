'use client';

import * as React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker, type DropdownProps } from 'react-day-picker';
import { ko } from 'react-day-picker/locale';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Calendar — react-day-picker(v9) 위에 토큰 스타일을 입힌 달력.
 * 그리드의 date 셀 편집·검색폼의 날짜 선택에서 네이티브 date picker(US식·locale 제어 불가)를 대체한다.
 * Popover 와 조합해 트리거(셀/버튼)에 앵커 고정해 띄운다(popover.tsx). 한국어(ko) locale·년/월 드롭다운
 * 캡션으로 표시하고, 선택일·오늘은 또렷한 포인트 컬러로 강조한다(§7.3). 값 계약은 소비자(defs.tsx)가
 * ISO YYYY-MM-DD 로 변환해 유지한다 — 이 컴포넌트는 Date 만 다룬다.
 *
 * date-fns 직접 의존 없이 RDP 가 재export 하는 ko locale 을 쓴다(ADR 0029 결정).
 */
function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = 'dropdown',
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={ko}
      showOutsideDays={showOutsideDays}
      captionLayout={captionLayout}
      className={cn('p-1', className)}
      classNames={{
        months: 'flex flex-col gap-3',
        month: 'flex flex-col gap-3',
        // 캡션: 좌우 이동 버튼 + 년/월 드롭다운
        month_caption: 'flex items-center justify-center gap-2 px-9 pt-1',
        caption_label: 'text-sm font-medium',
        dropdowns: 'flex items-center justify-center gap-1.5 text-sm font-medium',
        nav: 'absolute inset-x-1 top-1 flex items-center justify-between',
        // 이동 버튼 = ghost 톤 아이콘 버튼
        button_previous:
          'inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted disabled:opacity-40',
        button_next:
          'inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted disabled:opacity-40',
        month_grid: 'w-full border-collapse',
        weekdays: 'flex',
        weekday: 'w-9 text-xs font-normal text-muted-foreground',
        week: 'mt-1 flex w-full',
        day: 'h-9 w-9 p-0 text-center text-sm',
        // 날짜 버튼: hover=연한 muted, 선택=포인트 컬러 채움+흰글자(작은 셀이라 또렷한 점 강조)
        day_button:
          'inline-flex h-9 w-9 items-center justify-center rounded-md font-normal transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected:
          '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary-hover',
        // 오늘 = 포인트 컬러 글자로 표시(채움 없이)
        today: '[&>button]:font-semibold [&>button]:text-primary',
        outside: 'text-muted-foreground opacity-50',
        disabled: 'text-muted-foreground opacity-40',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: chevronClass, ...chevronProps }) => {
          const Icon =
            orientation === 'left'
              ? ChevronLeft
              : orientation === 'right'
                ? ChevronRight
                : ChevronDown;
          return <Icon className={cn('h-4 w-4', chevronClass)} {...chevronProps} />;
        },
        // 년/월 드롭다운 = 또렷하게 보이는 native select(테두리·둥근·작은 chevron). RDP 기본 Dropdown 은
        // 라벨 위에 잘못된 방향의 chevron 글리프(>)를 겹쳐 그려 깨져 보이므로 직접 그린다.
        Dropdown: CaptionDropdown,
      }}
      {...props}
    />
  );
}

/**
 * 캡션의 년/월 선택 드롭다운 — RDP 가 주는 옵션/값/onChange 를 받아 토큰 스타일의 native select 로 그린다.
 * 보이는 select 자체를 쓰므로(라벨+chevron 겹침 없음) 깨진 글리프가 안 생기고, 키보드·접근성은 native 가 보장한다.
 */
function CaptionDropdown({ options, value, onChange, 'aria-label': ariaLabel }: DropdownProps) {
  return (
    <span className="relative inline-flex items-center">
      <select
        value={value}
        onChange={onChange}
        aria-label={ariaLabel}
        className="cursor-pointer appearance-none rounded-md border border-input bg-background py-1 pl-2 pr-6 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {options?.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 text-muted-foreground" />
    </span>
  );
}

export { Calendar };
