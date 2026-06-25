/**
 * @metaframe/app 공개 진입점 — 모바일 앱 셸의 계약 표면(소비 앱이 import 하는 것).
 *
 * 핵심은 MetaApp(셸 조립 컴포넌트) 하나다. 소비 앱은 설정과 화면 glob 를 넘겨 부팅하고, 필요하면
 * 포트(메타·인증·표면)를 재정의한다. 나머지는 그 포트·타입·순수 헬퍼다(확장·테스트용).
 */
export { MetaApp } from './shell/MetaApp';
export type { MetaAppProps } from './shell/MetaApp';

// 하단 탭바 셸 컴포넌트·더보기 화면·예약 경로(공개 표면)
export { AppTabBar } from './shell/AppTabBar';
export { MoreScreen } from './shell/MoreScreen';
export { MORE_PATH } from './shell/routes';

export { useShell } from './shell/shell-context';
export type { ShellState } from './shell/shell-context';

// 모바일 컴포넌트 세트(L1 export·additive·시안 추출 프리미티브) — 데모/L2 가 조립한다
export { AppIcon } from './components/AppIcon';
export type { AppIconProps } from './components/AppIcon';
export { Avatar } from './components/Avatar';
export type { AvatarProps } from './components/Avatar';
export { SummaryCard } from './components/SummaryCard';
export type { SummaryCardProps } from './components/SummaryCard';
export { StoryRow } from './components/StoryRow';
export type { StoryRowProps, StoryItem } from './components/StoryRow';
export { FeedCard } from './components/FeedCard';
export type { FeedCardProps } from './components/FeedCard';
export { ListSection, ListRow, Pill } from './components/ListSection';
export type { ListSectionProps, ListRowProps, ListRowTone, PillTone } from './components/ListSection';
export { FilterChips } from './components/FilterChips';
export type { FilterChipsProps, FilterChipOption } from './components/FilterChips';
export { EmptyState } from './components/EmptyState';
export type { EmptyStateProps } from './components/EmptyState';
export { SkeletonList } from './components/SkeletonList';
export type { SkeletonListProps } from './components/SkeletonList';
export { PullToRefresh } from './components/PullToRefresh';
export type { PullToRefreshProps } from './components/PullToRefresh';
export { BottomSheet } from './components/BottomSheet';
export type { BottomSheetProps, BottomSheetOption } from './components/BottomSheet';
export { Toast } from './components/Toast';
export type { ToastProps } from './components/Toast';

// 설정 스키마·기본값
export { resolveShellConfig, screenChromeFor } from './lib/config/config';
export type { ShellConfig, ShellConfigInput, PrimaryAction, ScreenChrome, SurfaceOption } from './lib/config/config';

// 포트 + 기본 어댑터(재정의 지점·§8.2)
export { createApiMetaClient } from './lib/api/client';
export type { MetaClient, MetaClientOptions } from './lib/api/client';
export type { VisionAnalyzeInput, VisionAnalyzeResult } from './lib/api/meta-types';

// 이미지 다운스케일 순수 유틸(비전 분석 전처리·additive)
export { downscaleImageFile, parseDataUrl, MAX_IMAGE_EDGE } from './lib/image/downscale';
export type { DownscaledImage } from './lib/image/downscale';
export { createSessionAuthClient, LoginError } from './lib/auth/auth';
export type { AuthClient } from './lib/auth/auth';
export { createLocalSurfaceResolver } from './lib/surface/surface';
export type { SurfaceResolver } from './lib/surface/surface';

// 화면 레지스트리(template→컴포넌트 해석)
export { createScreenRegistry, screenKeyFromGlobPath } from './screens/registry';
export type { ScreenRegistry, ScreenGlob, ScreenModule, ScreenProps, ScreenLoaderFn } from './screens/registry';

// 네비 변환(순수)
export { toAppNav, toAppRoutes, toAppTabs } from './nav/menu-nav';
export type { AppNavEntry, AppNavGroup, AppNavLink, AppRoute, AppTabs } from './nav/menu-nav';

// 사용자 문구 단일 출처
export { appMessages } from './lib/messages';
