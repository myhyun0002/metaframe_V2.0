import { createPortal } from 'react-dom';
import { IonLabel, IonTabBar, IonTabButton, useIonRouter } from '@ionic/react';
import { useLocation } from 'react-router-dom';
import { useShell } from './shell-context';
import { AppIcon } from '../components/AppIcon';
import { MORE_PATH } from './routes';
import { screenChromeFor } from '../lib/config/config';
import { appMessages } from '../lib/messages';

/**
 * 하단 탭바(IonTabBar) — 시안 §6 고정 5-슬롯 프레임을 메타로 채운다(드로어 대신 모바일 1급 내비).
 *
 * 무엇: 표면 트리 분배(toAppTabs)의 navTabs 를 중앙 FAB 기준으로 앞/뒤로 갈라 내비 슬롯으로 그린다 —
 *       `[navTabs 앞 절반][FAB 정중앙][navTabs 뒤 절반][더보기]`(시안 02/03/05 = FAB 정중앙). 중앙 칸은
 *       비활성(disabled) IonTabButton 스페이서가 균등 5-칼럼을 잡고, 실제 FAB 는 body 포털로 띄운 고정 오버레이
 *       버튼이다(IonTabs 가 FAB 를 라우트 탭으로 안 잡아 "undefined" 경고가 없고, IonTabBar 가 raw 자식을 렌더
 *       안 하는 문제도 피한다).
 * 역할: 내비 탭은 href(메뉴 path)로 라우팅하고 현재 경로와 맞으면 IonTabBar 가 활성 표시한다. FAB 는
 *       config.primaryAction 의 route 로 화면을 열거나(forward push) onPress 를 부른다(미설정 시 미렌더).
 *       더보기는 예약 경로(MORE_PATH)로 MoreScreen 을 띄운다.
 * 운영: 미인증(로그인)·풀블리드 화면(상세 등 tabBar=false)에선 CSS 로 탭바를 숨긴다 — 단일 IonTabs 를
 *       유지해 라우터 outlet 리마운트를 만들지 않는다(falsy 트랩·깜빡임 회피). 활성/비활성 색은 app.css 가 그린다.
 */
export function AppTabBar() {
  const { tabs, config, principal, routes } = useShell();
  const router = useIonRouter();
  const location = useLocation();
  const action = config.primaryAction;
  // navTabs 를 FAB 기준으로 앞/뒤로 가른다 — 앞 ceil(n/2), 뒤 나머지(n=3 → 앞 2·뒤 1 = 시안).
  const nav = tabs.navTabs;
  const splitAt = Math.ceil(nav.length / 2);
  const front = nav.slice(0, splitAt);
  const back = nav.slice(splitAt);
  // 현재 화면의 탭바 노출 — 풀블리드 화면(상세)이면 끈다. 미인증이면 항상 숨김(내비가 의미 없음).
  const currentRoute = routes.find((r) => r.path === location.pathname);
  const chrome = screenChromeFor(config, currentRoute?.template ?? null);
  const hidden = !principal || !chrome.tabBar;

  // FAB 탭 — route 가 있으면 그 화면으로 forward push, 없으면 onPress(셸 액션) 호출.
  const onFab = () => {
    if (action?.route) router.push(action.route, 'forward');
    else action?.onPress?.();
  };

  return (
    <>
      <IonTabBar slot="bottom" className={`mf-tabbar${hidden ? ' mf-tabbar--hidden' : ''}`}>
        {front.map((tab) => (
          <IonTabButton key={tab.path} tab={tab.path} href={tab.path} className="mf-tabbar__tab">
            <AppIcon name={tab.icon} size={25} />
            <IonLabel>{tab.title}</IonLabel>
          </IonTabButton>
        ))}

        {/* 중앙 FAB 자리 — 균등 5-슬롯 정렬용 비활성 칼럼(라우팅·활성화 안 함). 실제 FAB 는 아래 포털 버튼. */}
        <IonTabButton tab="__fab-slot" disabled className="mf-tabbar__fab-slot" />

        {back.map((tab) => (
          <IonTabButton key={tab.path} tab={tab.path} href={tab.path} className="mf-tabbar__tab">
            <AppIcon name={tab.icon} size={25} />
            <IonLabel>{tab.title}</IonLabel>
          </IonTabButton>
        ))}

        {/* 더보기 — 예약 경로로 MoreScreen 을 라우팅(드로어 아님). 4번째 이후 화면·그룹이 그 안에 뜬다. */}
        <IonTabButton tab="more" href={MORE_PATH} className="mf-tabbar__tab">
          <AppIcon name="menu" size={25} />
          <IonLabel>{appMessages.shell.more}</IonLabel>
        </IonTabButton>
      </IonTabBar>

      {/* 중앙 FAB(시안) — body 포털 고정 오버레이라 IonTabBar 의 raw-자식 미렌더 문제를 피하고, IonTabs 가
          라우트 탭으로 잡지 않는다. 탭바가 숨은(로그인·상세) 화면에선 렌더하지 않는다. */}
      {action &&
        !hidden &&
        createPortal(
          <button type="button" className="mf-tabbar__fab" aria-label={action.label} onClick={onFab}>
            <span className="mf-tabbar__fab-tile">
              <AppIcon name={action.icon ?? 'plus'} size={22} strokeWidth={2.6} />
            </span>
          </button>,
          document.body,
        )}
    </>
  );
}
