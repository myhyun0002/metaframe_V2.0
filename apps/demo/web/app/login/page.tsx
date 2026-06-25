import * as React from 'react';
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

  // 좌측 스탯 카드의 색별 강조 — 사용자(블루)·방문(바이올렛)·다운로드(teal)
  const statAccents = ['text-primary', 'text-violet', 'text-teal'];

  return (
    <div className="grid min-h-dvh lg:grid-cols-[58fr_42fr]">
      {/* 와이드 뷰포트 브랜드 패널 — 옅은 브랜드 그라데 위로 포인트색 오브 3개가 천천히 떠다닌다(시안 §01). 좁은 화면에선 숨는다. */}
      <aside
        className="relative hidden flex-col overflow-hidden px-14 py-12 lg:flex"
        style={{ background: 'var(--brand-grad)' }}
      >
        <div className="pointer-events-none absolute -top-28 -right-20 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,hsl(var(--primary)/0.22),transparent_68%)] animate-[orbA_13s_ease-in-out_infinite]" />
        <div className="pointer-events-none absolute -bottom-32 left-10 h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,hsl(var(--violet)/0.18),transparent_68%)] animate-[orbC_17s_ease-in-out_infinite]" />
        <div className="pointer-events-none absolute left-[30%] top-[30%] h-[280px] w-[280px] rounded-full bg-[radial-gradient(circle,hsl(var(--teal)/0.14),transparent_68%)] animate-[orbB_21s_ease-in-out_infinite]" />
        <div className="relative animate-[fadeUp_0.6s_var(--ease-ios)_both]">{brandMark}</div>
        {/* 헤드라인 + 태그라인 + 요약 스탯 — 패널 가운데에 세로 정렬 */}
        <div className="relative flex flex-1 flex-col justify-center">
          <h2 className="text-[3.375rem] font-extrabold leading-[1.08] tracking-[-0.04em] text-foreground animate-[fadeUp_0.7s_0.12s_both]">
            {messages.loginBrand.headline.map((line, i) => (
              <React.Fragment key={i}>
                {line}
                {i < messages.loginBrand.headline.length - 1 && <br />}
              </React.Fragment>
            ))}
          </h2>
          <p className="mt-5 text-lg font-medium text-[hsl(222_30%_46%)] animate-[fadeUp_0.7s_0.2s_both]">
            {messages.loginBrand.tagline}
          </p>
          <div className="mt-10 flex gap-3.5">
            {messages.loginBrand.stats.map((stat, i) => (
              <div
                key={stat.label}
                className="rounded-card border border-border/40 bg-white/70 px-[22px] py-[18px] shadow-md backdrop-blur-md animate-[popIn_0.6s_both]"
                style={{ animationDelay: `${0.3 + i * 0.1}s` }}
              >
                <div className={`text-[1.625rem] font-extrabold tracking-[-0.02em] ${statAccents[i % statAccents.length]}`}>
                  {stat.value}
                </div>
                <div className="mt-0.5 type-label text-muted-foreground">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* 폼 영역 — 흰 표면 위 중앙 폼(브랜드 슬롯 + 입력 + 실패 3요소). 시안 우측은 카드 없이 흰 바탕. */}
      <main className="flex items-center justify-center bg-background p-6">
        <LoginForm next={next} brand={brandMark} />
      </main>
    </div>
  );
}
