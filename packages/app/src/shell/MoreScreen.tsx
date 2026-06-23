import { IonContent, IonHeader, IonPage, IonRouterLink, IonTitle, IonToolbar } from '@ionic/react';
import { useShell } from './shell-context';
import { AppIcon } from '../components/AppIcon';
import type { AppNavEntry } from '../nav/menu-nav';
import { appMessages } from '../lib/messages';

/**
 * 더보기 화면(시안 05) — 하단 탭바의 "더보기" 슬롯이 라우팅하는 셸 화면(드로어 아님).
 *
 * 무엇: 프로필 카드 + 표면 배지(모바일 전용 메뉴만 보임을 알림) + 내비 cap 초과로 떨어진 메뉴(overflow)
 *       섹션 + 로그아웃. 메뉴는 표면 트리 분배(toAppTabs)의 overflow 를 그대로 그린다(死메타 — 실제 라우팅).
 * 역할: 하단 탭바가 보이는 풀 화면이라(드로어가 아니라) 시안 충실 + IonTabs+IonMenu 공존 리스크 회피.
 *       그룹(MENU)은 섹션 헤더 + 자식 행으로, 단일 화면은 기본 섹션의 행으로 떨어진다.
 * 운영: 표면 배지는 표면(surface)이 지정됐을 때만 — 표면 필터가 실제로 웹 어드민 메뉴를 걸렀다는 시각 확인.
 *       로그아웃은 셸 상태를 비워 라우팅이 로그인으로 보낸다.
 */
export function MoreScreen() {
  const { principal, surface, tabs, logout } = useShell();
  // 그룹은 섹션으로, 최상위 단일 화면 링크는 한 기본 섹션으로 모은다.
  const groups = tabs.overflow.filter((e): e is Extract<AppNavEntry, { kind: 'group' }> => e.kind === 'group');
  const looseLinks = tabs.overflow.filter((e): e is Extract<AppNavEntry, { kind: 'link' }> => e.kind === 'link');

  return (
    <IonPage>
      <IonHeader className="ion-no-border" translucent>
        <IonToolbar>
          <IonTitle>{appMessages.shell.more}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="mf-more">
        {/* 프로필 카드 */}
        <div className="mf-profile">
          <span className="mf-avatar mf-avatar--lg" />
          <div className="mf-profile__name">
            <strong>{principal?.name ?? appMessages.account.guest}</strong>
            {principal && <span>{principal.loginId}</span>}
          </div>
          <AppIcon name="chevron" size={20} className="mf-row__chev" />
        </div>

        {/* 표면 배지 — 표면이 잡혀 있으면 "모바일 전용 메뉴만" 계약을 시각 확인 */}
        {surface && (
          <div className="mf-surface-badge">
            <AppIcon name="phone" size={17} />
            <span>{appMessages.more.surfaceBadge}</span>
          </div>
        )}

        {/* 단일 화면 링크(섹션 없이 떨어진 것) */}
        {looseLinks.length > 0 && <MoreSection title={appMessages.more.shortcuts} links={looseLinks} />}

        {/* 그룹별 섹션 */}
        {groups.map((group, i) => (
          <MoreSection key={i} title={group.title} links={collectLinks(group.children)} />
        ))}

        {/* 로그아웃 */}
        {principal && (
          <button type="button" className="mf-more__logout" onClick={() => void logout()}>
            {appMessages.account.logout}
          </button>
        )}
      </IonContent>
    </IonPage>
  );
}

/** 한 섹션 — 헤더 + 흰 카드 안의 행 리스트(아이콘 타일 + 라벨 + chevron). */
function MoreSection(props: { title: string; links: Array<{ title: string; href: string; icon: string }> }) {
  if (props.links.length === 0) return null;
  return (
    <>
      <div className="mf-section__head">{props.title}</div>
      <div className="mf-card mf-list">
        {props.links.map((link) => (
          <IonRouterLink key={link.href} routerLink={link.href} className="mf-row" routerDirection="root">
            <span className="mf-row__tile">
              <AppIcon name={link.icon} size={18} />
            </span>
            <span className="mf-row__title">{link.title}</span>
            <AppIcon name="chevron" size={18} className="mf-row__chev" />
          </IonRouterLink>
        ))}
      </div>
    </>
  );
}

/** 그룹 자식을 평면 링크 목록으로 모은다(중첩 그룹은 자식까지 펼친다). */
function collectLinks(entries: AppNavEntry[]): Array<{ title: string; href: string; icon: string }> {
  const out: Array<{ title: string; href: string; icon: string }> = [];
  for (const entry of entries) {
    if (entry.kind === 'link') out.push({ title: entry.title, href: entry.href, icon: entry.icon });
    else out.push(...collectLinks(entry.children));
  }
  return out;
}
