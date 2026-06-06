'use client';

import * as React from 'react';
import { Menu } from 'lucide-react';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@metaframe/web/components/ui/dialog';
import { SidebarNav } from '@metaframe/web/components/layout/sidebar-nav';
import type { NavEntry } from '@metaframe/web/lib/nav';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 모바일 사이드바 — 좁은 화면에서 햄버거로 여는 좌측 시트(§7.0 E 반응형).
 *
 * 역할: 데스크톱 고정 사이드바가 숨는 화면폭에서, 햄버거 버튼으로 동일한 메뉴(SidebarNav)를 시트로
 * 띄운다. 메뉴를 누르면 onNavigate 로 시트를 닫아 바로 이동한 화면이 보이게 한다.
 */
export function MobileNav({
  items,
  brandName,
  brandTagline,
}: {
  items: NavEntry[];
  // 시트 접근성 제목/설명용 브랜딩 — 서비스(L2)가 주입한다.
  brandName: string;
  brandTagline: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className="inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
        aria-label={messages.nav.openMenu}
      >
        <Menu className="h-5 w-5" />
      </DialogTrigger>
      <DialogContent side="left" showClose={false} className="bg-sidebar p-0">
        <DialogTitle className="sr-only">{brandName} 메뉴</DialogTitle>
        <DialogDescription className="sr-only">{brandTagline}</DialogDescription>
        <SidebarNav items={items} brandName={brandName} onNavigate={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
