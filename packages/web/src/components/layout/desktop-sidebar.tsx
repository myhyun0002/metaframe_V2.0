'use client';

import * as React from 'react';
import { SidebarNav } from '@metaframe/web/components/layout/sidebar-nav';
import type { NavEntry } from '@metaframe/web/lib/nav';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 데스크톱 고정 사이드바 — 접기/펼치기(collapsible) 상태를 들고 폭을 바꾸는 클라이언트 셸 조각.
 *
 * 역할: 넓은 화면에서 좌측에 붙는 사이드바. 토글로 펼침(라벨 보임, w-64)↔접힘(아이콘만, w-16)을 오간다.
 * 접힘 상태는 localStorage 에 저장해 새로고침 후에도 유지한다. 좁은 화면에선 숨고 모바일 시트가 대신한다.
 */
const STORAGE_KEY = 'sidebar:collapsed';

export function DesktopSidebar({
  items,
  brandName,
}: {
  items: NavEntry[];
  // 상단 상호명 — 서비스(L2)가 주입한다.
  brandName: string;
}) {
  const [collapsed, setCollapsed] = React.useState(false);

  // 저장된 접힘 상태를 마운트 후 복원(SSR-클라 불일치 방지 위해 초기엔 펼침으로 시작)
  React.useEffect(() => {
    setCollapsed(localStorage.getItem(STORAGE_KEY) === '1');
  }, []);

  function toggle() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      return next;
    });
  }

  return (
    <aside
      className={cn(
        'hidden shrink-0 border-r border-sidebar-border bg-sidebar transition-[width] md:block',
        collapsed ? 'w-16' : 'w-64',
      )}
    >
      <div className="h-full">
        <SidebarNav items={items} brandName={brandName} collapsed={collapsed} onToggle={toggle} />
      </div>
    </aside>
  );
}
