'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Boxes, ChevronDown, PanelLeft, PanelLeftClose } from 'lucide-react';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';
import type { NavEntry, NavGroup, NavLink } from '@metaframe/web/lib/nav';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/** 경로가 링크(또는 그 하위)에 해당하면 활성. */
function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * 사이드바 내부 콘텐츠 — 브랜드 마크 + 메뉴 트리 + 접기/펼치기 토글. 데스크톱 고정 사이드바와 모바일 시트가 함께 쓴다.
 *
 * 역할: 서버에서 받은 메뉴 트리(NavEntry[])를 렌더한다 — 상위 MENU 는 접고/펴는 그룹 헤더, 하위 SCREEN 은 링크.
 * 현재 경로와 일치하는 링크를 강조하고(§7.0 A), 자식이 활성인 그룹은 자동으로 펼친다. 메뉴를 누르면
 * onNavigate 로 부모(모바일 시트)가 시트를 닫는다. collapsed 면 라벨·그룹 헤더를 숨겨 자식 링크의 아이콘만
 * 보이고(데스크톱 접힘), onToggle 이 있으면 상단 브랜드 라인 우측에 접기/펼치기 버튼을 둔다(접힘에서는
 * 토글만 남아 펼치기 가능). 폭 전환 중 라벨이 줄바꿈으로 세로 쌓이지 않게 한 줄 고정+넘침 클리핑한다.
 * 메뉴가 비면 원인을 짚는다(침묵 금지).
 */
export function SidebarNav({
  items,
  brandName,
  onNavigate,
  collapsed = false,
  onToggle,
  showBrand = true,
}: {
  items: NavEntry[];
  // 셸 상단 상호명 — 서비스(L2)가 자기 브랜딩을 주입한다(프레임워크는 서비스 이름을 모른다).
  brandName: string;
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggle?: () => void;
  // false 면 자체 브랜드 라인을 그리지 않는다 — 새 셸은 로고·토글을 셸이 직접 배치한다.
  showBrand?: boolean;
}) {
  return (
    <div className="flex h-full flex-col">
      {/* 브랜드 라인 — 좌측 브랜드 마크 + 우측 접기/펼치기 토글(데스크톱만). 접히면 토글만 남아 펼치기 가능 */}
      {showBrand && (
      <div
        className={cn(
          'flex h-14 items-center overflow-hidden border-b border-sidebar-border',
          collapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        {!collapsed && (
          // 상호명(로고) 클릭 = 기본 화면(/dashboard)으로 — 어드민 관례의 "홈" 도착지.
          <Link
            href="/dashboard"
            onClick={onNavigate}
            className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Boxes className="h-5 w-5 shrink-0 text-primary" />
            <span className="truncate text-sm font-semibold">{brandName}</span>
          </Link>
        )}
        {/* 접힘(w-16)에는 토글과 브랜드 아이콘이 한 줄에 안 들어가 토글만 남긴다(펼치기 우선). 모바일 시트(onToggle 없음)는 브랜드만 */}
        {collapsed && !onToggle && <Boxes className="h-5 w-5 shrink-0 text-primary" />}
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            title={collapsed ? messages.nav.expand : messages.nav.collapse}
            aria-label={collapsed ? messages.nav.expand : messages.nav.collapse}
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sidebar-foreground transition-colors',
              'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            )}
          >
            {collapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>
      )}

      {/* 메뉴 트리 — 폭 전환 중 nowrap 라벨이 가로로 넘치지 않게 클리핑 */}
      <nav className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden p-2">
        {items.length === 0 && !collapsed && (
          <p className="px-3 py-2 text-sm text-muted-foreground">{messages.nav.empty}</p>
        )}
        {items.map((entry) =>
          entry.kind === 'group' ? (
            <NavGroupItem
              key={`group:${entry.title}`}
              group={entry}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ) : (
            <NavLinkItem
              key={entry.href}
              link={entry}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ),
        )}
      </nav>
    </div>
  );
}

/** 이동 가능한 화면 링크 한 줄 — 현재 경로면 강조한다. collapsed 면 아이콘만(라벨은 title 툴팁). */
function NavLinkItem({
  link,
  collapsed = false,
  onNavigate,
}: {
  link: NavLink;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = isActivePath(pathname, link.href);
  return (
    <Link
      href={link.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? link.title : undefined}
      className={cn(
        'group relative flex items-center gap-3 overflow-hidden rounded-md px-3 py-2 type-cell-key transition-[color,background-color,transform] ease-ios',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        'hover:scale-[1.04]', // 항목 자체가 살짝 커진다(시안 §6.10)
        collapsed && 'justify-center px-0',
        // 활성=옅은 포인트 틴트+포인트 글자(굵게 700)+좌 3px 포인트 바(아래)·솔리드 진파랑 채움 금지(§7.3)
        active
          ? 'bg-accent-weak font-bold text-primary'
          : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
      )}
    >
      {/* 활성 표식 — 좌측 3px 포인트 바(시안). collapsed 에선 가운데 정렬이라 숨긴다. */}
      {active && !collapsed && (
        <span aria-hidden className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-primary" />
      )}
      {/* hover 시 아이콘이 살짝 커진다(vben menu 동형·scale 1.2) — 메뉴 항목에 생기를 준다. */}
      <DynamicIcon name={link.icon} className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-[1.2]" />
      {/* 폭 전환 중 줄바꿈(세로 쌓임) 방지 — 한 줄 고정, 넘침은 부모 overflow-hidden 이 클리핑 */}
      {!collapsed && <span className="whitespace-nowrap">{link.title}</span>}
    </Link>
  );
}

/**
 * 상위 메뉴(MENU) 그룹 — 클릭하면 자식을 접고/편다. 자식 경로가 활성이면 자동으로 펼친 채 시작한다.
 * collapsed(아이콘만) 모드에선 그룹 헤더를 숨기고 자식 링크 아이콘만 평면으로 노출한다(좁은 폭에서 단순화).
 */
function NavGroupItem({
  group,
  collapsed = false,
  onNavigate,
}: {
  group: NavGroup;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  // 자식(직계 링크) 중 하나라도 활성이면 그룹을 펼친 상태로 본다.
  const childActive = group.children.some(
    (child) => child.kind === 'link' && isActivePath(pathname, child.href),
  );
  const [open, setOpen] = React.useState(childActive);
  // 다른 경로에서 이 그룹의 자식으로 이동하면(childActive 가 참이 되면) 자동으로 펼친다.
  React.useEffect(() => {
    if (childActive) setOpen(true);
  }, [childActive]);

  // 접힌 사이드바: 그룹 헤더 없이 자식 링크를 아이콘만으로 평면 노출(기존 단순 동작 유지).
  if (collapsed) {
    return (
      <>
        {group.children.map((child) =>
          child.kind === 'group' ? (
            <NavGroupItem key={`group:${child.title}`} group={child} collapsed onNavigate={onNavigate} />
          ) : (
            <NavLinkItem key={child.href} link={child} collapsed onNavigate={onNavigate} />
          ),
        )}
      </>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={cn(
          'group flex w-full items-center gap-3 overflow-hidden rounded-md px-3 py-2 type-cell-key transition-colors',
          'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        )}
      >
        {/* hover 시 아이콘이 살짝 커진다(vben menu 동형·scale 1.2). */}
        <DynamicIcon name={group.icon} className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-[1.2]" />
        {/* 폭 전환 중 줄바꿈 방지 — 한 줄 고정 + 자체 클리핑(flex-1 이라 truncate 로 말줄임) */}
        <span className="flex-1 truncate text-left">{group.title}</span>
        {/* 펼침=아래, 접힘=오른쪽(−90°). 회전만 바꿔 레이아웃 시프트 없음 */}
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 transition-transform', !open && '-rotate-90')}
          aria-hidden
        />
      </button>
      {/* 서브메뉴 펼침/접힘 — grid-rows 0fr↔1fr 트랜지션으로 높이를 부드럽게 늘렸다 줄인다(vben collapse 0.2s
          동형). 자식은 항상 렌더해 두고(애니 대상) 닫혔을 때 overflow-hidden 으로 클리핑한다. */}
      <div
        className={cn(
          'grid transition-[grid-template-rows] duration-200 ease-in-out',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
        aria-hidden={!open}
      >
        <div className="overflow-hidden">
          <div className="ml-3 mt-1 space-y-1 border-l border-sidebar-border pl-3">
            {group.children.map((child) =>
              child.kind === 'group' ? (
                <NavGroupItem key={`group:${child.title}`} group={child} onNavigate={onNavigate} />
              ) : (
                <NavLinkItem key={child.href} link={child} onNavigate={onNavigate} />
              ),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
