import type { Metadata } from 'next';
import { LoginForm } from '@metaframe/web/components/auth/login-form';
import { messages } from '@/lib/messages';

/**
 * 로그인 화면(/login) — 셸 밖의 공개 라우트(대시보드 레이아웃 그룹에 속하지 않는다).
 *
 * 역할: 미인증 사용자가 RSC 데이터 fetch 의 401 로 여기로 보내지면(serverFetch), 로그인 폼(L1 공개
 * 컴포넌트)을 가운데 띄운다. 로그인 성공 시 next 쿼리의 원래 경로로 복귀한다.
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

  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/30 p-6">
      <LoginForm next={next} />
    </div>
  );
}
