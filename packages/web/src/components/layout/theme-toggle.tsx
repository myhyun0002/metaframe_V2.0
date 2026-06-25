'use client';

import * as React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@metaframe/web/lib/theme/theme-provider';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 테마 빠른 토글 — 드로어를 열지 않고 라이트↔다크를 한 번에 바꾸는 헤더 위젯.
 *
 * 역할: 현재 화면에 실제로 적용된 다크 여부(문서 루트의 .dark 클래스)를 읽어 해/달 아이콘을 보이고,
 * 누르면 반대 모드로 setTheme 한다(테마 엔진 실구동 — mode='auto' 든 무엇이든 명시 모드로 고정한다).
 * 실제 적용 결과를 보므로 auto 모드에서 OS 가 다크여도 아이콘이 어긋나지 않는다.
 */
export function ThemeToggle() {
  const { setTheme } = useTheme();
  const isDark = useIsDark();
  const label = messages.widget.themeToggle;
  return (
    <button
      type="button"
      onClick={() => setTheme({ mode: isDark ? 'light' : 'dark' })}
      title={label}
      aria-label={label}
      className="flex h-[38px] w-[38px] items-center justify-center rounded-[11px] text-foreground/70 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

/** 문서 루트의 `.dark` 클래스를 구독해 실제 다크 여부를 돌려준다 — 테마 엔진이 적용한 결과를 본다. */
function useIsDark(): boolean {
  const [dark, setDark] = React.useState(false);
  React.useEffect(() => {
    const root = document.documentElement;
    const read = () => setDark(root.classList.contains('dark'));
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return dark;
}
