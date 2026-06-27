'use client';

import * as React from 'react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 세그먼트 컨트롤 — 한 줄에 펼친 선택지 중 하나를 고르는 토글 그룹. 선택된 칸 위로 흰 인디케이터가
 * 미끄러져(slide) 현재 선택을 또렷이 보인다(vben Segmented 동형). 라디오 버튼/드롭다운보다 선택지가
 * 적고(2~7개) 한눈에 비교돼야 할 때 쓴다 — 테마 모드(라이트/다크/시스템)·둥근 정도·콘텐츠 폭 등.
 *
 * 등분 그리드라 칸 너비가 모두 같고, 인디케이터는 활성 인덱스만큼 translateX 로 이동한다(0.3s).
 * 외부 라이브러리 없이 button + 절대 위치 인디케이터로 구현한다.
 */
interface SegmentedItem<T> {
  // 이 칸이 나타내는 값 — value 와 일치하면 활성.
  value: T;
  // 칸에 보이는 내용(텍스트나 아이콘+텍스트).
  label: React.ReactNode;
}

interface SegmentedProps<T extends string | number> {
  // 현재 선택된 값(제어 컴포넌트).
  value: T;
  // 칸 클릭 시 새 값으로 호출.
  onValueChange: (value: T) => void;
  // 선택지 — 표시 순서대로 등분된다.
  options: SegmentedItem<T>[];
  className?: string;
}

export function Segmented<T extends string | number>({
  value,
  onValueChange,
  options,
  className,
}: SegmentedProps<T>) {
  const count = options.length;
  // 활성 인덱스 — 값이 목록에 없으면 첫 칸으로(인디케이터가 사라지지 않게).
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  return (
    <div
      className={cn('relative grid w-full rounded-[13px] bg-accent p-1', className)}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* 슬라이딩 인디케이터 — 활성 칸 위로 미끄러진다(칸 너비 = (트랙폭 - 좌우 패딩) / 칸 수) */}
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 z-0 rounded-[10px] bg-background shadow-sm transition-transform duration-(--duration-base)"
        style={{
          width: `calc((100% - 0.5rem) / ${count})`,
          transform: `translateX(calc(${activeIndex} * 100%))`,
        }}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            onClick={() => onValueChange(option.value)}
            aria-pressed={active}
            className={cn(
              'relative z-10 inline-flex h-[38px] items-center justify-center gap-1.5 rounded-[10px] px-3 text-sm whitespace-nowrap transition-colors',
              active ? 'font-bold text-foreground' : 'font-semibold text-muted-foreground hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
