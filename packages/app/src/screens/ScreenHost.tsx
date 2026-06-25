import { Suspense, lazy, useMemo } from 'react';
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import type { AppRoute } from '../nav/menu-nav';
import { useShell } from '../shell/shell-context';
import { screenChromeFor } from '../lib/config/config';
import { LoadingView, NotFoundView } from '../shell/StateView';

/**
 * 화면 호스트 — 메뉴 라우트 1건을 받아 template 을 컴포넌트로 해석해 IonPage 로 렌더한다.
 *
 * 무엇: 모든 화면이 공유하는 페이지 크롬(블러 헤더·제목)을 두르고, 본문(fullscreen)에 해석된 화면을 끼운다.
 *       내비는 하단 탭바라 드로어 메뉴 버튼은 두지 않는다(IonHeader translucent + IonContent fullscreen 으로
 *       시안의 블러 헤더 결을 낸다).
 * 역할: registry 가 template→로더를 해석하고(코드 0 화면 추가), React.lazy 로 코드 스플리팅해 본문만 지연
 *       로드한다. 매칭 키가 없으면 친절한 "화면 없음" 안내를 띄운다(빈 화면·침묵 금지·§7.6).
 * 운영: 화면 컴포넌트는 path·title·resourceUrl 을 props 로 받아 자기 데이터를 조회한다(L2 가 구현).
 *       자기만의 헤더가 필요한 화면은 본문에서 직접 그린다(이 크롬은 기본 제목 헤더만 제공).
 */
export function ScreenHost(props: { route: AppRoute }) {
  const { registry, config } = useShell();
  const { route } = props;
  // 풀블리드 화면(상세 등)은 기본 헤더바를 끈다 — 화면이 자기 히어로·오버레이 내비를 직접 그린다(시안 §4-04).
  const chrome = screenChromeFor(config, route.template);

  // template→로더 해석은 route(template) 단위로 메모이즈한다 — 매 렌더마다 lazy 를 새로 만들지 않게.
  const Lazy = useMemo(() => {
    const loader = registry.resolve(route.template);
    return loader ? lazy(loader) : null;
  }, [registry, route.template]);

  return (
    <IonPage>
      {chrome.header && (
        <IonHeader className="ion-no-border" translucent>
          <IonToolbar>
            <IonTitle>{route.title}</IonTitle>
          </IonToolbar>
        </IonHeader>
      )}
      <IonContent fullscreen className={`mf-screen${chrome.header ? '' : ' mf-screen--bleed'}`}>
        {Lazy ? (
          <Suspense fallback={<LoadingView />}>
            <Lazy path={route.path} title={route.title} resourceUrl={route.resourceUrl} />
          </Suspense>
        ) : (
          <NotFoundView template={route.template} />
        )}
      </IonContent>
    </IonPage>
  );
}
