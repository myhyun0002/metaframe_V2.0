import { AppIcon, Avatar } from '@metaframe/app';
import type { ScreenProps } from '@metaframe/app';

/**
 * 데모 상세 화면(시안 04·중립 샘플) — 히어로 + 시트 콘텐츠 + 하단 액션바.
 *
 * L2 화면 예시 — template='detail'. 탐색 리스트 행이 routerLink 로 연다. 풀블리드 히어로(그라데이션) 위에
 * 위로 겹친 시트 콘텐츠(카테고리 pill·제목·작성자·본문·태그)와 하단 액션바(좋아요·북마크·참여하기)를 둔다.
 * 탭 셸 안의 라우팅 화면이라 하단 탭바가 보이며, 액션바는 그 위에 sticky 로 붙는다(도메인 중립 데모 데이터).
 */

const TAGS = ['#디자인시스템', '#토큰', '#모바일'];

export default function DetailScreen(_props: ScreenProps) {
  return (
    <div className="mf-detail">
      {/* 히어로 — 그라데이션 + 하단 흰색 페이드 스크림 */}
      <div className="mf-detail__hero">
        <span className="mf-detail__hero-label">IMAGE · COVER</span>
        <div className="mf-detail__scrim" />
      </div>

      {/* 시트 콘텐츠 — 히어로 위로 겹친 둥근 패널 */}
      <div className="mf-detail__sheet">
        <span className="mf-detail__cat">공지 · 디자인 시스템</span>
        <h2 className="mf-detail__title">새 디자인 시스템 v2,<br />토큰 구조가 깔끔해졌어요</h2>
        <div className="mf-detail__author">
          <Avatar size="md" />
          <div className="mf-detail__who">
            <strong>디자인팀 · 김현재</strong>
            <span>2시간 전 · 읽음 1,284</span>
          </div>
          <span className="mf-detail__follow">팔로우</span>
        </div>
        <p className="mf-detail__body">
          색·radius·폰트를 런타임 토큰으로 분리했습니다. 표면별 메뉴 노출이 또렷해지고, 모바일은 모바일
          메뉴만 보이도록 정리됐어요. 자세한 변경점은 아래 링크에서 확인하세요.
        </p>
        <div className="mf-detail__tags">
          {TAGS.map((t) => (
            <span key={t} className="mf-detail__tag">
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* 하단 액션바 — 좋아요·북마크 + Primary 참여하기 */}
      <div className="mf-detail__bar">
        <button type="button" className="mf-detail__icon-btn" aria-label="좋아요">
          <AppIcon name="heart" size={22} />
        </button>
        <button type="button" className="mf-detail__icon-btn" aria-label="북마크">
          <AppIcon name="bookmark" size={22} />
        </button>
        <button type="button" className="mf-detail__join">참여하기</button>
      </div>
    </div>
  );
}
