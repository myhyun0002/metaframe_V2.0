/**
 * 라인 아이콘 한 세트(도메인 중립 프리미티브) — 메뉴 메타·컴포넌트가 키로 고르는 인라인 SVG 아이콘.
 *
 * 무엇: 시안 결(stroke 2·둥근 끝)의 라인 아이콘을 키→경로 룩업 맵 한 곳에 모은 컴포넌트. 분기(switch)
 *       대신 데이터 맵으로 늘린다(§3.2) — 새 아이콘은 PATHS 에 한 줄 추가한다.
 * 역할: 탭바·리스트 행·더보기·빈 상태 등이 같은 아이콘 세트를 쓰게 단일 출처로 둔다. 색은 currentColor 라
 *       부모의 color 토큰을 따라간다(활성/비활성·의미색은 화면이 color 로 준다).
 * 운영: 메뉴 메타의 icon 값(예: home·search·list)이 이 키와 매칭된다. 매칭 키가 없으면 중립 점 아이콘으로
 *       떨어진다(빈 자리 금지). 채움형(home 활성 등)은 filled=true 로 같은 키의 채운 변형을 쓴다.
 */

// 키 → SVG path 데이터(들). stroke 라인 아이콘(채움 없음). currentColor 로 색을 부모에서 받는다.
const PATHS: Record<string, string[]> = {
  home: ['M3 10.6 12 3l9 7.6V21h-6v-6h-6v6H3V10.6Z'],
  search: ['M11 11m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0', 'm20 20-3.2-3.2'],
  bell: ['M6 9a6 6 0 0 1 12 0c0 5 1.6 6 1.6 6H4.4S6 14 6 9Z', 'M10 20a2 2 0 0 0 4 0'],
  plus: ['M12 5v14M5 12h14'],
  menu: ['M4 7h16M4 12h16M4 17h10'],
  list: ['M4 6h16M4 12h16M4 18h10'],
  activity: ['M22 12h-4l-3 9L9 3l-3 9H2'],
  grid: ['M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'],
  star: ['m12 3 2.5 5.5L20 9.5l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-1z'],
  clock: ['M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', 'M12 7v5l3 2'],
  check: ['m5 13 4 4L19 7'],
  settings: ['M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0', 'M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'],
  help: ['M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5', 'M12 17h.01'],
  share: ['m22 2-7 20-4-9-9-4 20-7Z'],
  edit: ['M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5', 'm18 2 4 4-9 9H9v-4z'],
  trash: ['M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'],
  bookmark: ['m6 3 12 0 0 18-6-4-6 4 0-18Z'],
  heart: ['M19 14c1.5-1.5 3-3.3 3-5.5A3.5 3.5 0 0 0 12 6 3.5 3.5 0 0 0 2 8.5c0 2.2 1.5 4 3 5.5l7 7 7-7Z'],
  comment: ['M21 11.5a8.4 8.4 0 0 1-9 8.4L3 21l1.1-3.6A8.4 8.4 0 1 1 21 11.5Z'],
  send: ['m22 2-7 20-4-9-9-4 20-7Z'],
  chevron: ['m9 6 6 6-6 6'],
  back: ['m15 6-6 6 6 6'],
  ellipsis: ['M5 12h.01M12 12h.01M19 12h.01'],
  upload: ['M12 3v12M8 7l4-4 4 4', 'M5 21h14'],
  user: ['M12 8m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0', 'M4 21a8 8 0 0 1 16 0'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
  phone: ['M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z', 'M11 18h2'],
  apps: ['M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'],
  folder: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
  camera: ['M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z', 'M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z'],
  image: ['M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z', 'M8.5 11a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z', 'm21 16-5-5L5 20'],
};

// 채움형 변형(활성 탭 등) — 키가 있으면 fill 로 그린다. 없으면 라인 아이콘으로 떨어진다.
const FILLED: Record<string, string> = {
  home: 'M3 10.6 12 3l9 7.6V21h-6v-6h-6v6H3V10.6Z',
};

export interface AppIconProps {
  // 아이콘 키(메뉴 icon 값 또는 컴포넌트가 직접 지정). 미매칭이면 중립 점.
  name: string;
  // 픽셀 크기(정사각). 기본 22.
  size?: number;
  // 채움형(활성 상태) — 같은 키의 채운 변형이 있으면 쓴다.
  filled?: boolean;
  // 외곽선 두께. 기본 2.
  strokeWidth?: number;
  className?: string;
}

export function AppIcon(props: AppIconProps) {
  const { name, size = 22, filled = false, strokeWidth = 2, className } = props;
  const paths = PATHS[name] ?? ['M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0']; // 미매칭 = 중립 점
  if (filled && FILLED[name]) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d={FILLED[name]} />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
