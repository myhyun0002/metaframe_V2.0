'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@metaframe/web/components/ui/dropdown-menu';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';
import type { NavEntry, NavLink } from '@metaframe/web/lib/nav';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 셸 메뉴 렌더 — 레이아웃 모드별로 같은 메뉴 트리를 다른 형태로 그리는 조각들.
 *
 * 역할: 7 레이아웃 모드 중 사이드바형(수직)을 뺀 형태를 담당한다 — 헤더 가로 메뉴(header-nav·
 * header-mixed-nav 상단)와 믹스드 1단 아이콘 컬럼(sidebar-mixed-nav). 수직 메뉴는 SidebarNav 가 그대로
 * 맡는다. 모두 같은 NavEntry 트리(DB 메뉴)에서 나오므로 모드를 바꿔도 메뉴 출처는 한 곳이다(§7.1).
 */

/** 경로가 링크(또는 그 하위)에 해당하면 활성. */
function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** 그룹(또는 그 자손) 안에 현재 경로의 링크가 있으면 활성 — 상위 항목 강조용. 셸도 라우트로 활성 상위를 찾는다. */
export function entryContainsActive(pathname: string, entry: NavEntry): boolean {
  if (entry.kind === 'link') return isActivePath(pathname, entry.href);
  return entry.children.some((child) => entryContainsActive(pathname, child));
}

/** 그룹 아래의 모든 이동 가능한 링크를 깊이우선으로 펼친다(드롭다운 항목용). */
function flattenLinks(entry: NavEntry): NavLink[] {
  if (entry.kind === 'link') return [entry];
  return entry.children.flatMap(flattenLinks);
}

/**
 * 헤더 가로 메뉴 — 상위 항목을 한 줄로 늘어놓고, 그룹은 드롭다운으로 자식을 편다.
 * header-nav(전체 메뉴 상단)와 header-mixed-nav(상위만 상단·자식은 사이드바)에서 쓴다.
 */
export function HeaderMenu({
  items,
  topLevelOnly = false,
}: {
  items: NavEntry[];
  // true 면 그룹의 자식을 펴지 않고 상위만 보인다(header-mixed-nav — 자식은 사이드바가 그린다).
  // 상위 그룹을 누르면 그 그룹의 첫 화면으로 이동해 라우트가 바뀌고, 사이드바가 그 자식들로 갱신된다.
  topLevelOnly?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <nav className="flex min-w-0 items-center gap-1 overflow-x-auto">
      {items.map((entry) => {
        const active = entryContainsActive(pathname, entry);
        // 링크는 곧장 이동. 그룹은 (topLevelOnly 면) 첫 화면으로 이동하는 버튼, 아니면 드롭다운.
        if (entry.kind === 'link') {
          return <HeaderLinkItem key={entry.href} link={entry} active={active} />;
        }
        if (topLevelOnly) {
          const first = flattenLinks(entry)[0];
          return (
            <button
              key={`top:${entry.title}`}
              type="button"
              onClick={() => first && router.push(first.href)}
              className={cn(headerItemClass, active && headerItemActive)}
            >
              <DynamicIcon name={entry.icon} className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">{entry.title}</span>
            </button>
          );
        }
        return (
          <DropdownMenu key={`group:${entry.title}`}>
            <DropdownMenuTrigger className={cn(headerItemClass, active && headerItemActive)}>
              <DynamicIcon name={entry.icon} className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">{entry.title}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {flattenLinks(entry).map((link) => (
                <DropdownMenuItem key={link.href} asChild>
                  <Link href={link.href}>
                    <DynamicIcon name={link.icon} className="h-4 w-4 shrink-0" />
                    {link.title}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}
    </nav>
  );
}

const headerItemClass =
  'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const headerItemActive = 'bg-accent text-foreground';

function HeaderLinkItem({ link, active }: { link: NavLink; active: boolean }) {
  return (
    <Link href={link.href} className={cn(headerItemClass, active && headerItemActive)}>
      <DynamicIcon name={link.icon} className="h-4 w-4 shrink-0" />
      <span className="whitespace-nowrap">{link.title}</span>
    </Link>
  );
}

/**
 * 믹스드 1단 아이콘 컬럼 — 상위 항목을 아이콘+짧은 라벨로 세로로 쌓는다(sidebar-mixed-nav 80px).
 * 선택한 상위의 자식은 옆 2단 패널(SidebarNav)이 그린다. 상위가 링크면 클릭 시 곧장 이동한다.
 */
export function MixedIconColumn({
  items,
  activeTitle,
  onSelect,
}: {
  items: NavEntry[];
  // 현재 2단에 펼쳐진 상위 그룹의 제목(강조).
  activeTitle?: string;
  // 상위 항목 클릭 — 그룹이면 2단을 바꾸고, 링크면 부모가 이동을 처리한다.
  onSelect: (entry: NavEntry) => void;
}) {
  const pathname = usePathname();
  return (
    <div className="flex flex-col items-center gap-1 p-2">
      {items.map((entry) => {
        const active = entry.kind === 'group' ? activeTitle === entry.title : entryContainsActive(pathname, entry);
        const node = (
          <span
            className={cn(
              'flex w-full flex-col items-center gap-1 rounded-md px-1 py-2 text-center transition-colors',
              active
                ? 'bg-primary/10 text-primary'
                : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
            )}
          >
            <DynamicIcon name={entry.icon} className="h-5 w-5 shrink-0" />
            <span className="line-clamp-1 w-full text-[11px] leading-tight">{entry.title}</span>
          </span>
        );
        // 링크는 Link 로 곧장 이동, 그룹은 버튼으로 2단을 펼친다.
        return entry.kind === 'link' ? (
          <Link key={entry.href} href={entry.href} className="w-full" onClick={() => onSelect(entry)}>
            {node}
          </Link>
        ) : (
          <button key={`top:${entry.title}`} type="button" className="w-full" onClick={() => onSelect(entry)}>
            {node}
          </button>
        );
      })}
    </div>
  );
}
