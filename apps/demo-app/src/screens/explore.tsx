import { useState } from 'react';
import {
  AppIcon,
  BottomSheet,
  FilterChips,
  ListRow,
  ListSection,
  Pill,
  PullToRefresh,
  SkeletonList,
  Toast,
} from '@metaframe/app';
import type { ListRowTone, ScreenProps } from '@metaframe/app';

/**
 * 데모 탐색 화면(시안 03·중립 샘플) — 검색바 + 필터 칩 + 당겨서 새로고침 + 섹션 리스트.
 *
 * L2 화면 예시 — template='explore' 가 이 컴포넌트를 가리킨다(주문/활동도 같은 template 재사용). L1 컴포넌트
 * (FilterChips·PullToRefresh·SkeletonList·ListSection/ListRow·Pill·BottomSheet·Toast)를 조립한다. 행을 탭하면
 * 상세(/app/detail)로 이동하고, ⋯(길게 동작 대용)으로 바텀시트를 연다. 전부 도메인 중립 데모 데이터.
 */

interface Row {
  id: string;
  icon: string;
  tone: ListRowTone;
  title: string;
  subtitle: string;
  // 트레일링 — 상태 pill / 숫자 / chevron 중 하나.
  trailing?: 'progress' | 'archived' | 'count' | 'done';
  count?: string;
}

const TODAY: Row[] = [
  { id: 'r1', icon: 'list', tone: 'primary', title: '분기 운영 리포트', subtitle: '담당 · 운영팀', trailing: 'progress' },
  { id: 'r2', icon: 'clock', tone: 'alert', title: '승인 대기 항목', subtitle: '마감 · 오늘 18:00', trailing: 'count', count: '8' },
  { id: 'r3', icon: 'check', tone: 'success', title: '월간 정산 완료', subtitle: '완료 · 1시간 전', trailing: 'done' },
];
const YESTERDAY: Row[] = [
  { id: 'r4', icon: 'upload', tone: 'violet', title: '신규 멤버 온보딩', subtitle: '담당 · 인사팀', trailing: 'archived' },
];

const FILTERS = [
  { value: 'all', label: '전체' },
  { value: 'progress', label: '진행중' },
  { value: 'done', label: '완료' },
  { value: 'archived', label: '보관' },
];

function trailingNode(row: Row) {
  if (row.trailing === 'progress') return <Pill tone="success">진행중</Pill>;
  if (row.trailing === 'archived') return <Pill tone="muted">보관</Pill>;
  if (row.trailing === 'count') return <span className="mf-row__num">{row.count}</span>;
  return <AppIcon name="chevron" size={18} className="mf-row__chev" />;
}

export default function ExploreScreen(props: ScreenProps) {
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [sheetFor, setSheetFor] = useState<Row | null>(null);
  const [toast, setToast] = useState(false);

  const refresh = () =>
    new Promise<void>((resolve) => {
      // 당겨서 새로고침 — 잠깐 스켈레톤을 보였다 푼다(실제는 재조회).
      setLoading(true);
      setTimeout(() => {
        setLoading(false);
        resolve();
      }, 700);
    });

  const sections: Array<{ title: string; rows: Row[] }> = [
    { title: '오늘', rows: TODAY },
    { title: '어제', rows: YESTERDAY },
  ];

  return (
    <div className="mf-explore">
      <PullToRefresh onRefresh={refresh} />

      {/* 검색바 + 필터 칩(고정 헤더 결) */}
      <div className="mf-search">
        <AppIcon name="search" size={19} />
        <span>{props.title} · 항목, 담당자, 태그 검색</span>
      </div>
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />

      {loading ? (
        <div className="mf-explore__list">
          <SkeletonList count={3} />
        </div>
      ) : (
        <div className="mf-explore__list">
          {sections.map((section) => (
            <ListSection key={section.title} title={section.title}>
              {section.rows.map((row) => (
                <ListRow
                  key={row.id}
                  icon={row.icon}
                  tone={row.tone}
                  title={row.title}
                  subtitle={row.subtitle}
                  trailing={trailingNode(row)}
                  href="/app/detail"
                />
              ))}
            </ListSection>
          ))}
        </div>
      )}

      {/* 바텀시트(옵션) — 데모는 첫 행 ⋯ 대용으로 연다 */}
      <div className="mf-explore__sheet-trigger">
        <button type="button" onClick={() => setSheetFor(TODAY[0])}>
          <AppIcon name="ellipsis" size={20} /> 항목 옵션 열기
        </button>
      </div>

      <BottomSheet
        isOpen={sheetFor !== null}
        onClose={() => setSheetFor(null)}
        title="항목 옵션"
        subtitle={sheetFor?.title}
        options={[
          { icon: 'edit', label: '수정하기', onSelect: () => setToast(true) },
          { icon: 'bookmark', label: '즐겨찾기에 추가', onSelect: () => setToast(true) },
          { icon: 'share', label: '공유하기', onSelect: () => setToast(true) },
          { icon: 'trash', label: '삭제하기', destructive: true, onSelect: () => setToast(true) },
        ]}
      />

      <Toast
        isOpen={toast}
        message="항목이 저장되었어요"
        actionLabel="실행취소"
        onAction={() => undefined}
        onClose={() => setToast(false)}
      />
    </div>
  );
}
