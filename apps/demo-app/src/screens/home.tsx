import {
  AppIcon,
  FeedCard,
  FilterChips,
  StoryRow,
  SummaryCard,
  useShell,
} from '@metaframe/app';
import type { ScreenProps } from '@metaframe/app';

// 데모 표면 도구 — 도메인색 없는 중립 샘플 코드(실제 디바이스 코드는 L2 가 정한다·§8.1). 표면을 바꾸면 셸이
// 그 표면 전용(+공용 '*') 메뉴만 다시 받아 탭바/더보기가 갈린다(표면 분리 v2 라이브 시연). '전체'는 두지 않는다
// — 표면을 비우면 필터가 풀려 웹 메뉴가 새어든다(분리 상시 유지).
const DEMO_SURFACES = [
  { value: 'sample-a', label: '표면 A' },
  { value: 'sample-b', label: '표면 B' },
];

/**
 * 데모 홈 화면(시안 02·중립 샘플) — 요약 대시보드 + 활동 피드. 모바일 셸의 대표 쇼케이스 화면.
 *
 * 이 파일은 소비 앱(L2)이 만드는 화면의 예시다 — `import.meta.glob` 으로 셸에 등록되고, 메뉴 메타의
 * template='home' 이 이 컴포넌트를 가리킨다(코드 0 화면 추가의 모바일판). L1 컴포넌트 세트(SummaryCard·
 * StoryRow·FeedCard)를 조립해 진짜 앱 콘텐츠를 그린다(전부 도메인 중립 데모 데이터). 표면 전환은 더 이상
 * 이 화면이 아니라 데모 표면 도구가 맡고, 여기선 셸의 표면을 읽어 인사만 곁들인다.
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
  const { principal, surface, setSurface } = useShell();
  return (
    <div className="mf-home">
      {/* 인사 블록(시안 02 헤더 결) */}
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

      {/* 데모 표면 도구 — 표면 분리 v2 라이브 시연(표면 바꾸면 탭바/더보기가 갈린다) */}
      <div className="mf-home__feed-head">
        <span>표면 전환 (데모)</span>
      </div>
      <FilterChips options={DEMO_SURFACES} value={surface ?? 'sample-a'} onChange={setSurface} />
    </div>
  );
}
