import { IonSkeletonText } from '@ionic/react';

/**
 * 스켈레톤 리스트(시안 §4-07) — 로딩 중 시머 플레이스홀더 카드. 3상태의 "로딩"(빈 화면 금지·§7.5).
 *
 * 무엇: 데이터를 기다리는 동안 카드 모양의 시머(IonSkeletonText animated)를 count 개 보인다. 실제 행이
 *       올 자리를 미리 잡아 레이아웃 점프를 줄인다.
 * 운영: 데모/L2 가 첫 로딩·당겨서 새로고침 동안 띄운다. 시머 색은 Ionic 기본(--background 톤)을 따른다.
 */
export interface SkeletonListProps {
  // 플레이스홀더 카드 수. 기본 3.
  count?: number;
}

export function SkeletonList(props: SkeletonListProps) {
  const count = props.count ?? 3;
  return (
    <div className="mf-skel-list">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="mf-card mf-skel">
          <span className="mf-skel__tile">
            <IonSkeletonText animated style={{ width: '100%', height: '100%' }} />
          </span>
          <span className="mf-skel__lines">
            <IonSkeletonText animated style={{ width: '70%', height: 14 }} />
            <IonSkeletonText animated style={{ width: '45%', height: 12 }} />
          </span>
        </div>
      ))}
    </div>
  );
}
