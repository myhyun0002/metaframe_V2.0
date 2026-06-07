import Link from 'next/link';
import { messages } from '@/lib/messages';

/**
 * 데모 홈 커스텀 화면 — 메뉴 메타의 template='home' 이 pageMap 으로 찾아 렌더하는 화면(RSC).
 *
 * 역할: 하니스 안내와 스모크 출발점(설정 화면들) 링크를 보여준다. 내장 템플릿이 아닌 "커스텀 화면
 * 파일경로 라우팅" 규약이 실제로 동작하는지의 검증 대상이기도 하다 — 이 화면이 뜨면 pageMap 규약이 산 것.
 * 운영: 정적 안내만 있어 백엔드가 꺼져 있어도 본문은 뜬다(셸 메뉴는 빈 네비로 살아남는다).
 */

// 스모크 출발점 카드 — 라벨·설명은 메시지 단일 출처, 경로는 시드가 만드는 설정 화면들.
const LINKS = [
  { href: '/settings/menus', ...messages.home.links.menus },
  { href: '/settings/codes', ...messages.home.links.codes },
  { href: '/settings/entities', ...messages.home.links.entities },
  { href: '/settings/terms', ...messages.home.links.terms },
];

export default function HomeScreen() {
  const m = messages.home;
  return (
    <div className="flex h-full min-h-0 flex-col gap-6 overflow-auto">
      <header className="shrink-0">
        <h1 className="text-xl font-bold tracking-tight">{m.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{m.subtitle}</p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-lg border p-4 transition-colors hover:border-primary hover:bg-accent"
          >
            <p className="font-semibold">{link.label}</p>
            <p className="mt-1 text-sm text-muted-foreground">{link.desc}</p>
          </Link>
        ))}
      </section>

      <p className="text-sm text-muted-foreground">{m.guide}</p>
    </div>
  );
}
