import { EmptyState } from '@metaframe/app';
import type { ScreenProps } from '@metaframe/app';

/**
 * 데모 즐겨찾기 화면(시안 06·중립 샘플) — 빈 상태 쇼케이스. 더보기에서 진입한다.
 *
 * L2 화면 예시 — template='favorites'. L1 EmptyState 를 조립해 3상태의 "비어있음"(§7.5)을 보인다. 도메인 중립.
 */
export default function FavoritesScreen(_props: ScreenProps) {
  return (
    <EmptyState
      icon="star"
      title="아직 즐겨찾기가 없어요"
      body="자주 보는 항목을 즐겨찾기에 담아두면 여기에서 빠르게 찾을 수 있어요"
      action={{ label: '항목 둘러보기', icon: 'plus', onClick: () => undefined }}
    />
  );
}
