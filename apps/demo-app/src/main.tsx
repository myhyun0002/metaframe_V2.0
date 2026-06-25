import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { IonButton, IonContent, IonModal } from '@ionic/react';
import { MetaApp } from '@metaframe/app';

/* Ionic 코어 CSS(필수) + 권장 CSS — 컴포넌트 기본 스타일·구조·타이포. 토큰 매핑(theme.css)이 그 위에 색을 입힌다. */
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';

/* 색·폰트(web 토큰) + Ionic 매핑 + 시안 비주얼 합본 */
import './theme.css';

/*
 * 데모 호스트 진입 — @metaframe/app 의 MetaApp 셸에 설정과 화면 glob 를 넘겨 부팅한다(L2 가 하는 일의 시연).
 * 화면 glob 는 정적 리터럴이라 빌드 시점에 여기서 확정된다(셸이 강제 못 하는 등록 측 책임·ADR 0113 §2).
 * 표면(VITE_APP_SURFACE)을 주면 그 표면 전용(+전 표면 '*') 메뉴만 받는다 — 표면 분리 시연.
 */
const screens = import.meta.glob('./screens/*.tsx');

/**
 * 데모 루트 — 하단 탭바 중앙 FAB(primaryAction)가 여는 바텀시트를 데모가 소유한다(L2 가 셸 액션을 주입하는
 * 시연). FAB 의 onPress 가 시트를 열어 "추가" 흐름을 보인다(死메타0 — 동작 없는 버튼 금지). 도메인 중립.
 */
function DemoRoot() {
  const [sheetOpen, setSheetOpen] = useState(false);
  return (
    <>
      <MetaApp
        config={{
          brandName: 'metaframe 데모',
          tagline: '메타 주도 모바일 셸',
          apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000',
          // 표면을 명시해 표면 분리가 늘 켜지게 한다(미지정이면 필터 없음=웹 메뉴 노출). 기본 sample-a.
          defaultSurface: import.meta.env.VITE_APP_SURFACE || 'sample-a',
          homePath: '/app/home',
          maxNavTabs: 3,
          primaryAction: { label: '새 항목', icon: 'plus', onPress: () => setSheetOpen(true) },
          // 풀블리드 화면(시안) — 홈은 자기 블러 인사 헤더, 상세는 히어로+오버레이라 기본 헤더·탭바를 끈다.
          screenChrome: { home: { header: false }, detail: { header: false, tabBar: false } },
          // 표면 전환 도구를 더보기로 옮긴다(홈에서 제거) — 도메인색 없는 중립 샘플 표면 코드.
          surfaces: [
            { value: 'sample-a', label: '표면 A' },
            { value: 'sample-b', label: '표면 B' },
          ],
        }}
        screens={screens}
      />
      {/* FAB 가 여는 바텀시트(중립 데모) — 시안 §4-07 결. s4 에서 공용 BottomSheet 컴포넌트로 정리한다. */}
      <IonModal
        isOpen={sheetOpen}
        onDidDismiss={() => setSheetOpen(false)}
        breakpoints={[0, 0.4]}
        initialBreakpoint={0.4}
      >
        <IonContent className="ion-padding">
          <h2>새 항목 만들기</h2>
          <p>중앙 버튼이 여는 셸 액션이에요. 실제 앱에선 작성 폼이나 빠른 동작을 띄웁니다.</p>
          <IonButton expand="block" onClick={() => setSheetOpen(false)}>
            닫기
          </IonButton>
        </IonContent>
      </IonModal>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DemoRoot />
  </React.StrictMode>,
);
