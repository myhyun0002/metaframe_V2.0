'use client';

import { useRouter } from 'next/navigation';
import { LogOut, User } from 'lucide-react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@metaframe/web/components/ui/dropdown-menu';
import { MobileNav } from '@metaframe/web/components/layout/mobile-nav';
import { Breadcrumb } from '@metaframe/web/components/layout/breadcrumb';
import { CommandMenuButton } from '@metaframe/web/components/layout/command-palette';
import type { NavEntry, NavItem } from '@metaframe/web/lib/nav';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 상단바 — 셸의 가로 헤더(§7.0 A·C).
 *
 * 역할: ① 모바일 햄버거(메뉴 시트 — 그룹 트리) ② 경로 기반 브레드크럼(현재 위치 — 평면 화면 목록)
 * ③ ⌘K 검색 버튼 ④ 사용자 메뉴(데모 계정·로그아웃)를 한 줄에 둔다. 로그아웃은 인증 로직이 아직
 * 없으므로 로그인 화면(껍데기)으로 보내고 토스트로 피드백만 준다.
 */
export function AppTopbar({
  navItems,
  navTree,
  brandName,
  brandTagline,
}: {
  navItems: NavItem[];
  navTree: NavEntry[];
  // 모바일 시트 접근성 제목/설명에 쓸 브랜딩 — 서비스(L2)가 주입한다.
  brandName: string;
  brandTagline: string;
}) {
  const router = useRouter();

  function onLogout() {
    toast(messages.account.logout);
    router.push('/login');
  }

  return (
    <header className="flex h-14 items-center gap-3 border-b bg-background px-4">
      <MobileNav items={navTree} brandName={brandName} brandTagline={brandTagline} />
      <Breadcrumb items={navItems} />
      <div className="ml-auto flex items-center gap-2">
        <CommandMenuButton />
        <DropdownMenu>
          <DropdownMenuTrigger
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-input bg-background text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={messages.account.menu}
          >
            <User className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>
              <div>{messages.account.label}</div>
              <div className="text-xs font-normal text-muted-foreground">
                {messages.account.email}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onLogout}>
              <LogOut className="h-4 w-4" />
              {messages.account.logout}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
