'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from '@metaframe/web/components/ui/command';
import { DynamicIcon } from '@metaframe/web/components/ui/dynamic-icon';
import type { NavItem } from '@metaframe/web/lib/nav';
import { messages } from '@metaframe/web/lib/messages';

/**
 * ⌘K 커맨드 팔레트 — 어디서든 키보드로 메뉴에 바로 점프하는 셸 기능(§7.0 A·E).
 *
 * 역할: 전역 컨텍스트로 열림 상태를 들고, ⌘K(Mac)/Ctrl+K(Win) 단축키와 상단바 검색 버튼 양쪽에서
 * 열 수 있게 한다. 항목은 서버에서 받은 메뉴(NavItem[], 사이드바와 동일 출처)를 그대로 쓴다 — 선택하면 그
 * 경로로 이동하고 팔레트를 닫는다.
 */
interface CommandPaletteContextValue {
  setOpen: (open: boolean) => void;
}

const CommandPaletteContext = React.createContext<CommandPaletteContextValue | null>(null);

export function useCommandPalette() {
  const ctx = React.useContext(CommandPaletteContext);
  if (!ctx) throw new Error('useCommandPalette must be used within CommandPaletteProvider');
  return ctx;
}

export function CommandPaletteProvider({
  items,
  children,
}: {
  items: NavItem[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();

  // ⌘K / Ctrl+K 로 팔레트 토글
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <CommandPaletteContext.Provider value={{ setOpen }}>
      {children}
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title={messages.command.open}
        description={messages.command.placeholder}
      >
        <CommandInput placeholder={messages.command.placeholder} />
        <CommandList>
          <CommandEmpty>{messages.command.empty}</CommandEmpty>
          <CommandGroup heading={messages.command.group}>
            {items.map((item) => {
              return (
                <CommandItem key={item.href} value={item.title} onSelect={() => go(item.href)}>
                  <DynamicIcon name={item.icon} className="h-4 w-4 text-muted-foreground" />
                  {item.title}
                </CommandItem>
              );
            })}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </CommandPaletteContext.Provider>
  );
}

/** 상단바에 두는 ⌘K 검색 버튼 — 클릭하면 팔레트를 연다. */
export function CommandMenuButton() {
  const { setOpen } = useCommandPalette();
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={messages.command.openAria}
      className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Search className="h-4 w-4" />
      <span className="hidden sm:inline">{messages.command.open}</span>
      <kbd className="hidden rounded border bg-muted px-1.5 font-sans text-xs sm:inline">⌘K</kbd>
    </button>
  );
}
