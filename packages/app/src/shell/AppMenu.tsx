import {
  IonContent,
  IonHeader,
  IonItem,
  IonItemGroup,
  IonItemDivider,
  IonLabel,
  IonList,
  IonMenu,
  IonMenuToggle,
  IonNote,
  IonTitle,
  IonToolbar,
  IonButton,
} from '@ionic/react';
import { useShell } from './shell-context';
import type { AppNavEntry } from '../nav/menu-nav';
import { appMessages } from '../lib/messages';

/**
 * 앱 사이드 드로어(IonMenu) — DB 메뉴 메타를 그대로 모바일 네비로 그린다(웹 사이드바의 모바일 대응).
 *
 * 무엇: 표면별로 받은 메뉴 트리(nav)를 그룹은 구분 헤더로, 화면은 탭하면 닫히며 이동하는 항목으로 렌더한다.
 * 역할: 브랜딩(상호명·태그라인)을 머리에 두고, 로그인 사용자면 하단에 계정·로그아웃을 둔다.
 * 운영: 큰 터치 타깃(IonItem 기본 ≥44px)·탭 시 자동 닫힘(IonMenuToggle)으로 모바일 한 손 조작에 맞춘다.
 */
export function AppMenu() {
  const { config, nav, principal, logout } = useShell();
  return (
    <IonMenu contentId="mf-router-outlet" type="overlay">
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonTitle>{config.brandName}</IonTitle>
        </IonToolbar>
        {config.tagline && (
          <div className="mf-menu__tagline">
            <IonNote>{config.tagline}</IonNote>
          </div>
        )}
      </IonHeader>
      <IonContent>
        <IonList>
          {nav.map((entry, i) => (
            <NavEntryView key={i} entry={entry} />
          ))}
        </IonList>
        {principal && (
          <div className="mf-menu__account">
            <IonNote>{principal.name}</IonNote>
            <IonButton expand="block" fill="clear" onClick={() => void logout()}>
              {appMessages.account.logout}
            </IonButton>
          </div>
        )}
      </IonContent>
    </IonMenu>
  );
}

/** 네비 한 항목 — 그룹이면 구분 헤더 + 자식, 화면이면 탭하면 닫히며 이동하는 링크. */
function NavEntryView(props: { entry: AppNavEntry }) {
  const { entry } = props;
  if (entry.kind === 'group') {
    return (
      <IonItemGroup>
        <IonItemDivider>
          <IonLabel>{entry.title}</IonLabel>
        </IonItemDivider>
        {entry.children.map((child, i) => (
          <NavEntryView key={i} entry={child} />
        ))}
      </IonItemGroup>
    );
  }
  return (
    <IonMenuToggle autoHide={false}>
      <IonItem button detail routerLink={entry.href} routerDirection="root">
        <IonLabel>{entry.title}</IonLabel>
      </IonItem>
    </IonMenuToggle>
  );
}
