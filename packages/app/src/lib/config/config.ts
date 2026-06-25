/**
 * 앱 셸 설정 스키마 — 소비 앱(L2)이 셸에 주입하는 단일 설정 객체.
 *
 * 무엇: 모바일 셸을 구동하는 데 필요한 값을 한 곳에 모은 타입(브랜딩·API 베이스·기본 표면).
 * 역할: 셸은 이 설정만 보고 동작하므로, 사이트별 차이(상호명·백엔드 주소·디바이스 표면)는 코드 분기가
 *       아니라 이 설정값으로 재정의된다(§8.4 기본값+재정의). L1 은 합리적 기본값을 제공한다.
 * 운영: 부팅 시 한 번 만들어 셸에 넘긴다. apiBaseUrl 은 Capacitor WebView 가 백엔드를 직접 치는 절대
 *       주소다(앱 자산과 다른 origin — 세션 쿠키 cross-origin 주의).
 */
/**
 * 하단 탭바 중앙 FAB('추가') 액션 — 셸 액션(내비 아님). 설정되면 탭바 중앙에 FAB 가 렌더되고
 * 탭하면 onPress 가 불린다(소비 앱이 바텀시트·신규 작성 등을 연다). 미설정이면 FAB 를 렌더하지
 * 않는다(동작 없는 버튼 = 死메타 회피). 라벨·아이콘은 접근성·표시용.
 */
export interface PrimaryAction {
  // 접근성 라벨(aria) — 화면엔 아이콘만 보이지만 스크린리더가 읽는다.
  label: string;
  // 아이콘 키(ionicon 이름 또는 'plus' 류) — 미지정이면 기본 '+'.
  icon?: string;
  // 탭 시 여는 화면 경로(있으면 라우팅) — 셸이 그 화면으로 forward push 한다(주요 행동=화면 진입).
  route?: string;
  // 탭 시 핸들러(있으면 호출) — 소비 앱이 바텀시트/신규 작성 등을 연다. route 가 없을 때 쓴다.
  onPress?(): void;
}

/** 한 화면의 셸 크롬 노출 — 기본 헤더바·하단 탭바를 켤지. 미지정 키는 둘 다 켜짐(기본). */
export interface ScreenChrome {
  header: boolean;
  tabBar: boolean;
}

/** 표면 전환 옵션 한 건 — 더보기의 표면 시연 도구가 보여줄 선택지(소비 앱이 자기 표면 코드로 채운다). */
export interface SurfaceOption {
  value: string;
  label: string;
}

export interface ShellConfig {
  // 셸 상단/메뉴에 보이는 상호명(브랜딩). 미지정 기본값 제공.
  brandName: string;
  // 상호명 아래 보조 문구(태그라인). 없으면 표시 안 함.
  tagline?: string;
  // 백엔드 절대 주소 — 앱이 메뉴 메타·화면 데이터·로그인을 직접 친다. 슬래시로 끝나지 않게.
  apiBaseUrl: string;
  // 이 앱이 받을 메뉴 표면 코드(menus.category 와 매칭). 미지정이면 SurfaceResolver 가 정한다.
  defaultSurface?: string;
  // 로그인 후 처음 보낼 경로(메뉴에 없으면 첫 화면으로 폴백). 기본 '/'.
  homePath: string;
  // 하단 탭바 내비 슬롯 최대 개수(중앙 FAB·더보기 슬롯 제외). 초과 화면은 더보기로 떨어진다. 기본 3.
  maxNavTabs: number;
  // 중앙 FAB 셸 액션 — 있으면 탭바 중앙에 렌더, 없으면 미렌더(死메타 회피).
  primaryAction?: PrimaryAction;
  // 화면별 크롬 재정의(template→{header,tabBar}). 풀블리드 화면(상세 등)이 헤더·탭바를 끄는 지점. 미지정=둘 다 켜짐.
  screenChrome?: Record<string, { header?: boolean; tabBar?: boolean }>;
  // 표면 전환 도구가 보여줄 선택지(소비 앱이 채운다). 있으면 더보기에 표면 전환 섹션이 뜬다(없으면 미렌더).
  surfaces?: SurfaceOption[];
}

/** 셸 설정 입력 — 필수는 apiBaseUrl 뿐, 나머지는 합리적 기본값으로 채운다(§8.4). */
export interface ShellConfigInput {
  brandName?: string;
  tagline?: string;
  apiBaseUrl: string;
  defaultSurface?: string;
  homePath?: string;
  maxNavTabs?: number;
  primaryAction?: PrimaryAction;
  screenChrome?: Record<string, { header?: boolean; tabBar?: boolean }>;
  surfaces?: SurfaceOption[];
}

/** L1 합리적 기본값 — 도메인색 없는 중립값. 소비 앱이 brandName·표면 등을 재정의한다. */
export function resolveShellConfig(input: ShellConfigInput): ShellConfig {
  return {
    brandName: input.brandName ?? 'metaframe',
    tagline: input.tagline,
    // 끝 슬래시를 떼어 경로 결합 시 이중 슬래시를 막는다.
    apiBaseUrl: input.apiBaseUrl.replace(/\/+$/, ''),
    defaultSurface: input.defaultSurface,
    homePath: input.homePath ?? '/',
    // 탭바 내비 슬롯 기본 3(중앙 FAB·더보기 제외 = 시안 5-슬롯). 1 미만은 1 로 클램프.
    maxNavTabs: Math.max(1, input.maxNavTabs ?? 3),
    primaryAction: input.primaryAction,
    screenChrome: input.screenChrome,
    surfaces: input.surfaces,
  };
}

/**
 * 한 화면(template)의 셸 크롬을 푼다 — 설정에 재정의가 있으면 그 값, 없으면 헤더·탭바 둘 다 켜짐(기본).
 * 분기 대신 룩업(설정 맵)으로 화면별 풀블리드 여부를 정한다(§3.2 — L1 은 도메인 화면명을 모른다).
 */
export function screenChromeFor(config: ShellConfig, template: string | null): ScreenChrome {
  const override = template ? config.screenChrome?.[template] : undefined;
  return { header: override?.header ?? true, tabBar: override?.tabBar ?? true };
}
