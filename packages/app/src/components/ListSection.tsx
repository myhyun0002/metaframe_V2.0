import type { ReactNode } from 'react';
import { IonRouterLink } from '@ionic/react';
import { AppIcon } from './AppIcon';

/**
 * 리스트 섹션·행·상태 pill(시안 §4-03·§4-05) — 흰 카드 안에 아이콘 타일 행을 모은 도메인 중립 리스트.
 *
 * 무엇: ListSection 은 섹션 헤더 + 흰 카드 래퍼, ListRow 는 컬러 아이콘 타일 + 제목/서브 + 트레일링(상태
 *       pill·숫자·chevron) 한 행. Pill 은 상태 배지(진행중/보관 등). 행은 routerLink(href) 또는 onClick 으로
 *       이동/동작한다.
 * 운영: 데모/L2 가 행을 조립한다(도메인 중립). 아이콘 톤(primary/success/alert/violet/muted)으로 타일 색을 고른다.
 */
export interface ListSectionProps {
  title?: string;
  children: ReactNode;
}

export function ListSection(props: ListSectionProps) {
  return (
    <>
      {props.title && <div className="mf-section__head">{props.title}</div>}
      <div className="mf-card mf-list">{props.children}</div>
    </>
  );
}

export type ListRowTone = 'primary' | 'success' | 'alert' | 'violet' | 'muted';

export interface ListRowProps {
  icon: string;
  // 아이콘 타일 색 톤. 기본 primary.
  tone?: ListRowTone;
  title: string;
  subtitle?: string;
  // 트레일링 슬롯 — 상태 pill·숫자·chevron 등. 미지정이면 chevron.
  trailing?: ReactNode;
  // 이동 경로(있으면 routerLink) 또는 클릭 핸들러.
  href?: string;
  onClick?: () => void;
}

export function ListRow(props: ListRowProps) {
  const tone = props.tone ?? 'primary';
  const inner = (
    <>
      <span className={`mf-row__tile mf-row__tile--${tone}`}>
        <AppIcon name={props.icon} size={20} />
      </span>
      <span className="mf-row__main">
        <span className="mf-row__title">{props.title}</span>
        {props.subtitle && <span className="mf-row__sub">{props.subtitle}</span>}
      </span>
      <span className="mf-row__trail">
        {props.trailing ?? <AppIcon name="chevron" size={18} className="mf-row__chev" />}
      </span>
    </>
  );
  // 이동 경로면 라우터 링크로 감싸되, 가로 flex 레이아웃은 내부 div(.mf-row)가 진다 — IonRouterLink 호스트
  // (ion-router-link)는 :host 가 inline 이라 .mf-row flex 가 안 먹어 행이 세로로 깨지기 때문(화면 간 일관성).
  if (props.href) {
    return (
      <IonRouterLink routerLink={props.href} routerDirection="forward" className="mf-row-link">
        <div className="mf-row mf-row--list">{inner}</div>
      </IonRouterLink>
    );
  }
  return (
    <div className="mf-row mf-row--list" role={props.onClick ? 'button' : undefined} onClick={props.onClick}>
      {inner}
    </div>
  );
}

export type PillTone = 'success' | 'muted' | 'primary' | 'alert';

/** 상태 pill — 진행중(success)·보관(muted) 등 상태 배지. 색만으로 정보 전달 금지라 텍스트와 함께 쓴다(§7.5). */
export function Pill(props: { tone?: PillTone; children: ReactNode }) {
  return <span className={`mf-pill mf-pill--${props.tone ?? 'muted'}`}>{props.children}</span>;
}
