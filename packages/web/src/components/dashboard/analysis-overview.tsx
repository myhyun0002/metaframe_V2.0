import * as React from 'react';
import { Card } from '@metaframe/web/components/ui/card';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';
import { CountTo } from '@metaframe/web/components/dashboard/count-to';

/**
 * 분석 개요 통계카드 한 장의 데이터 — 제목·현재값·아이콘·총계 라벨/값. 라벨·숫자는 소비 앱이 공급(도메인 중립).
 */
export interface OverviewItem {
  title: string;
  value: number;
  icon: string;
  totalTitle: string;
  totalValue: number;
}

/**
 * 통계카드 아이콘 타일의 색 한 벌 — 타일 배경 + 아이콘 색. 카드 위치(index)에 따라 순환 적용해
 * 무지개가 아니라 포인트색 계열(블루·info·teal·violet) 4색으로 카드별 변별을 준다(시안 §6.9).
 */
const TILE_ACCENTS = [
  { tile: 'bg-accent-weak', icon: 'text-primary' },
  { tile: 'bg-info-weak', icon: 'text-info' },
  { tile: 'bg-teal-weak', icon: 'text-teal' },
  { tile: 'bg-violet-weak', icon: 'text-violet' },
];

/**
 * 분석 개요 — 4장의 통계카드를 반응형 그리드(1→2→4열)로 깐다.
 * 각 카드는 [제목 + 색별 아이콘 타일] 헤더 → 큰 KPI 숫자(차오르는 CountTo) → 구분선 → [총계 라벨·값] 으로
 * 구성된다(시안 §6.9 레이아웃). 데이터는 props 로만 받는다(L1 비침투).
 */
export function AnalysisOverview({ items }: { items: OverviewItem[] }) {
  return (
    <div className="grid grid-cols-1 gap-[18px] md:grid-cols-2 lg:grid-cols-4">
      {items.map((item, index) => {
        const accent = TILE_ACCENTS[index % TILE_ACCENTS.length];
        return (
          // 진입 시 아래에서 부드럽게 떠오른다(카드별 stagger). reduced-motion 은 토큰이 무력화. hover lift=interactive.
          <Card
            key={item.title}
            interactive
            className="animate-[fadeUp_0.5s_var(--ease-ios)_both] px-6 py-[1.375rem]"
            style={{ animationDelay: `${index * 0.06}s` }}
          >
            <div className="mb-3.5 flex items-start justify-between">
              <span className="type-section text-foreground">{item.title}</span>
              {/* 색별 아이콘 타일 — 카드 위치마다 다른 포인트 계열 색(타일 배경+아이콘) */}
              <span
                className={`flex size-[38px] shrink-0 items-center justify-center rounded-tile ${accent.tile}`}
              >
                <DynamicIcon name={item.icon} className={`size-5 ${accent.icon}`} />
              </span>
            </div>
            {/* KPI 숫자 — 큰 표제(34/800·-0.03em). 마운트 시 0→값으로 차오른다. */}
            <CountTo
              endVal={item.value}
              className="mb-4 block type-title text-[2.125rem] tracking-[-0.03em] text-foreground"
            />
            <div className="mb-3 h-px bg-line-soft" />
            <div className="flex items-center justify-between">
              <span className="type-meta text-muted-foreground">{item.totalTitle}</span>
              <span className="text-sm font-bold text-foreground">
                {item.totalValue.toLocaleString()}
              </span>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
