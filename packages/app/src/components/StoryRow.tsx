import { AppIcon } from './AppIcon';
import { appMessages } from '../lib/messages';

/**
 * 스토리 행(시안 §4-02) — 그라데이션 링 아바타를 가로로 스크롤하는 인스타식 행. 마지막은 "더보기" 플러스.
 *
 * 무엇: 항목 배열을 링(--gradient-story) 두른 원형 아바타 + 라벨로 그린다. onMore 가 있으면 끝에 중립 링의
 *       "더보기" 추가 버튼을 둔다.
 * 운영: 데모/L2 가 자기 항목을 넘긴다(도메인 중립). 아바타 내부는 그라데이션 채움(이미지 슬롯).
 */
export interface StoryItem {
  id: string;
  label: string;
}

export interface StoryRowProps {
  items: StoryItem[];
  // 끝의 "더보기" 버튼 핸들러 — 없으면 더보기 칸을 그리지 않는다.
  onMore?: () => void;
  moreLabel?: string;
}

export function StoryRow(props: StoryRowProps) {
  return (
    <div className="mf-stories">
      {props.items.map((item) => (
        <div key={item.id} className="mf-story">
          <span className="mf-story__ring">
            <span className="mf-story__inner" />
          </span>
          <span className="mf-story__label">{item.label}</span>
        </div>
      ))}
      {props.onMore && (
        <button type="button" className="mf-story mf-story--more" onClick={props.onMore}>
          <span className="mf-story__ring mf-story__ring--more">
            <span className="mf-story__inner mf-story__inner--more">
              <AppIcon name="plus" size={20} />
            </span>
          </span>
          <span className="mf-story__label mf-story__label--more">{props.moreLabel ?? appMessages.shell.more}</span>
        </button>
      )}
    </div>
  );
}
