import { useState } from 'react';
import { IonContent, IonPage } from '@ionic/react';
import { useShell } from './shell-context';
import { LoginError } from '../lib/auth/auth';
import { appMessages } from '../lib/messages';

/**
 * 로그인 화면(시안 §4-01) — 브랜드 임팩트 진입 + 세션 인증 폼.
 *
 * 무엇: 풀스크린 그라데이션 배경·블러 로고 타일·헤드라인 위에 아이디/비밀번호 글래스 입력과 Primary CTA 를
 *       얹는다. 시안의 브랜드 결을 재현하되, 데모는 실제 세션 로그인을 태워야 하므로 입력 칸을 둔다.
 * 역할: 실패 사유(자격 불일치 401·잠금 423)를 §7.6 톤으로 가르고, 제출 중엔 버튼을 비활성+로딩 문구로
 *       바꿔 즉각 피드백을 준다(§7.5). 문구·색은 단일 출처(messages·tokens)에서 온다(§7.1·하드코딩 0).
 * 운영: 로그인 성공의 화면 전환은 셸 라우팅이 principal 을 보고 처리한다 — 이 화면은 인증만 책임진다.
 *       미인증 상태라 하단 탭바는 CSS 로 숨겨져 있다(AppTabBar).
 */
export function LoginScreen() {
  const { login } = useShell();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(loginId, password);
    } catch (err) {
      // 잠금(423)·자격 불일치(401)를 사유별 문구로 가른다(§7.6) — 그 외는 일반 실패.
      const status = err instanceof LoginError ? err.status : 0;
      setError(
        status === 423
          ? appMessages.login.locked
          : status === 401
            ? appMessages.login.invalid
            : appMessages.login.failed,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <IonPage>
      <IonContent fullscreen className="mf-login-page">
        {/* 그라데이션 배경 + radial glow 2개(시안 §4-01) */}
        <div className="mf-login-bg" aria-hidden="true">
          <span className="mf-login-bg__glow mf-login-bg__glow--top" />
          <span className="mf-login-bg__glow mf-login-bg__glow--bottom" />
        </div>

        <form className="mf-login" onSubmit={onSubmit}>
          <div className="mf-login__hero">
            <div className="mf-login__logo">
              <span className="mf-login__diamond" />
            </div>
            <div className="mf-login__greeting">{appMessages.login.greeting}</div>
            <h1 className="mf-login__headline">
              {appMessages.login.headline.split('\n').map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </h1>
          </div>

          <div className="mf-login__cta">
            <input
              className="mf-login__field"
              placeholder={appMessages.login.loginIdLabel}
              aria-label={appMessages.login.loginIdLabel}
              autoComplete="username"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
            />
            <input
              className="mf-login__field"
              type="password"
              placeholder={appMessages.login.passwordLabel}
              aria-label={appMessages.login.passwordLabel}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <div className="mf-login__error">{error}</div>}
            <button type="submit" className="mf-login__submit" disabled={submitting}>
              {submitting ? appMessages.login.submitting : appMessages.login.submit}
            </button>
            <div className="mf-login__terms">{appMessages.login.terms}</div>
          </div>
        </form>
      </IonContent>
    </IonPage>
  );
}
