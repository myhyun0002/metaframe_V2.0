/**
 * 앱 셸 설정 스키마 — 소비 앱(L2)이 셸에 주입하는 단일 설정 객체.
 *
 * 무엇: 모바일 셸을 구동하는 데 필요한 값을 한 곳에 모은 타입(브랜딩·API 베이스·기본 표면).
 * 역할: 셸은 이 설정만 보고 동작하므로, 사이트별 차이(상호명·백엔드 주소·디바이스 표면)는 코드 분기가
 *       아니라 이 설정값으로 재정의된다(§8.4 기본값+재정의). L1 은 합리적 기본값을 제공한다.
 * 운영: 부팅 시 한 번 만들어 셸에 넘긴다. apiBaseUrl 은 Capacitor WebView 가 백엔드를 직접 치는 절대
 *       주소다(앱 자산과 다른 origin — 세션 쿠키 cross-origin 주의).
 */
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
}

/** 셸 설정 입력 — 필수는 apiBaseUrl 뿐, 나머지는 합리적 기본값으로 채운다(§8.4). */
export interface ShellConfigInput {
  brandName?: string;
  tagline?: string;
  apiBaseUrl: string;
  defaultSurface?: string;
  homePath?: string;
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
  };
}
