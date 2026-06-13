/**
 * 레이아웃 프리퍼런스 — 사용자가 고른 셸 배치 설정 한 벌과 그 정규화 규칙.
 *
 * 역할: 앱 셸(사이드바·헤더·콘텐츠)의 단일 출처(§3.5·§7.1). 레이아웃 모드·헤더 동작·콘텐츠 폭·사이드바
 * 접힘/hover/폭을 한 객체로 들고, localStorage 와 React 컨텍스트가 주고받는다. 여기 값·상수·함수는 전부
 * 순수 — 셸 컴포넌트가 이 값을 읽어 폭·z-index·트랜지션을 계산한다(DOM 접근 없음).
 * 운영: 테마 프리퍼런스(별도 스토어)와 같은 패턴. 값이 바뀌면 셸이 리렌더돼 배치가 즉시 바뀐다.
 */

/** 7 레이아웃 모드 — vben 동형. 셸이 이 값에서 사이드바/헤더 배치를 파생한다(분기 대신 데이터 주도). */
export type LayoutMode =
  | 'sidebar-nav'
  | 'header-nav'
  | 'mixed-nav'
  | 'sidebar-mixed-nav'
  | 'header-mixed-nav'
  | 'full-content';

/** 헤더 동작 — 고정/정적/마우스 상단 진입 시 표시/스크롤 방향 추종. */
export type HeaderMode = 'fixed' | 'static' | 'auto' | 'auto-scroll';

/** 콘텐츠 폭 — 전폭(wide) 또는 중앙 고정폭(compact). */
export type ContentCompact = 'wide' | 'compact';

export interface LayoutPreferences {
  /** 셸 배치 모드. */
  layout: LayoutMode;
  /** 헤더 동작. */
  headerMode: HeaderMode;
  /** 콘텐츠 폭. */
  contentCompact: ContentCompact;
  /** 사이드바 접힘 여부(아이콘만). */
  sidebarCollapsed: boolean;
  /** hover 로 펼침 고정(off 면 일시 펼침 후 leave 시 다시 접힘). */
  sidebarExpandOnHover: boolean;
  /** 사이드바 펼침 폭(px) — 드래그 리사이즈가 갱신한다. */
  sidebarWidth: number;
}

/** localStorage 키 — 레이아웃 프리퍼런스 한 벌의 단일 저장 위치(테마와 분리). */
export const LAYOUT_STORAGE_KEY = 'metaframe-layout';

/** 사이드바 치수(px) — vben 실측. 펼침 기본·접힘·믹스드 1단·드래그 한계. */
export const SIDEBAR_WIDTH = 224;
export const SIDEBAR_COLLAPSE_WIDTH = 60;
export const SIDEBAR_MIXED_WIDTH = 80;
export const SIDEBAR_DRAG_MIN = SIDEBAR_COLLAPSE_WIDTH;
export const SIDEBAR_DRAG_MAX = 320;

/** 헤더·탭바·푸터 높이(px) — vben 실측. 탭바는 s5 에서 장착(현재 0). */
export const HEADER_HEIGHT = 50;
export const FOOTER_HEIGHT = 32;

/** 콘텐츠 compact 중앙 고정폭(px). */
export const CONTENT_COMPACT_WIDTH = 1200;

/** 셸 z-index 기준값 — 사이드바 ±1·믹스드 헤더 +1·드래그 오버레이는 9999(별도). */
export const Z_INDEX_BASE = 200;

/** 반응형 분기 폭(px) — 이 미만이면 모바일(사이드바=드로어+마스크·강제 sidebar-nav). */
export const MD_BREAKPOINT = 768;

/** 헤더 auto 모드에서 마우스가 이 거리 안으로 들어오면 헤더를 다시 보인다(px). */
export const HEADER_TRIGGER_DISTANCE = 12;

/** 드로어 셀렉터용 — 레이아웃 모드 선택지(라벨은 messages 가 담당). */
export const LAYOUT_MODES: readonly LayoutMode[] = [
  'sidebar-nav',
  'header-nav',
  'mixed-nav',
  'sidebar-mixed-nav',
  'header-mixed-nav',
  'full-content',
];

/** 드로어 셀렉터용 — 헤더 모드 선택지. */
export const HEADER_MODES: readonly HeaderMode[] = ['fixed', 'static', 'auto', 'auto-scroll'];

/**
 * 기본 프리퍼런스 — 프레임워크 기본값(§8.4). 기존 셸과 같은 좌측 사이드바 배치라 Provider 를 달아도
 * 기본 상태에선 익숙한 모양이다. 소비측은 props 로 재정의한다.
 */
export const DEFAULT_LAYOUT_PREFERENCES: LayoutPreferences = {
  layout: 'sidebar-nav',
  headerMode: 'fixed',
  contentCompact: 'wide',
  sidebarCollapsed: false,
  sidebarExpandOnHover: true,
  sidebarWidth: SIDEBAR_WIDTH,
};

const LAYOUT_SET: ReadonlySet<string> = new Set(LAYOUT_MODES);
const HEADER_SET: ReadonlySet<string> = new Set(HEADER_MODES);
const COMPACT_SET: ReadonlySet<string> = new Set(['wide', 'compact']);

/** 숫자를 [min,max] 로 가두고, 누락·비숫자면 fallback 으로 떨어뜨린다. */
function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/**
 * 저장/주입된 임의 값을 안전한 LayoutPreferences 로 정규화한다 — 누락·깨진 필드는 기본값으로.
 * localStorage 가 구버전·손상 값을 들고 있어도 셸이 깨지지 않게 하는 방어 지점.
 */
export function normalizeLayoutPreferences(raw: unknown): LayoutPreferences {
  const input = (raw ?? {}) as Partial<LayoutPreferences>;
  return {
    layout: LAYOUT_SET.has(input.layout as string)
      ? (input.layout as LayoutMode)
      : DEFAULT_LAYOUT_PREFERENCES.layout,
    headerMode: HEADER_SET.has(input.headerMode as string)
      ? (input.headerMode as HeaderMode)
      : DEFAULT_LAYOUT_PREFERENCES.headerMode,
    contentCompact: COMPACT_SET.has(input.contentCompact as string)
      ? (input.contentCompact as ContentCompact)
      : DEFAULT_LAYOUT_PREFERENCES.contentCompact,
    sidebarCollapsed:
      typeof input.sidebarCollapsed === 'boolean'
        ? input.sidebarCollapsed
        : DEFAULT_LAYOUT_PREFERENCES.sidebarCollapsed,
    sidebarExpandOnHover:
      typeof input.sidebarExpandOnHover === 'boolean'
        ? input.sidebarExpandOnHover
        : DEFAULT_LAYOUT_PREFERENCES.sidebarExpandOnHover,
    sidebarWidth: clampNumber(
      input.sidebarWidth,
      SIDEBAR_DRAG_MIN,
      SIDEBAR_DRAG_MAX,
      DEFAULT_LAYOUT_PREFERENCES.sidebarWidth,
    ),
  };
}
