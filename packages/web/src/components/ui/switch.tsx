'use client';

import * as React from 'react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Switch 프리미티브 — on/off 불리언 설정을 위한 토글 스위치.
 * 체크박스가 "여러 개 중 선택"이라면, 스위치는 "한 기능을 켜고 끈다"는 의미를 모양으로 드러낸다.
 * 테마 설정 드로어의 사이드바 hover 펼침 같은 단일 토글에 쓴다. 크기·모양·thumb 미끄러짐은 vben 스위치와
 * 동형(트랙 h-[1.15rem]·w-8, thumb size-4, 켜지면 thumb 가 오른쪽으로 transition-transform). 외부 라이브러리
 * 없이 button(role=switch)로 구현해 키보드·스크린리더 접근성을 갖춘다.
 */
interface SwitchProps {
  // 현재 켜짐 여부(제어 컴포넌트).
  checked: boolean;
  // 토글 시 호출 — 새 값을 받아 상위 상태를 갱신한다.
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  className,
  ...props
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'inline-flex h-[1.15rem] w-8 shrink-0 items-center rounded-full border border-transparent shadow-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        // 켜짐 = 포인트 컬러 트랙, 꺼짐 = 중립 입력 트랙
        checked ? 'bg-primary' : 'bg-input',
        className,
      )}
      {...props}
    >
      {/* thumb — 켜지면 오른쪽 끝으로 미끄러진다(트랙 안쪽 2px 여백) */}
      <span
        className={cn(
          'pointer-events-none block size-4 rounded-full bg-background ring-0 transition-transform',
          checked ? 'translate-x-[calc(100%-2px)]' : 'translate-x-0',
        )}
      />
    </button>
  );
}
