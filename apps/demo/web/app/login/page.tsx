import type { Metadata } from 'next';
import { Boxes } from 'lucide-react';
import { LoginForm } from '@metaframe/web/components/auth/login-form';
import { messages } from '@/lib/messages';

/**
 * 로그인 화면(/login) — 셸 밖의 공개 라우트(대시보드 레이아웃 그룹에 속하지 않는다).
 *
 * 역할: 미인증 사용자가 RSC 데이터 fetch 의 401 로 여기로 보내지면(serverFetch), 로그인 폼(L1 공개
 * 컴포넌트)을 띄운다. 와이드 뷰포트에선 좌측 브랜드 패널 + 우측 폼으로 분할되고, 좁은 화면에선 폼만
 * 가운데 뜨되 폼 안 브랜드 슬롯으로 상호가 드러난다(§8.4 — 호스트가 브랜딩을 주입하는 예시).
 * 운영: 루트 레이아웃(html/body/Toaster) 안에서 렌더된다. 인증을 안 켠 호스트에선 이 경로로 올 일이 없다.
 */
export const metadata: Metadata = { title: messages.login.title };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const next = typeof sp.next === 'string' ? sp.next : '/';

  // 폼 제목 위에 띄울 상호 마크 — 좁은 화면에서도 브랜드가 보이게 폼 슬롯으로 넘긴다.
  const brandMark = (
    <div className="flex items-center gap-2">
      <Boxes className="h-6 w-6 shrink-0 text-primary" />
      <span className="text-base font-semibold">{messages.app.name}</span>
    </div>
  );

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* 와이드 뷰포트 브랜드 패널 — 옅은 브랜드 그라데 위로 포인트색 오브 3개가 천천히 떠다닌다(시안 §6.9). 좁은 화면에선 숨는다. */}
      <aside
        className="relative hidden flex-col justify-between overflow-hidden p-12 lg:flex"
        style={{ background: 'var(--brand-grad)' }}
      >
        <div className="pointer-events-none absolute -top-24 left-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,hsl(var(--primary)/0.22),transparent_64%)] blur-2xl animate-[orbA_16s_ease-in-out_infinite]" />
        <div className="pointer-events-none absolute bottom-12 -right-24 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,hsl(var(--violet)/0.18),transparent_64%)] blur-2xl animate-[orbB_20s_ease-in-out_infinite]" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-[360px] w-[360px] rounded-full bg-[radial-gradient(circle,hsl(var(--teal)/0.14),transparent_64%)] blur-2xl animate-[orbC_24s_ease-in-out_infinite]" />
        <div className="relative">{brandMark}</div>
        <div className="relative">
          <h2 className="type-title text-[2rem] tracking-tight text-foreground">{messages.app.name}</h2>
          <p className="mt-3 max-w-sm type-cell-sub text-muted-foreground">{messages.app.tagline}</p>
        </div>
        <p className="relative type-meta text-muted-foreground">{messages.app.tagline}</p>
      </aside>

      {/* 폼 영역 — 은은한 표면 위 중앙 카드(브랜드 슬롯 + 입력 + 실패 3요소). */}
      <main className="flex items-center justify-center bg-muted/30 p-6">
        <LoginForm next={next} brand={brandMark} />
      </main>
    </div>
  );
}
