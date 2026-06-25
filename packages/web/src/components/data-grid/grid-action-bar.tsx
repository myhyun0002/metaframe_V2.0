'use client';

import * as React from 'react';
import { Button, type ButtonProps } from '@metaframe/web/components/ui/button';
import {
  ACTION_UI,
  buttonHandlers,
  type ButtonContext,
  type GridButton,
} from '@metaframe/web/lib/grid/buttons';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';
import { messages } from '@metaframe/web/lib/messages';
import type { ButtonPosition } from '@metaframe/web/lib/api';

/**
 * 그리드 4분면 액션 바 — 한 줄(상단 또는 하단)의 좌/우 버튼 그룹을 그린다.
 *
 * 역할: 정규화 버튼(GridButton)을 위치(분면)별로 갈라 좌측 그룹·우측 그룹으로 배치하고(같은 위치는
 *  rank 순), 각 버튼의 동작·비활성·로딩을 액션 레지스트리(buttons.ts)의 룩업으로 정한다 — 버튼 모양과
 *  동작이 메타/스펙 데이터만으로 결정된다(분기 없음).
 * 운영: DraftGrid 가 상단(top-*)·하단(bottom-*) 두 줄로 마운트한다. 그릴 버튼이 없는 줄은 렌더하지
 *  않는다(레이아웃 빈 줄 0). 저장 버튼 옆에는 미저장 변경 카운트를 함께 보인다(§7.5).
 */

// 버튼 스타일 키(코드그룹 BUTTON_STYLE) → 버튼 variant. primary=포인트 솔리드(행 추가·조회)·
// default=soft accent(저장·적용)·danger=soft coral(삭제). 목록은 DB 가 권위지만 시각 매핑은 여기(코드)가
// 한다 — 매핑 없는 키는 중립으로 떨어진다(시안 툴바 4종 톤).
const STYLE_VARIANT: Record<string, ButtonProps['variant']> = {
  primary: 'default',
  default: 'soft-accent',
  danger: 'soft-destructive',
};

/** 같은 분면 안의 정렬 — rank asc, 동률이면 key asc(메타 조립 정렬과 동일 규칙). */
function byRank(a: GridButton, b: GridButton): number {
  return a.rank !== b.rank ? a.rank - b.rank : a.key.localeCompare(b.key);
}

function ActionButton({ button, ctx, changeCount }: { button: GridButton; ctx: ButtonContext; changeCount: number }) {
  const ui = ACTION_UI[button.action];
  // 비동기 핸들러(서버 액션·내보내기 등)의 라운드트립 중 로딩 — 그 버튼만 스피너+비활성(§7.5).
  const [pending, setPending] = React.useState(false);
  async function run() {
    const result = buttonHandlers[button.action](ctx, button);
    if (!(result instanceof Promise)) return; // 동기 핸들러는 즉시 끝 — 로딩 없음
    setPending(true);
    try {
      await result; // 실패 안내는 핸들러가 토스트로 처리한다(여기선 로딩 해제만)
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      {/* 미저장 변경 행 수 — 저장 버튼 바로 옆에 붙어 "저장할 게 있음"을 보인다(§7.5) */}
      {button.action === 'save' && changeCount > 0 && (
        <span className="type-meta text-primary">{messages.builder.grid.changes(changeCount)}</span>
      )}
      <Button
        type="button"
        size="sm"
        // 툴바 픽셀(시안 §4.3) — 38h·radius12·아이콘17. variant 가 색/호버 lift 를 가진다.
        className="h-[38px] rounded-xl px-5"
        variant={STYLE_VARIANT[button.style] ?? 'secondary'}
        loading={pending || (ui?.busy?.(ctx) ?? false)}
        disabled={pending || (ui?.disabled?.(ctx) ?? false)}
        onClick={() => void run()}
      >
        {/* 아이콘 키는 동적 해석(미등록 키=아이콘 생략·텍스트만) — 새 ICON 코드값이 그대로 보인다 */}
        {button.icon && <DynamicIcon name={button.icon} fallback="none" className="h-[17px] w-[17px]" />}
        {button.text}
      </Button>
    </>
  );
}

/** 상단/하단 한 줄 — 좌측 분면과 우측 분면을 justify-between 으로 배치한다(버튼 0개면 줄 자체를 안 그린다). */
export function GridActionBar({
  side,
  buttons,
  ctx,
  changeCount,
}: {
  side: 'top' | 'bottom';
  buttons: GridButton[]; // 이미 노출 필터(visibleButtons)를 거친 정규화 버튼들
  ctx: ButtonContext;
  changeCount: number; // 미저장 변경 행 수(저장 버튼 옆 표시)
}) {
  const at = (position: ButtonPosition) => buttons.filter((b) => b.position === position).sort(byRank);
  const left = at(`${side}-left`);
  const right = at(`${side}-right`);
  if (left.length === 0 && right.length === 0) return null;
  return (
    <div className="flex shrink-0 items-center justify-between gap-2" data-action-bar={side}>
      <div className="flex flex-wrap items-center gap-2">
        {left.map((b) => (
          <ActionButton key={b.key} button={b} ctx={ctx} changeCount={changeCount} />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {right.map((b) => (
          <ActionButton key={b.key} button={b} ctx={ctx} changeCount={changeCount} />
        ))}
      </div>
    </div>
  );
}
