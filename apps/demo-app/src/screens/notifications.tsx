import { ListRow, ListSection, Pill } from '@metaframe/app';
import type { ScreenProps } from '@metaframe/app';

/**
 * 데모 알림 화면(중립 샘플) — 섹션 리스트로 알림을 보여주는 셋째 내비 탭(시안 결의 리스트 패턴 재사용).
 *
 * L2 화면 예시 — template='notifications'. L1 ListSection/ListRow/Pill 을 조립한다. 도메인 중립 데모 데이터.
 */

const NEW = [
  { id: 'n1', icon: 'bell', tone: 'primary' as const, title: '새 댓글이 달렸어요', subtitle: '디자인팀 · 방금', pill: '새 알림' },
  { id: 'n2', icon: 'check', tone: 'success' as const, title: '정산이 완료됐어요', subtitle: '회계 · 12분 전' },
];
const EARLIER = [
  { id: 'n3', icon: 'star', tone: 'violet' as const, title: '즐겨찾기에 추가됨', subtitle: '어제' },
  { id: 'n4', icon: 'clock', tone: 'alert' as const, title: '마감이 다가와요', subtitle: '어제' },
];

export default function NotificationsScreen(_props: ScreenProps) {
  return (
    <div className="mf-notif">
      <ListSection title="새 알림">
        {NEW.map((n) => (
          <ListRow
            key={n.id}
            icon={n.icon}
            tone={n.tone}
            title={n.title}
            subtitle={n.subtitle}
            trailing={n.pill ? <Pill tone="primary">{n.pill}</Pill> : undefined}
          />
        ))}
      </ListSection>
      <ListSection title="이전">
        {EARLIER.map((n) => (
          <ListRow key={n.id} icon={n.icon} tone={n.tone} title={n.title} subtitle={n.subtitle} />
        ))}
      </ListSection>
    </div>
  );
}
