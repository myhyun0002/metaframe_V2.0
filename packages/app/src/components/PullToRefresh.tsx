import { IonRefresher, IonRefresherContent } from '@ionic/react';
import type { RefresherCustomEvent } from '@ionic/react';

/**
 * 당겨서 새로고침 래퍼(시안 §4-03) — IonRefresher 를 감싸 onRefresh 후 자동 완료 처리한다.
 *
 * 무엇: 리스트를 아래로 당기면 스피너가 뜨고 onRefresh 가 불린다. 비동기면 끝날 때까지 기다렸다 인디케이터를
 *       닫는다(complete). IonContent 의 직접 자식으로 둬야 동작한다(Ionic 규약).
 * 운영: 데모/L2 가 자기 재조회 함수를 onRefresh 로 넘긴다. 동기 함수도 받는다(끝나면 바로 닫는다).
 */
export interface PullToRefreshProps {
  onRefresh(): void | Promise<void>;
}

export function PullToRefresh(props: PullToRefreshProps) {
  const handle = async (e: RefresherCustomEvent) => {
    try {
      await props.onRefresh();
    } finally {
      // 성공/실패와 무관하게 인디케이터는 닫는다(무한 스피너 금지·§7.6).
      e.detail.complete();
    }
  };
  return (
    <IonRefresher slot="fixed" onIonRefresh={handle}>
      <IonRefresherContent />
    </IonRefresher>
  );
}
