import { useState } from 'react';
import {
  IonButton,
  IonContent,
  IonInput,
  IonNote,
  IonPage,
  IonText,
} from '@ionic/react';
import { useShell } from './shell-context';
import { LoginError } from '../lib/auth/auth';
import { appMessages } from '../lib/messages';

/**
 * 로그인 화면 — 백엔드 세션 인증을 태우는 모바일 폼(웹 /login 의 모바일 대응).
 *
 * 무엇: 아이디·비밀번호를 받아 로그인하고, 성공하면 셸 상태가 갱신돼 보호 화면으로 들어간다.
 * 역할: 실패 사유(자격 불일치·잠금)를 §7.6 톤으로 구분해 보이고, 제출 중엔 버튼을 비활성+로딩 문구로
 *       바꿔 즉각 피드백을 준다(§7.5). 문구는 메시지 단일 출처에서 가져온다(§7.1).
 * 운영: 로그인 성공의 화면 전환은 셸 라우팅이 principal 을 보고 처리한다 — 이 화면은 인증만 책임진다.
 */
export function LoginScreen() {
  const { config, login } = useShell();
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
      setError(status === 423 ? appMessages.login.locked : status === 401 ? appMessages.login.invalid : appMessages.login.failed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <IonPage>
      <IonContent className="ion-padding">
        <form className="mf-login" onSubmit={onSubmit}>
          <div className="mf-login__brand">
            <h1>{config.brandName}</h1>
            {config.tagline && <IonNote>{config.tagline}</IonNote>}
          </div>
          <IonInput
            className="mf-login__field"
            label={appMessages.login.loginIdLabel}
            labelPlacement="floating"
            fill="outline"
            value={loginId}
            autocomplete="username"
            onIonInput={(e) => setLoginId(e.detail.value ?? '')}
          />
          <IonInput
            className="mf-login__field"
            label={appMessages.login.passwordLabel}
            labelPlacement="floating"
            fill="outline"
            type="password"
            value={password}
            autocomplete="current-password"
            onIonInput={(e) => setPassword(e.detail.value ?? '')}
          />
          {error && (
            <IonText color="danger" className="mf-login__error">
              {error}
            </IonText>
          )}
          <IonButton type="submit" expand="block" disabled={submitting}>
            {submitting ? appMessages.login.submitting : appMessages.login.submit}
          </IonButton>
        </form>
      </IonContent>
    </IonPage>
  );
}
