import { IonLabel, IonTabBar, IonTabButton } from '@ionic/react';
import { useShell } from './shell-context';
import { AppIcon } from '../components/AppIcon';
import { MORE_PATH } from './routes';
import { appMessages } from '../lib/messages';

/**
 * 하단 탭바(IonTabBar) — 시안 §6 고정 5-슬롯 프레임을 메타로 채운다(드로어 대신 모바일 1급 내비).
 *
 * 무엇: 표면 트리 분배(toAppTabs)의 navTabs 를 내비 슬롯(최대 maxNavTabs)으로, 중앙 FAB(primaryAction)
 *       와 더보기(MoreScreen 라우팅)를 고정 슬롯으로 그린다. IonTabBar 는 IonTabsContext 로 연결되므로
 *       MetaApp 의 IonTabs 안 어디서든(이 래퍼 컴포넌트로) 동작한다.
 * 역할: 내비 탭은 href(메뉴 path)로 라우팅하고 현재 경로와 맞으면 IonTabBar 가 활성 표시한다. 중앙 FAB 는
 *       href 가 없어 라우팅하지 않고 onPress 만 부른다(셸 액션·미설정 시 미렌더로 死메타 회피). 더보기는
 *       예약 경로(MORE_PATH)로 MoreScreen 을 띄운다.
 * 운영: 미인증(로그인 화면)에선 CSS 로 탭바를 숨긴다 — 단일 IonTabs 를 유지해 라우터 outlet 리마운트를
 *       만들지 않는다(falsy 트랩·깜빡임 회피). 활성/비활성 색·채움은 app.css 가 토큰으로 그린다.
 */
export function AppTabBar() {
  const { tabs, config, principal } = useShell();
  const action = config.primaryAction;
  // 로그인/미인증에선 탭바를 숨긴다(내비 자체가 의미 없음). 화면은 단일 IonTabs 라 outlet 은 그대로다.
  const hidden = !principal;

  return (
    <IonTabBar slot="bottom" className={`mf-tabbar${hidden ? ' mf-tabbar--hidden' : ''}`}>
      {tabs.navTabs.map((tab) => (
        <IonTabButton key={tab.path} tab={tab.path} href={tab.path} className="mf-tabbar__tab">
          <AppIcon name={tab.icon} size={25} />
          <IonLabel>{tab.title}</IonLabel>
        </IonTabButton>
      ))}

      {/* 중앙 FAB — href 없음(라우팅 안 함). 탭하면 onPress 만 부른다(IonTabBar 가 onClick 을 보존). */}
      {action && (
        <IonTabButton tab="__action" className="mf-tabbar__fab" onClick={() => action.onPress()}>
          <span className="mf-tabbar__fab-tile">
            <AppIcon name={action.icon ?? 'plus'} size={22} strokeWidth={2.6} />
          </span>
        </IonTabButton>
      )}

      {/* 더보기 — 예약 경로로 MoreScreen 을 라우팅(드로어 아님). 4번째 이후 화면·그룹이 그 안에 뜬다. */}
      <IonTabButton tab="more" href={MORE_PATH} className="mf-tabbar__tab">
        <AppIcon name="menu" size={25} />
        <IonLabel>{appMessages.shell.more}</IonLabel>
      </IonTabButton>
    </IonTabBar>
  );
}
