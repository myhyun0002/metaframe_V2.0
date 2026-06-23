import { IonButton, IonSpinner } from '@ionic/react';
import { appMessages } from '../lib/messages';

/**
 * 셸 공용 상태 뷰 — 로딩·빈·에러를 같은 톤으로 보인다(빈 화면 금지·§7.5·§7.6).
 *
 * 무엇: 비동기 화면이 데이터를 기다리거나(로딩), 결과가 없거나(빈), 실패했을 때(에러) 보여줄 중앙 패널.
 * 역할: 문구는 메시지 단일 출처에서 가져오고(§7.1), 에러엔 "다시 시도" 행동을 준다(복구 가능).
 * 운영: 빈 결과와 에러를 시각·문구로 구분한다(빈 결과를 빨간 에러로 띄우지 않는다·§7.6).
 */

/** 화면 가운데 정렬된 상태 패널 골격. */
function Centered(props: { children: React.ReactNode }) {
  return <div className="mf-state">{props.children}</div>;
}

export function LoadingView() {
  return (
    <Centered>
      <IonSpinner name="crescent" />
      <p className="mf-state__title">{appMessages.states.loading}</p>
    </Centered>
  );
}

export function EmptyView() {
  return (
    <Centered>
      <p className="mf-state__title">{appMessages.states.emptyTitle}</p>
      <p className="mf-state__body">{appMessages.states.emptyBody}</p>
    </Centered>
  );
}

/** template 미매칭(화면 파일 없음) 안내 — 무슨 일·왜·이제 뭘(§7.6). */
export function NotFoundView(props: { template: string | null }) {
  return (
    <Centered>
      <p className="mf-state__title">{appMessages.states.notFoundTitle}</p>
      <p className="mf-state__body">{appMessages.states.notFoundBody(props.template)}</p>
    </Centered>
  );
}

/** 연결 실패 — 사유와 복구 행동(다시 시도)을 함께 보인다. */
export function ErrorView(props: { onRetry?: () => void }) {
  return (
    <Centered>
      <p className="mf-state__title">{appMessages.states.errorTitle}</p>
      <p className="mf-state__body">{appMessages.states.errorBody}</p>
      {props.onRetry && (
        <IonButton fill="outline" onClick={props.onRetry}>
          {appMessages.states.retry}
        </IonButton>
      )}
    </Centered>
  );
}
