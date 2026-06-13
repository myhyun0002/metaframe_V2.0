'use client';

import * as React from 'react';
import { Checkbox } from '@metaframe/web/components/ui/checkbox';

/**
 * 배정 체크리스트 — "여러 항목 중 보유한 것을 체크로 켜고 끄는" 다중 부여/회수 UI 의 공용 컴포넌트.
 * 역할↔계정, 계정↔역할처럼 같은 성격의 화면이 제각각(체크리스트·칩+드롭다운)으로 갈라지지 않게, 한 가지
 * 체크박스 리스트 모양으로 통일하는 단일 출처다(vben 다중선택 트리와 동형의 디자인 언어).
 *
 * 역할: 전체 항목을 행으로 나열하고, checked 에 든 항목만 켜서 보인다. 한 행을 토글하면 onToggle(id)로 알려
 *       부모가 부여/회수 API 를 호출한다(토글 정책·낙관 반영은 부모 소유). 체크박스는 공용 Checkbox 로
 *       그려 토큰 색(포인트 컬러 채움)·둥근 모서리·접근성을 다른 화면과 일치시킨다.
 * 운영: 처리 중에는 busy 로 전 행을 비활성해 중복 토글을 막는다. 항목이 0건이면 emptyText 로 빈 상태를
 *       명시한다(빈 화면 금지·§7.5). 최대 높이를 넘으면 리스트 내부에서 스크롤한다.
 */

export interface AssignmentItem {
  /** 항목 식별자 — checked 판정·onToggle 인자. */
  id: string;
  /** 주 라벨(로그인 id·역할명 등). */
  primary: string;
  /** 보조 라벨(이름·설명 등) — 없으면 생략. */
  secondary?: string | null;
}

interface AssignmentListProps {
  /** 나열할 전체 항목. */
  items: AssignmentItem[];
  /** 현재 보유(켜짐) 항목 id 집합. */
  checked: Set<string>;
  /** 한 항목을 토글 — 부모가 부여/회수를 수행한다. */
  onToggle: (id: string) => void;
  /** 처리 중 전 행 비활성. */
  busy?: boolean;
  /** 리스트 상단 캡션(예: "전체 계정 (12)") — 없으면 헤더 줄을 생략. */
  caption?: React.ReactNode;
  /** 항목이 0건일 때 보일 문구. */
  emptyText: React.ReactNode;
  /** 각 행 체크박스의 접근명 생성기. */
  itemAriaLabel: (item: AssignmentItem) => string;
}

export function AssignmentList({
  items,
  checked,
  onToggle,
  busy = false,
  caption,
  emptyText,
  itemAriaLabel,
}: AssignmentListProps) {
  if (items.length === 0) {
    return <p className="py-6 text-sm text-muted-foreground">{emptyText}</p>;
  }
  return (
    <div className="overflow-hidden rounded-md border border-border">
      {caption && (
        <div className="border-b bg-muted/30 px-3 py-1.5 text-xs font-medium text-muted-foreground">
          {caption}
        </div>
      )}
      <ul className="max-h-[60vh] divide-y overflow-auto">
        {items.map((item) => {
          const on = checked.has(item.id);
          return (
            <li key={item.id} className="flex items-center gap-2.5 px-3 py-2 text-sm">
              <Checkbox
                checked={on}
                disabled={busy}
                onCheckedChange={() => onToggle(item.id)}
                aria-label={itemAriaLabel(item)}
              />
              <span className="font-medium">{item.primary}</span>
              {item.secondary && <span className="text-muted-foreground">{item.secondary}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
