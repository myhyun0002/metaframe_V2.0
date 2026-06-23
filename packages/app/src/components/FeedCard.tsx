import { Avatar } from './Avatar';
import { AppIcon } from './AppIcon';

/**
 * 피드 카드(시안 §4-02) — 아바타+작성자 헤더 + 미디어 슬롯 + 액션바(하트·말풍선·전송·북마크) + 캡션.
 *
 * 무엇: 인스타식 피드 카드. 미디어는 그라데이션 + monospace 라벨 플레이스홀더(실 이미지 슬롯)와 좌하단 글래스
 *       캡션을 보인다. 액션바·캡션은 표시용(상호작용 핸들러는 소비측이 onLike 등으로 붙일 수 있다).
 * 운영: 데모/L2 가 자기 게시물을 props 로 넘긴다(도메인 중립). 미디어 이미지는 src 가 있으면 쓰고, 없으면
 *       그라데이션 플레이스홀더.
 */
export interface FeedCardProps {
  author: string;
  meta: string;
  // 미디어 좌하단 글래스 캡션(예: 게시물 한 줄 요약).
  mediaCaption?: string;
  // 미디어 좌상단 monospace 라벨(플레이스홀더 표기).
  mediaLabel?: string;
  // 캡션 본문 + 좋아요 수.
  likes?: string;
  caption?: string;
  onMore?: () => void;
}

export function FeedCard(props: FeedCardProps) {
  return (
    <div className="mf-feed">
      <div className="mf-feed__head">
        <Avatar size="md" />
        <div className="mf-feed__who">
          <strong>{props.author}</strong>
          <span>{props.meta}</span>
        </div>
        <button type="button" className="mf-feed__more" onClick={props.onMore} aria-label="더보기">
          <AppIcon name="ellipsis" size={20} />
        </button>
      </div>
      <div className="mf-feed__media">
        {props.mediaLabel && <span className="mf-feed__media-label">{props.mediaLabel}</span>}
        {props.mediaCaption && <span className="mf-feed__media-cap">{props.mediaCaption}</span>}
      </div>
      <div className="mf-feed__actions">
        <AppIcon name="heart" size={24} />
        <AppIcon name="comment" size={24} />
        <AppIcon name="send" size={24} />
        <AppIcon name="bookmark" size={24} className="mf-feed__bookmark" />
      </div>
      {(props.likes || props.caption) && (
        <div className="mf-feed__caption">
          {props.likes && <span className="mf-feed__likes">{props.likes}</span>}
          {props.caption && <div className="mf-feed__text">{props.caption}</div>}
        </div>
      )}
    </div>
  );
}
