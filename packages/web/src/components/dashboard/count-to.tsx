'use client';

import * as React from 'react';

/**
 * 숫자 카운트업 애니 — start 에서 목표값(endVal)까지 부드럽게 차오르는 통계 숫자.
 *
 * 역할: 대시보드 통계카드에서 값이 "올라가 채워지는" 효과를 준다(이식 원본 CountTo 동형). 천 단위 구분·소수
 * 자리·접두/접미사를 지원하고, requestAnimationFrame 으로 duration 동안 ease-out 보간한다.
 * 운영: 마운트 시 한 번 재생. "동작 줄이기" 선호는 전역 CSS 가 트랜지션을 끄지만 rAF 자체는 짧아 무해하다.
 */
export function CountTo({
  endVal,
  startVal = 0,
  duration = 1500,
  decimals = 0,
  separator = ',',
  prefix = '',
  suffix = '',
  className,
}: {
  endVal: number;
  startVal?: number;
  duration?: number;
  decimals?: number;
  separator?: string;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const [value, setValue] = React.useState(startVal);

  React.useEffect(() => {
    let raf = 0;
    let startTs = 0;
    const tick = (ts: number) => {
      if (!startTs) startTs = ts;
      const progress = Math.min(1, (ts - startTs) / duration);
      // ease-out cubic — 끝으로 갈수록 감속해 자연스럽게 멈춘다.
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(startVal + (endVal - startVal) * eased);
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [endVal, startVal, duration]);

  return <span className={className}>{formatNumber(value, decimals, separator, prefix, suffix)}</span>;
}

/** 숫자를 소수 자리·천 단위 구분·접두/접미사로 포맷한다(표시 전용 순수 함수). */
function formatNumber(
  num: number,
  decimals: number,
  separator: string,
  prefix: string,
  suffix: string,
): string {
  const fixed = num.toFixed(decimals);
  const [int, dec] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  return `${prefix}${grouped}${dec ? `.${dec}` : ''}${suffix}`;
}
