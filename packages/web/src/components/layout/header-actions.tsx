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
import { CommandMenuButton } from '@metaframe/web/components/layout/command-palette';
import { ThemeDrawer } from '@metaframe/web/components/layout/theme-drawer';
import { ThemeToggle } from '@metaframe/web/components/layout/theme-toggle';
import { FullScreenToggle } from '@metaframe/web/components/layout/full-screen-toggle';
import { NotificationBell } from '@metaframe/web/components/layout/notification-bell';
import type { NotificationItem } from '@metaframe/web/components/layout/notification-bell';
import { TenantSwitcher } from '@metaframe/web/components/layout/tenant-switcher';
import { messages } from '@metaframe/web/lib/messages';
import { logout as logoutRequest } from '@metaframe/web/lib/auth-client';

/** 셸 계정 표기 — 인증 호스트의 현재 사용자. 인증을 안 켰으면 null(데모 표기로 폴백). */
export interface AccountInfo {
  name: string;
  loginId: string;
}

/**
 * 헤더 우측 위젯 묶음 — 셸 헤더에 놓이는 상호작용 위젯들(§7.0 C). 셸(AppShell)의 headerActions 슬롯에 들어간다.
 *
 * 역할: ① 활성 도메인 선택기(플랫폼 운영자만) ② ⌘K 검색 버튼 ③ 테마 빠른 토글(다크/라이트) ④ 전체화면
 * 토글 ⑤ 알림 벨(알림이 주입된 경우) ⑥ 테마 설정 드로어 ⑦ 사용자 메뉴(계정·로그아웃)를 한 줄에 둔다. 인증
 * 호스트면 계정 메뉴에 로그인한 사용자 이름·아이디를 보이고, 로그아웃은 세션을 파기(POST /auth/logout)한 뒤
 * 로그인 화면으로 보낸다. 인증을 안 켠 호스트(account=null)는 데모 계정 표기로 폴백하고, 로그아웃은 로그인
 * 화면 이동만 한다. 셸 모양은 vben 으로 바뀌어도 이 위젯들의 기능은 그대로다(껍데기=vben·알맹이=기능).
 */
export function HeaderActions({
  account,
  isSuper = false,
  isAdmin = false,
  notifications,
}: {
  // 인증 호스트의 현재 사용자(셸 RSC 가 getMe 로 받아 주입). 미인증/미도입이면 null.
  account?: AccountInfo | null;
  // 플랫폼 운영자(super) 여부 — true 면 활성 도메인 선택기를 보인다.
  isSuper?: boolean;
  // 도메인 운영자(admin) 여부 — 계정 역할 배지를 가른다(super > admin > 일반).
  isAdmin?: boolean;
  // 알림 목록 — 소비 앱이 공급(없으면 알림 벨을 숨긴다). 표시·읽음 상호작용만 L1 이 책임진다.
  notifications?: NotificationItem[];
}) {
  const router = useRouter();

  async function onLogout() {
    // 세션 파기는 멱등 — 인증 미도입이어도 무시되고, 어느 경우든 로그인 화면으로 보낸다.
    await logoutRequest();
    toast(messages.account.logout);
    router.push('/login');
  }

  // 역할 배지 — super/admin 은 포인트 컬러 틴트로 또렷이, 일반은 중립으로(클릭 전에도 상시 노출).
  const role = messages.account.role;
  const roleLabel = isSuper ? role.super : isAdmin ? role.admin : role.member;
  const privileged = isSuper || isAdmin;
  const displayName = account ? account.name : messages.account.label;

  return (
    <>
      {/* 플랫폼 운영자만 보이는 활성 도메인 선택기 — 데이터를 볼 테넌트를 고른다. */}
      {isSuper && <TenantSwitcher />}
      <CommandMenuButton />
      {/* 테마 빠른 토글 — 드로어 없이 다크/라이트 한 번에 전환. */}
      <ThemeToggle />
      {/* 전체화면 토글 — 브라우저 전체화면 진입/해제. */}
      <FullScreenToggle />
      {/* 알림 벨 — 알림이 주입된 경우만. 표시·읽음만 L1, 데이터는 소비 앱이 공급. */}
      {notifications && <NotificationBell items={notifications} />}
      {/* 테마 설정 진입 — 우측 시트로 색·모드·둥근 정도·글자 크기·레이아웃을 바꾼다. */}
      <ThemeDrawer />
      <DropdownMenu>
        {/* 계정 이름 + 역할 배지를 상시 보인다(클릭 전에도) — 클릭하면 로그아웃 메뉴가 열린다. */}
        <DropdownMenuTrigger
          className="inline-flex h-9 max-w-[14rem] items-center gap-2 rounded-md border border-input bg-background py-1 pl-2 pr-2.5 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={messages.account.menu}
        >
          <User className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium">{displayName}</span>
          <span
            className={
              privileged
                ? 'shrink-0 rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary'
                : 'shrink-0 rounded-md border border-input bg-muted px-1.5 py-0.5 text-xs text-muted-foreground'
            }
          >
            {roleLabel}
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>
            <div>{account ? account.name : messages.account.label}</div>
            <div className="text-xs font-normal text-muted-foreground">
              {account ? account.loginId : messages.account.email}
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onLogout}>
            <LogOut className="h-4 w-4" />
            {messages.account.logout}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
