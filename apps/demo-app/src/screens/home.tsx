import { AppIcon, FeedCard, StoryRow, SummaryCard, useShell } from '@metaframe/app';
import type { ScreenProps } from '@metaframe/app';

/**
 * 데모 홈 화면(시안 02·중립 샘플) — 요약 대시보드 + 활동 피드. 모바일 셸의 대표 쇼케이스 화면.
 *
 * 이 파일은 소비 앱(L2)이 만드는 화면의 예시다 — `import.meta.glob` 으로 셸에 등록되고, 메뉴 메타의
 * template='home' 이 이 컴포넌트를 가리킨다(코드 0 화면 추가의 모바일판). 화면은 풀블리드(헤더 없음)라
 * 인사 블록이 블러 스티키 헤더 역할을 하고, 그 아래 요약→퀵액션→스토리→피드 순으로 쌓인다(시안 02 순서).
 * L1 컴포넌트 세트(SummaryCard·StoryRow·FeedCard)를 조립한다(전부 도메인 중립 데모 데이터). 표면 전환은
 * 더 이상 이 화면이 아니라 더보기의 표면 도구가 맡는다.
 */

// 중립 스파클라인(요약 카드 미니 바차트) — 0~100 높이 비율.
const ACTIVITY_BARS = [40, 62, 48, 78, 58, 90, 70];

// 중립 퀵액션 4개(시안 02) — 아이콘 + 라벨.
const QUICK_ACTIONS = [
  { icon: 'plus', label: '새 항목' },
  { icon: 'grid', label: '전체보기' },
  { icon: 'star', label: '즐겨찾기' },
  { icon: 'activity', label: '통계' },
];

// 중립 스토리 항목(시안 02).
const STORIES = [
  { id: 's1', label: '디자인팀' },
  { id: 's2', label: '운영' },
  { id: 's3', label: 'CS' },
];

export default function HomeScreen(_props: ScreenProps) {
  const { principal } = useShell();
  return (
    <div className="mf-home">
      {/* 인사 블록(시안 02 블러 스티키 헤더) — 풀블리드라 이게 헤더 역할을 한다 */}
      <div className="mf-home__greet">
        <div>
          <div className="mf-home__hello">안녕하세요</div>
          <div className="mf-home__name">{principal?.name ?? '게스트'} 님</div>
        </div>
        <div className="mf-home__icons">
          <button type="button" className="mf-home__icon" aria-label="검색">
            <AppIcon name="search" size={20} />
          </button>
          <button type="button" className="mf-home__icon" aria-label="알림">
            <AppIcon name="bell" size={20} />
            <span className="mf-home__dot" />
          </button>
        </div>
      </div>

      {/* 본문(시안 02 순서: 요약→퀵액션→스토리→피드) */}
      <div className="mf-home__body">
        <SummaryCard
          label="이번 주 활동"
          value="1,284"
          unit="건 처리"
          delta={{ text: '▲ 12.4%', positive: true }}
          bars={ACTIVITY_BARS}
        />

        {/* 퀵액션 4개 */}
        <div className="mf-quick">
          {QUICK_ACTIONS.map((q) => (
            <button key={q.label} type="button" className="mf-quick__item">
              <span className="mf-quick__tile">
                <AppIcon name={q.icon} size={22} strokeWidth={2.2} />
              </span>
              <span className="mf-quick__label">{q.label}</span>
            </button>
          ))}
        </div>

        <StoryRow items={STORIES} onMore={() => undefined} />

        {/* 피드 섹션 */}
        <div className="mf-home__feed-head">
          <span>최근 소식</span>
          <span className="mf-home__more">전체보기</span>
        </div>
        <FeedCard
          author="디자인팀"
          meta="2시간 전 · 공지"
          mediaLabel="IMAGE · 4:3"
          mediaCaption="새 디자인 시스템 v2 배포"
          likes="좋아요 128"
          caption="토큰 구조가 깔끔해졌어요. 다들 확인 부탁드려요 🙌"
          onMore={() => undefined}
        />
      </div>
    </div>
  );
}
