'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Input } from '@metaframe/web/components/ui/input';
import { Button } from '@metaframe/web/components/ui/button';
import { messages } from '@metaframe/web/lib/messages';
import { login } from '@metaframe/web/lib/auth-client';
import { loginRequiredError, loginFailureKey } from '@metaframe/web/lib/auth/auth-logic';

/**
 * 로그인 화면 폼 — 아이디/비밀번호 로컬 로그인의 공개 컴포넌트(baseline H·L1 자산, ADR 0054 ①).
 *
 * 역할: 빈 입력 검증(순수 로직)·제출 중 버튼 스피너+비활성·실패 3요소 안내(§7.6 — 문구는 messages
 *       단일 출처)·성공 시 next 경로 복귀. 백엔드 호출(쿠키/CSRF)은 auth-client.login 한 곳이 맡는다.
 * 운영: 소비 앱의 공개 /login 라우트가 렌더한다. 성공하면 세션 쿠키가 same-origin 프록시로 내려오고,
 *       next(로그인 전 보던 화면)로 이동한다. next 는 같은 오리진 경로만 허용한다(오픈 리다이렉트 방지).
 *
 * brand 는 폼 제목 위에 띄울 로고/브랜드 마크 슬롯(소비 앱이 상호 브랜딩을 주입하는 지점·없으면 미표시).
 */
export function LoginForm({ next = '/', brand }: { next?: string; brand?: React.ReactNode }) {
  const router = useRouter();
  const [loginId, setLoginId] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    // 빈 입력은 서버를 치기 전에 막는다(순수 검증) — 칸 위 안내로 무엇을 채울지 알린다.
    const required = loginRequiredError({ loginId, password });
    if (required) {
      setError(messages.login.errors[required]);
      return;
    }

    setError(null);
    setSubmitting(true);
    const result = await login(loginId, password);
    if (result.status === 200) {
      // 같은 오리진 절대경로만 복귀 대상으로 허용한다(외부 URL·로그인 루프 차단).
      const dest = next.startsWith('/') && !next.startsWith('/login') ? next : '/';
      router.replace(dest);
      router.refresh(); // 셸·화면이 새 세션으로 다시 그려지게 한다.
      return; // 이동 중 — submitting 을 유지해 버튼을 비활성으로 둔다(중복 제출 방지).
    }

    // 잠금(423)은 서버가 남은 시간을 담아 보내면 그 문구를 우선, 그 외는 종류별 단일 문구.
    const key = loginFailureKey(result.status);
    setError(key === 'locked' && result.message ? result.message : messages.login.errors[key]);
    setSubmitting(false);
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      // 가장 떠 있는 표면(xl 그림자) + mount 시 아래에서 부드럽게 떠오르는 등장(부드러운 착지 곡선·느린 전환).
      // 동작 줄이기를 켠 사용자에겐 등장 애니를 끈다.
      className="w-full max-w-sm rounded-lg border border-border bg-card p-8 shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-(--duration-slow) ease-soft motion-reduce:animate-none"
    >
      {/* 브랜드 마크 슬롯 — 소비 앱이 로고/상호를 주입하면 제목 위에 띄운다. */}
      {brand && <div className="mb-7">{brand}</div>}
      <h1 className="type-title text-[1.75rem] tracking-[-0.03em] text-foreground">{messages.login.title}</h1>
      <p className="mt-2 text-[0.9375rem] text-muted-foreground">{messages.login.subtitle}</p>

      <div className="mt-8 space-y-5">
        <div className="space-y-2">
          <label htmlFor="loginId" className="type-label block text-ink-2">
            {messages.login.loginId}
          </label>
          <Input
            id="loginId"
            name="loginId"
            autoComplete="username"
            autoFocus
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            placeholder={messages.login.loginIdPlaceholder}
            disabled={submitting}
            className="h-[52px] rounded-[14px] text-[0.9375rem]"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="password" className="type-label block text-ink-2">
            {messages.login.password}
          </label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={messages.login.passwordPlaceholder}
            disabled={submitting}
            className="h-[52px] rounded-[14px] text-[0.9375rem]"
          />
        </div>
      </div>

      {/* 실패 안내(§7.6) — 의미색(위험)으로 또렷이. 빈 결과가 아니라 명시 실패다(aria-live 로 읽힘). */}
      {error && (
        <p
          role="alert"
          aria-live="assertive"
          className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive animate-in fade-in slide-in-from-top-1 duration-(--duration-base) motion-reduce:animate-none"
        >
          {error}
        </p>
      )}

      {/* 로그인 버튼 — solid 포인트 + 표면을 스치는 빛(sheen)·호버 lift/그림자는 default variant 가 가짐(시안 §6.9). */}
      <Button type="submit" disabled={submitting} className="relative mt-7 h-[54px] w-full overflow-hidden rounded-[14px] text-base font-bold">
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            {messages.login.submitting}
          </>
        ) : (
          messages.login.submit
        )}
        {!submitting && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 w-2/5 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-[sheen_3.4s_ease-in-out_infinite]"
          />
        )}
      </Button>
    </form>
  );
}
