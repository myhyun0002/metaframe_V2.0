import { Suspense, lazy, useMemo } from 'react';
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonMenuButton,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import type { AppRoute } from '../nav/menu-nav';
import { useShell } from '../shell/shell-context';
import { LoadingView, NotFoundView } from '../shell/StateView';

/**
 * 화면 호스트 — 메뉴 라우트 1건을 받아 template 을 컴포넌트로 해석해 IonPage 로 렌더한다.
 *
 * 무엇: 모든 화면이 공유하는 페이지 크롬(상단 툴바·메뉴 버튼·제목)을 두르고, 본문에 해석된 화면을 끼운다.
 * 역할: registry 가 template→로더를 해석하고(코드 0 화면 추가), React.lazy 로 코드 스플리팅해 본문만 지연
 *       로드한다. 매칭 키가 없으면 친절한 "화면 없음" 안내를 띄운다(빈 화면·침묵 금지·§7.6).
 * 운영: 화면 컴포넌트는 path·title·resourceUrl 을 props 로 받아 자기 데이터를 조회한다(L2 가 구현).
 */
export function ScreenHost(props: { route: AppRoute }) {
  const { registry } = useShell();
  const { route } = props;

  // template→로더 해석은 route(template) 단위로 메모이즈한다 — 매 렌더마다 lazy 를 새로 만들지 않게.
  const Lazy = useMemo(() => {
    const loader = registry.resolve(route.template);
    return loader ? lazy(loader) : null;
  }, [registry, route.template]);

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonMenuButton />
          </IonButtons>
          <IonTitle>{route.title}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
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
