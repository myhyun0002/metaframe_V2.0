'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Home } from 'lucide-react';
import type { NavItem } from '@metaframe/web/lib/nav';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 상단바 브레드크럼 — 현재 경로를 "홈 / 현재 페이지"처럼 경로 기반으로 보여준다(§7.0 A).
 *
 * 역할: URL 세그먼트를 잘라 서버에서 받은 메뉴(NavItem[])의 라벨로 매핑해 현재 위치 경로를 만든다. 마지막
 * 조각이 현재 페이지(굵게·링크 아님)이고 앞 조각들은 상위로 가는 링크다. 메뉴가 깊어지면(중첩)
 * 세그먼트가 늘어 자동으로 길어진다 — 지금은 1뎁스라 홈 + 현재 페이지다.
 */
export function Breadcrumb({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const segments = pathname.split('/').filter(Boolean);

  // 각 세그먼트를 누적 경로 + 메뉴 라벨(없으면 세그먼트 원문)로 변환
  const crumbs = segments.map((segment, index) => {
    const href = '/' + segments.slice(0, index + 1).join('/');
    const item = items.find((nav) => nav.href === href);
    return { label: item?.title ?? segment, href };
  });

  return (
    <nav aria-label={messages.nav.breadcrumb} className="flex min-w-0 items-center gap-1.5 text-sm">
      <Link
        href="/"
        className="inline-flex items-center text-muted-foreground transition-colors hover:text-foreground"
        aria-label={messages.nav.home}
      >
        <Home className="h-4 w-4" />
      </Link>
      {crumbs.map((crumb, index) => {
        const isLast = index === crumbs.length - 1;
        return (
          <span key={crumb.href} className="flex min-w-0 items-center gap-1.5">
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />
            {isLast ? (
              <span className="truncate font-semibold text-foreground" aria-current="page">
                {crumb.label}
              </span>
            ) : (
              <Link
                href={crumb.href}
                className="truncate text-muted-foreground transition-colors hover:text-foreground"
              >
                {crumb.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
