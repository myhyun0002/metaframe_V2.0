import { useState } from 'react';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonModal,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
} from '@ionic/react';
import type { RefresherCustomEvent } from '@ionic/react';
import type { ScreenProps } from '@metaframe/app';

/**
 * 데모 목록 화면(중립 샘플) — 모바일 인터랙션 패턴 시연(토스/인스타 결).
 *
 * 보여주는 것: 로딩 스켈레톤·당겨서 새로고침(IonRefresher)·풀폭 카드 목록·바텀시트(IonModal breakpoints).
 * 이 또한 L2 가 만드는 화면의 예시다 — template='orders' 가 이 컴포넌트를 가리킨다. 데이터는 중립 샘플
 * (백엔드 없이도 화면이 떠야 검증 가능) — 실데이터 바인딩은 resourceUrl 로 L2 가 붙인다.
 */
// 중립 샘플 행 — 도메인색 없는 더미.
const SAMPLE_ROWS = [
  { id: 1, title: '샘플 항목 가', amount: '12,000' },
  { id: 2, title: '샘플 항목 나', amount: '8,500' },
  { id: 3, title: '샘플 항목 다', amount: '24,900' },
];

export default function OrdersScreen(_props: ScreenProps): JSX.Element {
  // 첫 마운트엔 스켈레톤을 보여 즉각 피드백을 준다(빈 화면 금지·§7.5). 데모는 짧게 로딩 흉내.
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  // 마운트 직후 한 박자 뒤 로딩 해제 — 실제 화면은 데이터 fetch 완료 시점.
  setTimeout(() => setLoading(false), 400);

  const onRefresh = (e: RefresherCustomEvent) => {
    // 당겨서 새로고침 — 데모는 잠깐 스켈레톤을 다시 보였다 푼다(실제는 재조회).
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      e.detail.complete();
    }, 600);
  };

  return (
    <>
      <IonRefresher slot="fixed" onIonRefresh={onRefresh}>
        <IonRefresherContent />
      </IonRefresher>

      {loading
        ? [0, 1, 2].map((i) => (
            <IonCard key={i}>
              <IonCardContent>
                <IonSkeletonText animated style={{ width: '60%', height: 18 }} />
                <IonSkeletonText animated style={{ width: '40%' }} />
              </IonCardContent>
            </IonCard>
          ))
        : SAMPLE_ROWS.map((row) => (
            <IonCard key={row.id} button onClick={() => setSheetOpen(true)}>
              <IonCardHeader>
                <IonCardSubtitle>#{row.id}</IonCardSubtitle>
                <IonCardTitle>{row.title}</IonCardTitle>
              </IonCardHeader>
              <IonCardContent>금액 {row.amount}원 · 탭하면 상세 시트가 열려요</IonCardContent>
            </IonCard>
          ))}

      {/* 바텀시트(breakpoints) — 모바일 상세/액션 패턴 */}
      <IonModal
        isOpen={sheetOpen}
        onDidDismiss={() => setSheetOpen(false)}
        breakpoints={[0, 0.4, 0.85]}
        initialBreakpoint={0.4}
      >
        <IonContent className="ion-padding">
          <h2>상세 시트</h2>
          <p>아래에서 올라오는 바텀시트예요. 위로 끌어 더 펼치거나 아래로 내려 닫을 수 있어요.</p>
          <IonButton expand="block" onClick={() => setSheetOpen(false)}>
            닫기
          </IonButton>
        </IonContent>
      </IonModal>
    </>
  );
}
